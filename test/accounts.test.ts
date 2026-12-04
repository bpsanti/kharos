// Several declared accounts: which one a launch goes to, what is shown of their usage, and that each session
// stays on the account that launched it. A fake `claude` answers by the folder of its CLAUDE_CONFIG_DIR.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { main, runHook } from '../src/cli.ts';
import { accountEnv, configDirNote, launchTarget, loadDeclared, locate, relabel } from '../src/declared.ts';
import { runDoctor, type DoctorDeps } from '../src/doctor.ts';
import { enqueue, readOutbox, type KharosEvent } from '../src/events.ts';
import { fireElsewhere, readElsewhere } from '../src/fire.ts';
import { postToolUse, preToolUse, sessionStart, stop } from '../src/hook.ts';
import { LaunchError } from '../src/launch.ts';
import { accountKey, accountsFile, resolvePaths, type Paths } from '../src/paths.ts';
import type { Fire } from '../src/queue.ts';
import { findSession, formatId, loadRegistry, updateRegistry, type Session } from '../src/registry.ts';
import { parseUsage, readUsage, USAGE_TTL_MS } from '../src/usage.ts';
import { wait } from '../src/wait.ts';
import { captured, fixture, response, T0 } from './helpers.ts';

interface Call {
  /** CLAUDE_CONFIG_DIR of the call; `unset` when it has none. */
  dir: string;
  args: string;
}

interface Machine {
  dir: string;
  /** The environment of a Claude Code on the default account. */
  env: NodeJS.ProcessEnv;
  work: string;
  paths: (folder?: string) => Paths;
  calls: () => Call[];
  clearCalls: () => void;
  run: (argv: string[], stdin?: string, env?: NodeJS.ProcessEnv) => Promise<{ value: number; stdout: string; stderr: string }>;
}

const REPO = 'https://github.com/example/demo';

function login(folder: string, who: string, usage = 'usage-week.txt'): void {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'auth.json'), JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', orgId: `org-${who}`, email: `${who}@example.com`, subscriptionType: 'max' }));
  fs.writeFileSync(path.join(folder, 'usage.txt'), fixture(usage));
}

function logout(folder: string): void {
  fs.writeFileSync(path.join(folder, 'auth.json'), JSON.stringify({ loggedIn: false, authMethod: 'none' }));
  fs.writeFileSync(path.join(folder, 'usage.txt'), fixture('usage-no-login.txt'));
}

function config(paths: Paths, extra: Record<string, unknown> = {}, env = 'env_01DEFAULT'): void {
  fs.mkdirSync(path.dirname(paths.config), { recursive: true });
  fs.writeFileSync(paths.config, JSON.stringify({ version: 1, default_profile: 'demo', profiles: { demo: { repo: REPO, environment: env, ...extra } }, outputs: [] }));
  fs.mkdirSync(paths.state, { recursive: true });
  fs.writeFileSync(paths.repos, JSON.stringify({ 'example/demo': { access: 'ok', reason: null, checked_at: '2026-11-25T00:00:00Z' } }));
}

/** Two accounts on one machine, the default one and one in ~/.claude-work, both set up for the same repository; `declare` names them. */
async function machine(declare = true): Promise<Machine> {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-accounts-')));
  const bin = path.join(dir, 'claude');
  const log = path.join(dir, 'calls.log');
  fs.writeFileSync(
    bin,
    [
      '#!/bin/sh',
      `printf '%s\\t%s\\n' "\${CLAUDE_CONFIG_DIR:-unset}" "$(printf '%s ' "$@" | tr '\\n' ' ')" >> "${log}"`,
      'folder="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"',
      'if [ "$1" = auth ]; then cat "$folder/auth.json"; grep -q \'"loggedIn":true\' "$folder/auth.json"; exit $?; fi',
      `if [ "$1" = --version ]; then echo '2.1.333 (Claude Code)'; exit 0; fi`,
      'if [ "$1" = -p ] && [ "$2" = /usage ]; then cat "$folder/usage.txt"; exit 0; fi',
      `if [ "$1" = -p ] && [ "$2" = --cloud ]; then cat > "$folder/sent.txt"; echo '{"ok":true}'; exit 0; fi`,
      `if [ "$1" = -p ]; then echo '{"type":"result","is_error":false,"result":"done","total_cost_usd":0.001}'; exit 0; fi`,
      'exit 1',
    ].join('\n'),
    { mode: 0o755 },
  );
  const env: NodeJS.ProcessEnv = { HOME: dir, KHAROS_CLAUDE_BIN: bin, KHAROS_RELEASES_API: 'off', PATH: '/usr/bin:/bin' };
  const work = path.join(dir, '.claude-work');
  login(path.join(dir, '.claude'), 'main');
  login(work, 'work', 'usage-session.txt');
  const paths = (folder?: string) => resolvePaths(folder ? { ...env, CLAUDE_CONFIG_DIR: folder } : env);
  config(paths());
  config(paths(work), {}, 'env_01WORK');
  const m: Machine = {
    dir,
    env,
    work,
    paths,
    calls: () =>
      (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '')
        .split('\n')
        .filter(Boolean)
        .map((l) => ({ dir: l.split('\t')[0] as string, args: l.split('\t')[1] as string })),
    clearCalls: () => fs.rmSync(log, { force: true }),
    run: (argv, stdin = '', e = env) => captured(() => main(argv, e, () => stdin)),
  };
  if (declare) {
    for (const [name, folder] of [['main', path.join(dir, '.claude')], ['work', work]] as const) {
      const r = await m.run(['accounts', 'add', name, folder]);
      assert.equal(r.value, 0, r.stderr);
    }
    m.clearCalls();
  }
  return m;
}

const sessions = (paths: Paths): Session[] => Object.values(loadRegistry(paths).sessions);

/** A session on an account as a launch leaves it once it is open. */
function open(paths: Paths, id: string, cloud = 'cse_01WORKSESSIONAAAAAAAAAA'): void {
  updateRegistry(paths, (reg) => {
    const s = reg.sessions[id] as Session;
    Object.assign(s, { trigger_id: `trig_${id}`, session_id: cloud, url: `https://claude.ai/code/session_${id}`, step: 'open', state: 'running' });
  });
}

/** The create and the run, as a headless Claude Code of the launch's account makes them through the plugin's hooks. */
function firing(seen: Array<{ dir: string; step: string }> = [], refuse: string | null = null): Fire {
  return async (paths, id, env) => {
    const s = loadRegistry(paths).sessions[id] as Session;
    seen.push({ dir: env.CLAUDE_CONFIG_DIR ?? 'unset', step: s.step });
    const ctx = { paths, now: T0, env, ownerType: () => null };
    if (s.step === 'prepared') {
      const pre = preToolUse(ctx, { hook_event_name: 'PreToolUse', tool_name: 'RemoteTrigger', tool_input: { action: 'create', body: { kharos_launch: id } } });
      const input = (pre?.hookSpecificOutput as { updatedInput: Record<string, unknown> }).updatedInput;
      postToolUse(ctx, { hook_event_name: 'PostToolUse', tool_name: 'RemoteTrigger', tool_input: input, tool_response: response(200, { trigger: { id: 'trig_01WORK' } }) });
    } else if (s.step === 'routine_created') {
      if (refuse) return { ok: true, error: null, said: refuse, denied: ['RemoteTrigger run'] };
      const input = { action: 'run', trigger_id: 'trig_01WORK' };
      preToolUse(ctx, { hook_event_name: 'PreToolUse', tool_name: 'RemoteTrigger', tool_input: input });
      postToolUse(ctx, { hook_event_name: 'PostToolUse', tool_name: 'RemoteTrigger', tool_input: input, tool_response: response(200, { session_id: 'cse_01WORKSESSIONAAAAAAAAAA' }) });
    }
    return { ok: true, error: null, said: null, denied: [] };
  };
}

test('accounts: declared once, under a short name, each already logged in under its own folder', async () => {
  const m = await machine(false);
  assert.match((await m.run(['accounts'])).stdout, /^no account is declared: every launch goes to the account this Claude Code uses/);

  const added = await m.run(['accounts', 'add', 'work', '~/.claude-work']);
  assert.equal(added.value, 0);
  assert.match(added.stdout, /^declared account work: .*\.claude-work, work@example\.com \(max\)/);
  assert.equal((await m.run(['accounts', 'add', 'main', path.join(m.dir, '.claude')])).value, 0);
  assert.deepEqual(loadDeclared(m.env).accounts.map((a) => [a.name, a.dir]), [['work', m.work], ['main', null]], 'the default folder is the variable unset');
  const stored = fs.readFileSync(accountsFile(m.env), 'utf8');
  assert.doesNotMatch(stored, /example\.com|org-/, 'only names and folders are kept');

  const refused = async (name: string, folder: string) => (await m.run(['accounts', 'add', name, folder])).stderr;
  assert.match(await refused('work', m.work), /declared already/);
  assert.match(await refused('again', `${m.work}/`), /declared already, as "work"/);
  assert.match(await refused('Work', m.work), /not an account name/);
  assert.match(await refused('rel', '.claude-x'), /absolute path/);
  assert.match(await refused('gone', path.join(m.dir, 'nothing')), /not a folder/);
  const out = path.join(m.dir, '.claude-out');
  fs.mkdirSync(out);
  logout(out);
  assert.match(await refused('out', out), /no claude\.ai login: log in there first, with CLAUDE_CONFIG_DIR='.*claude-out' claude auth login/);

  const shown = (await m.run(['accounts'])).stdout;
  assert.match(shown, /^main  .*\.claude \(in use\)  week 26% used/m);
  assert.match(shown, /^work  .*\.claude-work  week 91% used, resets Dec 2 at 6am \(America\/Sao_Paulo\); session 16%; week \(Fable\) 0%/m);
  assert.match(shown, /kharos never picks one/);

  assert.equal((await m.run(['accounts', 'remove', 'work'])).value, 0);
  assert.deepEqual(loadDeclared(m.env).accounts.map((a) => a.name), ['main']);
  assert.ok(fs.existsSync(path.join(m.work, 'auth.json')), 'the folder stays');
});

test('accounts: a declaration that cannot be read stops a launch and names the file', async () => {
  const m = await machine();
  fs.writeFileSync(accountsFile(m.env), JSON.stringify({ version: 1, accounts: { work: { config_dir: 'relative' } } }));
  const r = await m.run(['prepare'], 'Do it.');
  assert.equal(r.value, 1);
  assert.match(r.stderr, /accounts\.json\): it is not a kharos accounts file/);
  assert.equal(sessions(m.paths()).length, 0);
});

test('accounts: with none declared, a launch, the list and the registry are as before', async () => {
  const m = await machine(false);
  const r = await m.run(['prepare'], 'Do it.');
  assert.equal(r.stdout, 'k-0001 prepared: demo, claude-sonnet-5-5.\nNext: call RemoteTrigger with action "create" and body {"kharos_launch":"k-0001"}.\n');
  const s = sessions(m.paths())[0] as Session;
  assert.ok(!('config_dir' in s) && !('account_name' in s));
  assert.match((await m.run(['list'])).stdout, /^  working \(1\)\n  k-0001  launch prepared/);
  assert.ok(m.calls().every((c) => c.dir === 'unset' && !c.args.includes('/usage')), 'no usage is read');
  assert.match((await m.run(['prepare', '--account', 'work'], 'Do it.')).stdout, /^not launched:\n {2}no account "work" is declared on this machine \(none is\)/);
  assert.equal(sessions(m.paths()).length, 1);
});

test('accounts: --account launches on that account, with its own profile, files and environment', async () => {
  const m = await machine();
  const r = await m.run(['prepare', '--account', 'work'], 'Do it.');
  assert.equal(r.value, 0, r.stdout);
  assert.match(r.stdout, /^k-work-0001 prepared: demo/);
  assert.match(r.stdout, /^account: work \(named with --account\)$/m);
  assert.match(r.stdout, /^Next: run the kharos command with `fire k-work-0001`, once\. Do not call RemoteTrigger/m);
  assert.equal(sessions(m.paths()).length, 0, 'nothing on the account in use');
  const s = sessions(m.paths(m.work))[0] as Session;
  assert.deepEqual([s.id, s.account_name, s.config_dir, s.environment], ['k-work-0001', 'work', m.work, 'env_01WORK']);
  assert.ok(m.paths(m.work).state.includes(path.join('accounts', accountKey({ ...m.env, CLAUDE_CONFIG_DIR: m.work }) as string)), 'in the files it always had');
});

test('accounts: the account in use is launched on through RemoteTrigger, whoever names it', async () => {
  const m = await machine();
  for (const argv of [['prepare'], ['prepare', '--account', 'main']]) {
    const r = await m.run(argv, 'Do it.');
    assert.match(r.stdout, /Next: call RemoteTrigger with action "create"/);
  }
  assert.deepEqual(sessions(m.paths()).map((s) => [s.id, s.config_dir]), [['k-main-0001', null], ['k-main-0002', null]]);
  const other = await m.run(['prepare', '--account', 'main'], 'Do it.', { ...m.env, CLAUDE_CONFIG_DIR: m.work });
  assert.match(other.stdout, /fire k-main-0003/);
});

test('accounts: a profile pins an account, --account outranks the pin, and a pin that is not declared launches nothing', async () => {
  const m = await machine();
  assert.match((await m.run(['accounts', 'pin', 'work'])).stdout, /^profile demo pins account work/);
  assert.match((await m.run(['accounts', 'pin', 'nope'])).stderr, /no account "nope" is declared/);
  assert.match((await m.run(['accounts'])).stdout, /profile demo pins account work/);
  const pinned = await m.run(['prepare'], 'Do it.');
  assert.match(pinned.stdout, /^account: work \(pinned by the profile\)$/m);
  assert.equal(sessions(m.paths(m.work)).length, 1);
  assert.match((await m.run(['prepare', '--account', 'main'], 'Do it.')).stdout, /^account: main \(named with --account\)$/m);

  const before = sessions(m.paths()).length;
  config(m.paths(), { launch_account: 'gone' });
  const gone = await m.run(['prepare'], 'Do it.');
  assert.equal(gone.value, 1);
  assert.match(gone.stdout, /Profile "demo" pins account "gone", which is not declared on this machine \(declared: main, work\)/);
  fs.rmSync(accountsFile(m.env));
  assert.match((await m.run(['prepare'], 'Do it.')).stdout, /pins account "gone", which is not declared/, 'nor with no account declared at all');
  assert.equal(sessions(m.paths()).length, before, 'and never on the account in use instead');
  assert.match((await m.run(['accounts', 'unpin', '--profile', 'demo'])).stdout, /pins no account/);
  assert.equal((await m.run(['prepare'], 'Do it.')).value, 0);
});

test('accounts: a launch on another account stays on the same repository, or is refused', async () => {
  const m = await machine();
  const write = (paths: Paths, profiles: Record<string, string>, dflt: string | null) =>
    fs.writeFileSync(paths.config, JSON.stringify({ version: 1, default_profile: dflt, profiles: Object.fromEntries(Object.entries(profiles).map(([n, r]) => [n, { repo: `https://github.com/example/${r}`, environment: 'env_01X' }])), outputs: [] }));
  const target = (profile?: string, account?: string) => launchTarget(m.paths(), m.env, { account, profile }, () => null).profile;
  write(m.paths(m.work), { other: 'other', mydemo: 'demo' }, 'other');
  assert.equal(target(undefined, 'work'), 'mydemo', 'by the repository, not by the default of that account');
  write(m.paths(m.work), { demo: 'other', mydemo: 'demo' }, 'demo');
  assert.equal(target(undefined, 'work'), 'mydemo', 'a name two accounts share is not the same repository');
  assert.throws(() => target('demo', 'work'), (err: LaunchError) => /"demo" is example\/demo on the account in use and example\/other on account work/.test(err.message));
  write(m.paths(m.work), { a: 'demo', b: 'demo' }, null);
  assert.throws(() => target(undefined, 'work'), (err: LaunchError) => /has 2 profiles for example\/demo/.test(err.message));
  write(m.paths(m.work), { other: 'other' }, 'other');
  assert.throws(() => target(undefined, 'work'), (err: LaunchError) => /Account work has no profile for example\/demo/.test(err.message) && err.message.includes(`CLAUDE_CONFIG_DIR='${m.work}' claude`));
  assert.equal(target('other', 'work'), 'other', 'a profile only that account has is named there');
});

test('accounts: the environment of another account carries no login, token or option of the one in use', () => {
  const env = { HOME: '/h', PATH: '/bin', CLAUDE_CODE_OAUTH_TOKEN: 't', ANTHROPIC_API_KEY: 'k', ANTHROPIC_AUTH_TOKEN: 'a', CLAUDE_PLUGIN_OPTION_SLACK_WEBHOOK: 'w', CLAUDE_CODE_ENTRYPOINT: 'cli', KHAROS_NODE: 'n' };
  assert.deepEqual(accountEnv(env, '/h/.claude-work'), { HOME: '/h', PATH: '/bin', CLAUDE_CODE_ENTRYPOINT: 'cli', KHAROS_NODE: 'n', CLAUDE_CONFIG_DIR: '/h/.claude-work' });
  assert.equal(accountEnv(env, null), env, 'the account in use keeps its environment as it is');
  assert.ok(!('CLAUDE_CONFIG_DIR' in accountEnv({ ...env, CLAUDE_CONFIG_DIR: '/h/.claude-work' }, null)), 'the default account is the variable unset');
});

test('usage: the recorded output is read, and anything else is unknown', () => {
  const read = (text: string) => parseUsage(text);
  assert.deepEqual(read(fixture('usage-week.txt')), {
    windows: [
      { name: 'week (all models)', percent: 26, resets: 'Dec 6 at 1am (America/Sao_Paulo)' },
      { name: 'week (Fable)', percent: 2, resets: 'Dec 6 at 1am (America/Sao_Paulo)' },
    ],
  });
  assert.ok('windows' in read(fixture('usage-session.txt')));
  for (const text of [
    fixture('usage-no-login.txt'),
    '',
    "/usage isn't available in this environment.",
    'Current week (all models): about 26% used',
    'Current week (all models): 26% left',
    'Current week (Fable): 2% used',
    `${fixture('usage-week.txt')}Current week (all models): 3% used\n`,
    `Showing last-known usage\n${fixture('usage-week.txt')}`,
  ]) {
    assert.ok('why' in read(text), text);
  }
});

test('usage: an account with no login shows unknown, never a number, though /usage exits with 0', async () => {
  const m = await machine();
  assert.match((await m.run(['list'])).stdout, /^account work: week 91% used/m);
  logout(m.work);
  const r = await m.run(['list']);
  assert.match(r.stdout, /^account main \(in use\): week 26% used, resets Dec 6/m);
  assert.match(r.stdout, /^account work: usage unknown \(no claude\.ai login\)$/m, 'even with a fresh read kept');
  // Logged out, with everything else of a login still in the answer.
  login(m.work, 'work');
  const file = path.join(m.work, 'auth.json');
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), loggedIn: false }));
  assert.match((await m.run(['list'])).stdout, /^account work: usage unknown \(no claude\.ai login\)$/m);
  login(m.work, 'work');
  fs.writeFileSync(path.join(m.work, 'usage.txt'), 'a new format');
  assert.match((await m.run(['accounts', 'remove', 'main'])).stdout, /no longer declared/);
  fs.rmSync(m.paths(m.work).usage, { force: true });
  assert.match((await m.run(['list'])).stdout, /^account work: usage unknown \(\/usage did not show the week in the form kharos knows\)/m);
});

test('usage: each account is read by its own claude, kept a few minutes, and read again for another login', async () => {
  const m = await machine();
  const paths = m.paths(m.work);
  const env = accountEnv(m.env, m.work);
  const usageCalls = () => m.calls().filter((c) => c.args.includes('/usage'));
  await readUsage(paths, env, T0);
  await readUsage(paths, env, T0 + USAGE_TTL_MS - 1);
  assert.equal(usageCalls().length, 1);
  assert.equal(usageCalls()[0]?.dir, m.work);
  assert.match(usageCalls()[0]?.args ?? '', /--no-session-persistence --setting-sources {2}--strict-mcp-config/);
  assert.doesNotMatch(usageCalls()[0]?.args ?? '', /--disable-slash-commands/);
  await readUsage(paths, env, T0 + USAGE_TTL_MS);
  assert.equal(usageCalls().length, 2);
  const roles: Array<string | undefined> = [];
  await readUsage(paths, env, T0, async (_args, e) => (roles.push(e.KHAROS_ROLE), { stdout: '', error: null }));
  assert.deepEqual(roles, ['usage'], 'a kharos hook in the reading claude delivers and re-arms nothing');
  login(m.work, 'someone');
  assert.equal((await readUsage(paths, env, T0 + USAGE_TTL_MS + 1)).state, 'read');
  assert.equal(usageCalls().length, 3, 'a kept number is one login\'s');
});

test('usage: it is shown before a launch, near the limit it only warns, and the account never changes', async () => {
  const m = await machine();
  for (const [account, paths] of [['work', m.paths(m.work)], ['main', m.paths()]] as const) {
    const n = sessions(paths).length;
    const r = await m.run(['prepare', '--account', account], 'Do it.');
    assert.equal(r.value, 0);
    assert.match(r.stdout, /^account usage: main: week 26% used/m);
    assert.match(r.stdout, /^account usage: work: week 91% used/m);
    assert.equal(/^account warning: account work has used 91% of its week\. kharos only says so: it never changes the account\.$/m.test(r.stdout), account === 'work');
    assert.doesNotMatch(r.stdout, /warning: account main/, 'an account far from its limit is not warned about');
    assert.equal(sessions(paths).length, n + 1, 'launched where it was asked to');
  }
  // The account in use at its limit, with the other one free: an unnamed launch still goes to the one in use.
  login(path.join(m.dir, '.claude'), 'main', 'usage-session.txt');
  fs.writeFileSync(path.join(m.dir, '.claude', 'usage.txt'), 'Current week (all models): 100% used');
  login(m.work, 'work', 'usage-week.txt');
  fs.rmSync(m.paths().usage, { force: true });
  fs.rmSync(m.paths(m.work).usage, { force: true });
  const r = await m.run(['prepare'], 'Do it.');
  assert.match(r.stdout, /^account: main \(the account in use\)$/m);
  assert.match(r.stdout, /account main has used 100% of its week/);
  assert.equal(sessions(m.paths(m.work)).length, 1);
  // Below 85% of the week, no warning.
  fs.writeFileSync(path.join(m.dir, '.claude', 'usage.txt'), 'Current week (all models): 84% used');
  fs.rmSync(m.paths().usage, { force: true });
  assert.doesNotMatch((await m.run(['list'])).stdout, /warning: account main/);
});

test('accounts: an account that is named and cannot launch refuses, and nothing goes to another', async () => {
  const m = await machine();
  logout(m.work);
  const r = await m.run(['prepare', '--account', 'work'], 'Do it.');
  assert.equal(r.value, 1);
  assert.match(r.stdout, /not logged in with a claude\.ai account/);
  assert.match(r.stdout, /These checks are of account work: .*Nothing was launched on any other account\./);
  assert.equal(sessions(m.paths()).length + sessions(m.paths(m.work)).length, 0);
});

test('fire: the launch of another account is created and run once, by that account', async () => {
  const m = await machine();
  await m.run(['prepare', '--account', 'work'], 'Do it.');
  const at = locate(m.paths(), m.env, 'k-work-0001');
  const seen: Array<{ dir: string; step: string }> = [];
  const r = await fireElsewhere(at, { fire: firing(seen) });
  assert.deepEqual([r.ok, r.text], [true, 'k-work-0001 is open: https://claude.ai/code/session_01WORKSESSIONAAAAAAAAAA']);
  assert.deepEqual(seen, [{ dir: m.work, step: 'prepared' }, { dir: m.work, step: 'routine_created' }]);
  const again: typeof seen = [];
  assert.match((await fireElsewhere(locate(m.paths(), m.env, 'k-work-0001'), { fire: firing(again) })).text, /is open already/);
  assert.deepEqual(again, [], 'a launch that is open is never fired again');
});

test('fire: through the claude binary it runs with the folder of the account, in auto mode', async () => {
  const m = await machine();
  await m.run(['prepare', '--account', 'work'], 'Do it.');
  m.clearCalls();
  const r = await m.run(['fire', 'k-work-0001'], '', { ...m.env, CLAUDE_CODE_OAUTH_TOKEN: 'of-the-account-in-use' });
  assert.equal(r.value, 1);
  assert.match(r.stdout, /^k-work-0001 was not fired: the fire made no RemoteTrigger call; it answered: "done"\. Nothing was spent; \/kharos:run --resume k-work-0001 fires it once\./);
  const fires = m.calls().filter((c) => c.args.startsWith('-p'));
  assert.equal(fires.length, 1, 'and it is not tried again by itself');
  assert.ok(m.calls().every((c) => c.dir === m.work));
  assert.match(fires[0]?.args ?? '', /--permission-mode auto .*kharos_launch":"k-work-0001"/);
});

test('fire: what was refused waits for the person, and another login or the account in use fires nothing', async () => {
  const m = await machine();
  await m.run(['prepare', '--account', 'work'], 'Do it.');
  const seen: Array<{ dir: string; step: string }> = [];
  const at = () => locate(m.paths(), m.env, 'k-work-0001');
  const r = await fireElsewhere(at(), { fire: firing(seen, 'I will not') });
  assert.equal(r.ok, false);
  assert.match(r.text, /was not fired: Claude Code denied RemoteTrigger run; it answered: "I will not"/);
  assert.equal(at().session?.step, 'routine_created');
  assert.match((await m.run(['resume', 'k-work-0001'])).stdout, /^k-work-0001 is on account work, .*Do not call RemoteTrigger for it: run the kharos command with `fire k-work-0001`, once\./);

  login(m.work, 'someone');
  const n = seen.length;
  await assert.rejects(fireElsewhere(at(), { fire: firing(seen) }), /the account logged in in .*claude-work now is not the one that launched it/);
  login(m.work, 'work');
  await assert.rejects(fireElsewhere({ ...at(), env: { ...at().env, KHAROS_ROLE: 'reader' } }, { fire: firing(seen) }), /fires nothing/);
  const here = locate(m.paths(m.work), { ...m.env, CLAUDE_CONFIG_DIR: m.work }, 'k-work-0001');
  assert.equal(here.elsewhere, false);
  assert.match((await fireElsewhere(here, { fire: firing(seen) })).text, /call RemoteTrigger with action "run"/);
  assert.equal(seen.length, n);
  assert.equal((await fireElsewhere(at(), { fire: firing(seen) })).ok, true);
});

test('fire: an answer that was lost is read, never fired again', async () => {
  const m = await machine();
  await m.run(['prepare', '--account', 'work'], 'Do it.');
  const steps: string[] = [];
  const base = firing();
  const lossy: Fire = async (paths, id, env, t) => {
    const s = loadRegistry(paths).sessions[id] as Session;
    steps.push(s.step);
    if (s.step !== 'routine_created') return s.step === 'prepared' ? base(paths, id, env, t) : { ok: true, error: null, said: null, denied: [] };
    preToolUse({ paths, now: T0, env }, { hook_event_name: 'PreToolUse', tool_name: 'RemoteTrigger', tool_input: { action: 'run', trigger_id: 'trig_01WORK' } });
    return { ok: false, error: 'claude -p exited 1', said: null, denied: [] };
  };
  const r = await fireElsewhere(locate(m.paths(), m.env, 'k-work-0001'), { fire: lossy });
  assert.deepEqual(steps, ['prepared', 'routine_created', 'firing'], 'the third one only reads list_runs');
  assert.match(r.text, /may have been fired.*Do not launch it again/);
});

test('fire: an organization that turns auto mode off refuses a launch for another account', async () => {
  const m = await machine();
  fs.writeFileSync(path.join(m.work, 'remote-settings.json'), JSON.stringify({ permissions: { disableAutoMode: 'disable' } }));
  const r = await m.run(['prepare', '--account', 'work'], 'Do it.');
  assert.equal(r.value, 1);
  assert.match(r.stdout, /turn auto mode off .*could not be approved/);
  assert.equal(sessions(m.paths(m.work)).length, 0);
});

test('sessions: send, result, show, close and follow use the account that launched the session', async () => {
  const m = await machine();
  await m.run(['prepare', '--account', 'work'], 'Do it.');
  open(m.paths(m.work), 'k-work-0001');
  // A live follower, so the send starts no process.
  fs.mkdirSync(m.paths(m.work).followers, { recursive: true });
  fs.writeFileSync(path.join(m.paths(m.work).followers, 'k-work-0001.json'), JSON.stringify({ pid: process.pid, beat: new Date().toISOString(), since: new Date().toISOString(), kind: 'shell' }));
  m.clearCalls();
  const sent = await m.run(['send', 'k-work-0001'], 'Go on.');
  assert.match(sent.stdout, /^sent to k-work-0001/);
  assert.equal(fs.readFileSync(path.join(m.work, 'sent.txt'), 'utf8'), 'Go on.');
  assert.ok(m.calls().length > 0 && m.calls().every((c) => c.dir === m.work));
  assert.match((await m.run(['show', 'k-work-0001'])).stdout, /^k-work-0001 running .*account work/);
  assert.match((await m.run(['show', '1'])).stdout, /^k-work-0001/, 'a number names it too');
  updateRegistry(m.paths(m.work), (reg) => {
    (reg.sessions['k-work-0001'] as Session).result = { status: 'ok', pr: null, branch: 'b', summary: null, question: null };
  });
  const result = (await m.run(['result', 'k-work-0001'])).stdout;
  assert.match(result, /ended with KHAROS-DONE: ok/);
  assert.ok(result.includes(`CLAUDE_CONFIG_DIR='${m.work}' claude --teleport cse_01WORK`), 'continued with the same account');
  assert.match((await m.run(['followers', 'k-work-0001'])).stdout, /a live follower already reads k-work-0001/);
  fs.rmSync(path.join(m.paths(m.work).followers, 'k-work-0001.json'));
  assert.match((await m.run(['followers', 'k-work-0001'])).stdout, /The session id is k-work-0001\./);

  // The folder now holds another login: nothing reaches the session through it.
  login(m.work, 'someone');
  fs.rmSync(path.join(m.work, 'sent.txt'));
  const refused = await m.run(['send', 'k-work-0001'], 'Hello.');
  assert.equal(refused.value, 1);
  assert.match(refused.stderr, /is not the one that launched it, and kharos never reaches a session through another account/);
  assert.match((await m.run(['close', 'k-work-0001', '--ask-stop'])).stderr, /is not the one that launched it/);
  assert.ok(!fs.existsSync(path.join(m.work, 'sent.txt')) && !fs.existsSync(path.join(m.dir, '.claude', 'sent.txt')));
  login(m.work, 'work');
  assert.match((await m.run(['accounts', 'remove', 'work'])).stderr, /has open sessions \(k-work-0001\)/);
  assert.match((await m.run(['close', 'k-work-0001'])).stdout, /no longer followed/);
  assert.equal(sessions(m.paths(m.work))[0]?.step, 'closed');
  assert.equal((await m.run(['accounts', 'remove', 'work'])).value, 0);
});

test('sessions: a wait reads with the account that launched the session', async () => {
  const m = await machine();
  await m.run(['prepare', '--account', 'work'], 'Do it.');
  open(m.paths(m.work), 'k-work-0001');
  const at = locate(m.paths(), m.env, 'k-work-0001');
  const dirs: string[] = [];
  let t = T0;
  const o = await wait(at.paths, {
    id: at.ref,
    since: null,
    maxMs: 30_000,
    minIntervalMs: 15_000,
    maxIntervalMs: 60_000,
    env: at.env,
    now: () => t,
    sleep: async (ms) => void (t += Math.max(ms, 1)),
    read: async (paths, reads, env, now) => {
      dirs.push(env.CLAUDE_CONFIG_DIR ?? 'unset');
      for (const r of reads) postToolUse({ paths, now, env }, { hook_event_name: 'PostToolUse', tool_name: 'RemoteTrigger', tool_input: { action: r.action, ...r.params }, tool_response: response(200, { has_more: false }, fixture('log-foreground-command.txt')) });
      return { ok: true, cost_usd: 0, error: null };
    },
  });
  assert.equal(o.error, undefined);
  assert.ok(dirs.length > 0 && dirs.every((d) => d === m.work));
  assert.notEqual(sessions(m.paths(m.work))[0]?.state, 'invisible');
});

test('sessions: the log of another account is read by a reader of that account, not by RemoteTrigger here', async () => {
  const m = await machine();
  await m.run(['prepare', '--account', 'work'], 'Do it.');
  open(m.paths(m.work), 'k-work-0001');
  const at = locate(m.paths(), m.env, 'k-work-0001');
  const dirs: string[] = [];
  const problem = await readElsewhere(at, T0, {
    read: async (paths, reads, env, now) => {
      dirs.push(env.CLAUDE_CONFIG_DIR ?? 'unset');
      for (const r of reads) postToolUse({ paths, now, env }, { hook_event_name: 'PostToolUse', tool_name: 'RemoteTrigger', tool_input: { action: r.action, ...r.params }, tool_response: response(200, { has_more: false }, fixture('log-write-done.txt')) });
      return { ok: true, cost_usd: 0, error: null };
    },
  });
  assert.equal(problem, null);
  assert.deepEqual(dirs, [m.work]);
  m.clearCalls();
  const shown = (await m.run(['log', 'k-work-0001', '3', '--session', 'sess-1'])).stdout;
  assert.doesNotMatch(shown, /Call RemoteTrigger/);
  assert.match(shown, /not read now \(the reader made no RemoteTrigger call\)/, 'a read that did not land says so');
  assert.ok(m.calls().every((c) => c.dir === m.work));
});

test('sessions: ids from before accounts were declared stay with the account in use, and name another with its name', async () => {
  const m = await machine(false);
  await m.run(['prepare', '--title', 'of main'], 'Do it.');
  await m.run(['prepare', '--title', 'of work'], 'Do it.', { ...m.env, CLAUDE_CONFIG_DIR: m.work });
  for (const [name, folder] of [['main', path.join(m.dir, '.claude')], ['work', m.work]] as const) await m.run(['accounts', 'add', name, folder]);
  open(m.paths(m.work), 'k-0001');
  assert.equal(locate(m.paths(), m.env, 'k-0001').session?.title, 'of main');
  const work = locate(m.paths(), m.env, 'work/k-0001');
  assert.deepEqual([work.session?.title, work.elsewhere, work.env.CLAUDE_CONFIG_DIR], ['of work', true, m.work]);
  assert.equal(locate(m.paths(m.work), { ...m.env, CLAUDE_CONFIG_DIR: m.work }, 'k-0001').session?.title, 'of work');
  assert.match((await m.run(['followers', 'work/k-0001'])).stdout, /The session id is work\/k-0001\./);
  assert.equal(relabel('/kharos:send k-0001 "x", kharos follow k-0001 --detach, branch kharos/k-0001, /kharos:run --resume k-0001, k-00012', work), '/kharos:send work/k-0001 "x", kharos follow work/k-0001 --detach, branch kharos/k-0001, /kharos:run --resume work/k-0001, k-00012');
  const list = (await m.run(['list'])).stdout;
  assert.match(list, /^account main \(in use\)[^\n]*\n\n  working \(1\)\n  k-0001 .*of main/m);
  assert.match(list, /^account work[^\n]*\n(?:  [^\n]*\n)*(?:warning: [^\n]*\n(?:  [^\n]*\n)*)?\n  working \(1\)\n  work\/k-0001 .*of work/m);
  assert.throws(() => locate(m.paths(), m.env, 'nope/k-0001'), /no account "nope" is declared/);
  assert.throws(() => locate(m.paths(), m.env, 'work/k-0009'), /no session k-0009 on account work/);
  const third = path.join(m.dir, '.claude-third');
  login(third, 'third');
  config(m.paths(third));
  await m.run(['prepare'], 'Do it.', { ...m.env, CLAUDE_CONFIG_DIR: third });
  updateRegistry(m.paths(), (reg) => void delete reg.sessions['k-0001']);
  updateRegistry(m.paths(third), (reg) => {
    const s = Object.values(reg.sessions)[0] as Session;
    reg.sessions = { 'k-0001': { ...s, id: 'k-0001' } };
  });
  await m.run(['accounts', 'add', 'third', third]);
  assert.throws(() => locate(m.paths(), m.env, 'k-0001'), /more than one account: name the one you mean \(work\/k-0001, third\/k-0001\)/);
});

test('sessions: an id carries the name of a declared account, and a number finds it', () => {
  assert.equal(formatId(7), 'k-0007');
  assert.equal(formatId(7, 'my-work2'), 'k-my-work2-0007');
  const reg = { version: 1 as const, next_seq: 9, sessions: { 'k-a-0007': { id: 'k-a-0007' }, 'k-a-10007': { id: 'k-a-10007' } } as unknown as Record<string, Session> };
  assert.equal(findSession(reg, '7')?.id, 'k-a-0007');
  assert.equal(findSession(reg, '10007')?.id, 'k-a-10007');
});

test('hooks: a session of another declared account keeps a follower of its own account, and its state is said at the start', async () => {
  const m = await machine();
  await m.run(['prepare', '--account', 'work'], 'Do it.');
  open(m.paths(m.work), 'k-work-0001');
  const ctx = { paths: m.paths(), now: Date.now() + 3600_000, env: m.env };
  assert.match(String(sessionStart(ctx, { hook_event_name: 'SessionStart' })?.systemMessage), /1 open session\(s\) with no follower: k-work-0001/);
  const started: Array<[string[], string | undefined]> = [];
  const out = stop({ ...ctx, spawner: (args, _log, env) => (started.push([args, env.CLAUDE_CONFIG_DIR]), process.pid) }, { hook_event_name: 'Stop' });
  assert.deepEqual(started, [[['follow', 'k-work-0001'], m.work]]);
  assert.match(String(out?.systemMessage), /k-work-0001 had no follower/);
  // An unreadable account does not hold up the turn of the account in use.
  fs.writeFileSync(m.paths(m.work).registry, 'not json');
  assert.match(String(stop({ ...ctx, spawner: () => null }, { hook_event_name: 'Stop' })?.systemMessage), /account work could not be checked/);
  fs.writeFileSync(accountsFile(m.env), 'not json');
  assert.match(String(stop({ ...ctx, spawner: () => null }, { hook_event_name: 'Stop' })?.systemMessage), /the declared accounts could not be checked/);
});

test('CLAUDE_CONFIG_DIR: a launch and the doctor say which account it means', async () => {
  const m = await machine(false);
  const none = { accounts: [] };
  assert.equal(configDirNote(m.env, none), null);
  const explicit = { ...m.env, CLAUDE_CONFIG_DIR: path.join(m.dir, '.claude') };
  assert.match(configDirNote(explicit, none) ?? '', /the default folder: Claude Code may then use another login than with it unset/);
  const r = await m.run(['prepare'], 'Do it.', { ...m.env, CLAUDE_CONFIG_DIR: m.work });
  assert.match(r.stdout, /^k-0001 prepared/, 'the launch itself is as before');
  assert.match(r.stdout, /^account note: CLAUDE_CONFIG_DIR is set: .* uses the account logged in .*\.claude-work, not the default one\.$/m);
  const auth = { loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', account: 'sha256:x', email: null };
  const deps = { claudeVersion: () => '2.1.333', auth: () => auth, managedPolicy: () => ({ status: 'absent', file: 'x' }), authIn: (env: NodeJS.ProcessEnv) => (env.CLAUDE_CONFIG_DIR ? null : auth) } as unknown as DoctorDeps;
  const empty = resolvePaths({ ...m.env, HOME: path.join(m.dir, 'empty') });
  const named = (env: NodeJS.ProcessEnv, declared = none as ReturnType<typeof loadDeclared>) => runDoctor(empty, { now: T0, env, declared }, deps).filter((c) => /^account /.test(c.name)).map((c) => [c.name, c.level]);
  assert.deepEqual(named(m.env), []);
  assert.deepEqual(named(explicit), [['account folder', 'warn']]);
  const declared = { accounts: [{ name: 'main', folder: path.join(m.dir, '.claude'), dir: null }, { name: 'work', folder: m.work, dir: m.work }] };
  assert.deepEqual(named(m.env, declared), [['account main', 'ok'], ['account work', 'warn']]);
});

test('CLAUDE_CONFIG_DIR: set to the default folder, a launch that names the default account still goes to it', async () => {
  const m = await machine();
  const explicit = { ...m.env, CLAUDE_CONFIG_DIR: path.join(m.dir, '.claude') };
  const r = await m.run(['prepare', '--account', 'main'], 'Do it.', explicit);
  assert.match(r.stdout, /fire k-main-0001/);
  const at = locate(m.paths(), explicit, 'k-main-0001');
  assert.equal(at.elsewhere, true);
  assert.ok(!('CLAUDE_CONFIG_DIR' in at.env));
});

test('KHAROS_HOME: accounts cannot be told apart in one folder, so none is declared or named', async () => {
  const m = await machine();
  const env = { ...m.env, KHAROS_HOME: path.join(m.dir, 'one') };
  assert.deepEqual(loadDeclared(env).accounts, []);
  assert.match((await m.run(['accounts', 'add', 'x', m.work], '', env)).stderr, /KHAROS_HOME is set/);
  assert.match((await m.run(['prepare', '--account', 'work'], 'Do it.', env)).stdout, /not launched:\n {2}KHAROS_HOME is set/);
});

test('outputs: the hook after a call and at a turn end delivers the other accounts\' events, with only the Slack webhook of the account in use', async () => {
  const m = await machine();
  const dump = path.join(m.dir, 'command-env.txt');
  const outputs = [{ type: 'slack' }, { type: 'command', argv: ['/bin/sh', '-c', `env > "${dump}"`] }];
  for (const p of [m.paths(), m.paths(m.work)]) fs.writeFileSync(p.config, JSON.stringify({ ...JSON.parse(fs.readFileSync(p.config, 'utf8')), outputs }));
  const event = (session: string): KharosEvent => ({
    schema: 'kharos.event.v1', id: `${session}:waiting_permission:1`, event: 'session.waiting_permission', class: 'needs_you', session,
    title: `of ${session}`, state: 'waiting_permission', previous_state: 'running', since: '2026-11-25T18:40:00Z', at: '2026-11-25T18:44:10Z',
    url: null, repo: 'example/demo', pr: null, branch: null, reason: 'a question', open_notice: null,
  });
  const webhook = 'https://hooks.slack.com/services/T0/B0/main';
  const env: NodeJS.ProcessEnv = { ...m.env, CLAUDE_PLUGIN_OPTION_SLACK_WEBHOOK: webhook, CLAUDE_CODE_OAUTH_TOKEN: 'main-token', ANTHROPIC_API_KEY: 'main-key' };
  const posts: string[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    posts.push(`${url} ${JSON.parse(String(init.body)).text.split('\n')[1]}`);
    return new Response('ok', { status: 200 });
  }) as unknown as typeof fetch;
  const ctx = { paths: m.paths(), now: T0, env, spawner: () => null, fetch: fakeFetch, ownerType: () => null };
  const hook = (name: string, c = ctx) => captured(() => runHook(name, c, () => JSON.stringify({ hook_event_name: name, tool_name: 'RemoteTrigger', tool_input: { action: 'list' }, tool_response: response(200, { data: [] }) })));

  // A hook with no webhook leaves the other account's Slack message queued, with no try counted.
  enqueue(m.paths(m.work), [event('k-work-0001')]);
  const { CLAUDE_PLUGIN_OPTION_SLACK_WEBHOOK: _, ...bare } = env;
  for (let i = 0; i < 6; i++) assert.equal((await hook('stop', { ...ctx, env: bare })).value, 0);
  assert.deepEqual(posts, []);
  assert.deepEqual(readOutbox(m.paths(m.work)).map((x) => [x.done, x.attempts, x.gave_up]), [[['config:1:command'], {}, undefined]]);

  // A turn end delivers the work account's events and leaves those of the account in use as before.
  enqueue(m.paths(), [event('k-0001')]);
  assert.equal((await hook('stop')).value, 0);
  assert.deepEqual(posts, [`${webhook} of k-work-0001`]);
  assert.deepEqual(readOutbox(m.paths(m.work)), []);
  assert.equal(readOutbox(m.paths()).length, 1);
  const got = fs.readFileSync(dump, 'utf8');
  assert.match(got, new RegExp(`^CLAUDE_CONFIG_DIR=${m.work}$`, 'm'));
  assert.doesNotMatch(got, /CLAUDE_PLUGIN_OPTION_|CLAUDE_CODE_OAUTH_TOKEN|ANTHROPIC_API_KEY|main-token|main-key/);

  // After a call, the account in use goes first.
  posts.length = 0;
  enqueue(m.paths(m.work), [event('k-work-0002')]);
  assert.equal((await hook('post-tool-use')).value, 0);
  assert.deepEqual(posts, [`${webhook} of k-0001`, `${webhook} of k-work-0002`]);

  // An unreadable outbox of another account holds up neither the hook nor the account in use.
  posts.length = 0;
  enqueue(m.paths(), [event('k-0002')]);
  fs.writeFileSync(m.paths(m.work).outbox, 'not json');
  assert.equal((await hook('post-tool-use')).value, 0);
  assert.deepEqual(posts, [`${webhook} of k-0002`]);
  assert.match(fs.readFileSync(path.join(m.paths().state, 'hook-errors.log'), 'utf8'), /post-tool-use: .*outbox/s);
  fs.rmSync(m.paths(m.work).outbox);

  // An unreadable accounts file neither.
  posts.length = 0;
  enqueue(m.paths(), [event('k-0003')]);
  fs.writeFileSync(accountsFile(m.env), 'not json');
  assert.equal((await hook('post-tool-use')).value, 0);
  assert.deepEqual(posts, [`${webhook} of k-0003`]);

  // With no account declared, a turn end delivers nothing.
  const none = await machine(false);
  for (const p of [none.paths(), none.paths(none.work)]) fs.writeFileSync(p.config, JSON.stringify({ ...JSON.parse(fs.readFileSync(p.config, 'utf8')), outputs }));
  enqueue(none.paths(none.work), [event('k-0001')]);
  posts.length = 0;
  assert.equal((await hook('stop', { ...ctx, paths: none.paths(), env: { ...none.env, CLAUDE_PLUGIN_OPTION_SLACK_WEBHOOK: webhook } })).value, 0);
  assert.deepEqual(posts, []);
  assert.equal(readOutbox(none.paths(none.work)).length, 1);
});
