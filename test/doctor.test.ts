import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CLOUD_PLAN_NAMES, CLOUD_PLANS } from '../src/account.ts';
import { actionNames } from '../src/actions.ts';
import { main, runHook } from '../src/cli.ts';
import { accountChecks, formatChecks, runDoctor, type DoctorDeps } from '../src/doctor.ts';
import { recordAccess } from '../src/repo.ts';
import { PLAIN } from '../src/render.ts';
import { saveEnvironments } from '../src/state.ts';
import { captured, frontmatter, HEADS_EMPTY, HEADS_OK, sandbox, T0, writeConfig, WIDE } from './helpers.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function deps(over: Partial<DoctorDeps> = {}): DoctorDeps {
  return {
    claudeVersion: () => '2.1.332 (Claude Code)',
    auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'pro', account: 'sha256:x' }),
    heads: () => HEADS_OK,
    ownerType: () => 'User',
    settings: () => ({ status: 'found', text: JSON.stringify({ permissions: { allow: ['Bash(npm test *)'] } }) }),
    hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
    managedPolicy: () => ({ status: 'absent', file: '/home/person/.claude/remote-settings.json' }),
    setupScript: () => ({ status: 'absent' }),
    repoRole: () => 'admin',
    ...over,
  };
}

test('doctor: the claude check fails below the floor the plugin manifest asks of Claude Code, and passes at it', () => {
  // The oracle is the manifest's engines field, which Claude Code itself enforces on install: a doctor
  // that passed a version the plugin cannot install on would send the person to a broken setup.
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8')) as { engines: { 'claude-code': string } };
  const floor = /^>=(\d+)\.(\d+)\.(\d+)$/.exec(manifest.engines['claude-code']);
  assert.ok(floor, 'engines.claude-code is a >= floor');
  const [major, minor, patch] = [Number(floor[1]), Number(floor[2]), Number(floor[3])];
  const level = (version: string) =>
    accountChecks({ noRemoteTool: false, env: {} }, deps({ claudeVersion: () => `${version} (Claude Code)` })).find((c) => c.name === 'claude')?.level;
  assert.equal(level(`${major}.${minor}.${patch}`), 'ok');
  assert.equal(level(`${major}.${minor}.${patch - 1}`), 'fail');
  assert.equal(level(`${major}.${minor + 1}.0`), 'ok');
});

test('doctor: a ready profile passes, with the Claude side still to be seen', () => {
  const sb = sandbox();
  writeConfig(sb);
  saveEnvironments(sb.paths, [{ id: 'env_01TESTENVIRONMENT', routines: 2, last_used: null }], T0);
  const checks = runDoctor(sb.paths, { now: T0, env: sb.env }, deps());
  assert.equal(checks.filter((c) => c.level === 'fail').length, 0);
  const text = formatChecks(checks, { verbose: true, look: WIDE });
  assert.match(text, /demo: claude access: not checked yet/);
  assert.match(text, /demo: environment: env_01TESTENVIRONMENT \(used by 2/);
  assert.match(text, /Ready to launch; Claude's GitHub access is not confirmed yet for demo/);
  assert.doesNotMatch(formatChecks(checks, { look: WIDE }), /^ {2}info/m, 'information lines show only with --verbose');
});

test('doctor: the closing verdict wraps within the width like the checks above it, keeping every word', () => {
  const sb = sandbox();
  writeConfig(sb, {
    profiles: {
      demo: { repo: 'https://github.com/example/demo', environment: 'env_01TESTENVIRONMENT' },
      'payments-service-staging': { repo: 'https://github.com/example/payments-service', environment: 'env_01TESTENVIRONMENT' },
    },
  });
  saveEnvironments(sb.paths, [{ id: 'env_01TESTENVIRONMENT', routines: 2, last_used: null }], T0);
  const text = formatChecks(runDoctor(sb.paths, { now: T0, env: sb.env }, deps()), { look: PLAIN });
  // The doctor skill shows this output in a code block as it is, so no line may pass the look's width.
  for (const line of text.split('\n')) assert.ok(line.length <= PLAIN.width, `within ${PLAIN.width} columns: ${line}`);
  assert.match(
    text.replace(/\n/g, ' '),
    /Ready to launch; Claude's GitHub access is not confirmed yet for demo, payments-service-staging: the first launch checks it before any session starts, at no cost\./,
  );
});

test('doctor: every plan that runs cloud sessions passes, and the warning and the README name the same plans', () => {
  const planCheck = (subscriptionType: string) =>
    accountChecks({ env: {} }, deps({ auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType, account: 'sha256:x' }) })).find((c) => c.name === 'plan');
  for (const plan of CLOUD_PLANS) {
    assert.equal(planCheck(plan)?.level, 'ok', plan);
    assert.match(CLOUD_PLAN_NAMES, new RegExp(`\\b${plan}\\b`, 'i'), `the plan names include ${plan}`);
  }
  assert.equal(CLOUD_PLAN_NAMES.split(/, | or /).length, CLOUD_PLANS.length, 'the plan names list no other plan');
  const free = planCheck('free');
  assert.equal(free?.level, 'warn');
  assert.equal(free?.detail, `subscription "free"; cloud sessions need ${CLOUD_PLAN_NAMES}`);
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes(`on a ${CLOUD_PLAN_NAMES} plan`), 'the README requirements name the same plans');
});

test('doctor: the keys of the deadline and of the timed ends are named as ignored, and the configuration still loads', () => {
  const sb = sandbox();
  writeConfig(sb, {
    profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01TESTENVIRONMENT', deadline_min: 120 } },
    watch: { unmarked_end_min: 5, quiet_end_min: 40 },
  });
  const checks = runDoctor(sb.paths, { now: T0, env: sb.env }, deps());
  const text = formatChecks(checks, { look: WIDE });
  assert.match(text, /^ {2}warn {2}config: watch\.unmarked_end_min, watch\.quiet_end_min, profiles\.demo\.deadline_min are ignored: kharos no longer ends a session at a time, only on a declaration/m);
  assert.match(text, /Remove them from .*config\.json; the next change kharos writes there drops them too\./);
  assert.doesNotMatch(text, /^(?: {2}|▎ )fail {2}config/m);
  // Without them, nothing is said.
  writeConfig(sb);
  assert.doesNotMatch(formatChecks(runDoctor(sb.paths, { now: T0, env: sb.env }, deps()), { look: WIDE }), /are ignored|is ignored/);
});

test('doctor: each gap comes with its fix', () => {
  const sb = sandbox();
  writeConfig(sb);
  recordAccess(sb.paths, 'https://github.com/example/demo', 'denied', 'repo_access_denied', T0);
  saveEnvironments(sb.paths, [{ id: 'env_other', routines: 1, last_used: null }], T0);
  const checks = runDoctor(
    sb.paths,
    { now: T0, env: { ...sb.env, ANTHROPIC_API_KEY: 'k' }, noRemoteTool: true },
    deps({ claudeVersion: () => '2.1.200 (Claude Code)', heads: () => HEADS_EMPTY }),
  );
  const text = formatChecks(checks, { look: WIDE });
  assert.match(text, /fail {2}claude: .*needs 2\.1\.326/);
  assert.match(text, /fail {2}login: ANTHROPIC_API_KEY/);
  assert.match(text, /fail {2}remote tool/);
  assert.match(text, /fail {2}demo: repo: example\/demo has no commit/);
  assert.match(text, /fail {2}demo: claude access: .*repo_access_denied/);
  assert.match(text, /github\.com\/settings\/installations/);
  assert.match(text, /warn {2}demo: environment/);
  assert.match(text, /problem\(s\) to fix/);
});

test('doctor: an unreadable registry is a failed check, and the other checks still run', () => {
  const sb = sandbox();
  writeConfig(sb);
  fs.mkdirSync(path.dirname(sb.paths.registry), { recursive: true });
  fs.writeFileSync(sb.paths.registry, '{"version":1}');
  const checks = runDoctor(sb.paths, { now: T0, env: sb.env }, deps());
  const registry = checks.find((c) => c.name === 'registry');
  assert.equal(registry?.level, 'fail');
  assert.ok(registry?.detail.startsWith(`state could not be read (${sb.paths.registry}): `));
  assert.deepEqual(registry?.fix, ['Repair or move that file.']);
  assert.equal(checks.find((c) => c.name === 'demo: repo')?.level, 'ok');
  assert.equal(checks.find((c) => c.name === 'config')?.level, 'ok');
  assert.match(formatChecks(checks, { look: WIDE }), /problem\(s\) to fix/);
});

test('doctor: wrongly shaped environments and repos files are failed checks, not a crash', () => {
  const sb = sandbox();
  writeConfig(sb);
  fs.mkdirSync(path.dirname(sb.paths.environments), { recursive: true });
  fs.writeFileSync(sb.paths.environments, '{}');
  fs.writeFileSync(sb.paths.repos, 'null');
  const checks = runDoctor(sb.paths, { now: T0, env: sb.env }, deps());
  for (const [name, file] of [['environments', sb.paths.environments], ['repos', sb.paths.repos]] as const) {
    const c = checks.find((x) => x.name === name);
    assert.equal(c?.level, 'fail', `${name} fails`);
    assert.ok(c?.detail.startsWith(`state could not be read (${file}): `));
  }
  assert.equal(checks.find((c) => c.name === 'demo: repo')?.level, 'ok');
});

test('cli: a wrongly shaped registry prints one line naming the file and exits 1', async () => {
  const sb = sandbox();
  fs.mkdirSync(path.dirname(sb.paths.registry), { recursive: true });
  fs.writeFileSync(sb.paths.registry, '{"version":1}');
  const r = await captured(() => main(['list'], sb.env, () => ''));
  assert.equal(r.value, 1);
  assert.equal(r.stderr, `kharos: state could not be read (${sb.paths.registry}): it is not a kharos registry (it needs "next_seq" and "sessions" of objects). Do not run again; show this to the person.\n`);
  assert.equal(r.stdout, '');
});

test('config: a syntax error is one line from the CLI and a failed doctor check', async () => {
  const sb = sandbox();
  fs.mkdirSync(path.dirname(sb.paths.config), { recursive: true });
  fs.writeFileSync(sb.paths.config, '{"version": 1, "profiles": {},}');
  const r = await captured(() => main(['prepare'], sb.env, () => 'Fix the typo.'));
  assert.equal(r.value, 1);
  const lines = (r.stdout + r.stderr).trim().split('\n');
  assert.equal(lines[0], 'not launched:');
  assert.equal(lines.length, 2);
  assert.ok(lines[1]!.trim().startsWith(`${sb.paths.config}: invalid JSON (`));
  assert.doesNotMatch(r.stdout + r.stderr, /\n\s+at /);
  const c = runDoctor(sb.paths, { now: T0, env: sb.env }, deps()).find((x) => x.name === 'config');
  assert.equal(c?.level, 'fail');
  assert.ok(c?.detail.startsWith(`${sb.paths.config}: invalid JSON (`));
});

test('doctor: no configuration points to setup', () => {
  const sb = sandbox();
  assert.match(formatChecks(runDoctor(sb.paths, { now: T0, env: sb.env }, deps()), { look: WIDE }), /no configuration .*\n▎ {7}Run \/kharos:setup/);
});

test('plugin: every hook event in hooks.json has a handler', async () => {
  const sb = sandbox();
  const hooks = JSON.parse(fs.readFileSync(path.join(ROOT, 'hooks/hooks.json'), 'utf8'));
  const events = (Object.values(hooks.hooks) as any[]).flatMap((entries) => entries.flatMap((e: any) => e.hooks.map((h: any) => h.args[2] as string)));
  assert.ok(events.length > 0);
  for (const event of events) {
    const r = await captured(() => runHook(event, sb.ctx(T0), () => '{}'));
    assert.equal(r.value, 0, `hook ${event} is handled`);
    assert.doesNotMatch(r.stderr, /unknown hook event/);
  }
  assert.equal((await captured(() => runHook('not-an-event', sb.ctx(T0), () => '{}'))).value, 1);
});

test('plugin: /kharos is the short form of every action, with the same instructions and permissions', async () => {
  const skill = (dir: string) => fs.readFileSync(path.join(ROOT, 'skills', dir, 'SKILL.md'), 'utf8');
  const rules = (dir: string) => (frontmatter(skill(dir))['allowed-tools'] ?? '').split(', ').filter(Boolean);
  const short = frontmatter(skill('dispatch'));
  assert.equal(short.name, 'kharos', 'the name that gives the bare /kharos');
  assert.equal(short['disable-model-invocation'], 'true');
  assert.ok(!fs.existsSync(path.join(ROOT, 'skills', 'kharos')), 'no other skill takes the name by its folder');

  const own = 'Bash(/bin/sh "${CLAUDE_PLUGIN_ROOT}/scripts/kharos" action:*)';
  const wanted = new Set([own, ...actionNames(ROOT).flatMap(rules)]);
  assert.deepEqual(rules('dispatch').sort(), [...wanted].sort(), 'pre-approves what the actions pre-approve, and nothing else');

  const sb = sandbox();
  const env = { ...sb.env, CLAUDE_PLUGIN_ROOT: ROOT };
  const run = (argv: string[]) => captured(() => main(['action', ...argv], env, () => ''));
  const log = (await run(['log', '--session', 'sess-1'])).stdout;
  assert.ok(log.includes(`/bin/sh "${ROOT}/scripts/kharos" log $ARGUMENTS --session sess-1`), 'the command of /kharos:log, with the arguments left open');
  assert.doesNotMatch(log, /\$\{CLAUDE_|^---/);

  for (const argv of [[], ['nope']]) {
    const r = await run(argv);
    assert.equal(r.value, 0);
    for (const name of actionNames(ROOT)) assert.ok(r.stdout.includes(`  ${name}: ${frontmatter(skill(name)).description}`), `lists ${name}`);
    assert.doesNotMatch(r.stdout, / (dispatch|kharos-guide|launch): /);
  }
  assert.match((await run(['nope'])).stdout, /there is no action "nope"/);
});

test('plugin: no skill pre-approves a change of the declared accounts, only listing them', () => {
  // A rule that ends in :* covers every command it is the start of; any other covers only that command.
  const covers = (dir: string, command: string) =>
    (frontmatter(fs.readFileSync(path.join(ROOT, 'skills', dir, 'SKILL.md'), 'utf8'))['allowed-tools'] ?? '').split(', ').some((rule) => {
      const pattern = /^Bash\((.*)\)$/.exec(rule)?.[1] ?? '';
      return pattern.endsWith(':*') ? command.startsWith(pattern.slice(0, -2)) : command === pattern;
    });
  const accounts = '/bin/sh "${CLAUDE_PLUGIN_ROOT}/scripts/kharos" accounts';
  for (const dir of ['setup', 'accounts', 'dispatch']) assert.ok(covers(dir, `${accounts} detect`), `${dir} lists without a prompt`);
  for (const dir of ['accounts', 'dispatch']) assert.ok(covers(dir, accounts), `${dir} shows the accounts without a prompt`);
  const writes = ['detect --declare work=/home/me/.claude-work', "detect --declare 'work=/home/me/a b'", 'detect --declare=work=/home/me/w', '--declare detect work=/home/me/w', 'add work /home/me/w', 'remove work', 'pin work', 'unpin'];
  for (const dir of fs.readdirSync(path.join(ROOT, 'skills'))) {
    for (const write of writes) assert.ok(!covers(dir, `${accounts} ${write}`), `${dir}: accounts ${write} asks the person`);
  }
  // A !-block runs before any question can be asked, so it may not carry the arguments to a command that changes accounts.
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'skills', 'accounts', 'SKILL.md'), 'utf8'), /```!/);
});

test('plugin: skills call commands the CLI knows, and the manifest matches the package', async () => {
  const sb = sandbox();
  for (const name of fs.readdirSync(path.join(ROOT, 'skills'))) {
    const text = fs.readFileSync(path.join(ROOT, 'skills', name, 'SKILL.md'), 'utf8');
    const fm = frontmatter(text);
    assert.ok(fm.description, `${name} has a description`);
    for (const m of text.matchAll(/scripts\/kharos" ([a-z-]+)/g)) {
      const command = m[1] as string;
      const r = await captured(() => main([command], sb.env, () => ''));
      assert.ok(!(r.value === 2 && /unknown command/.test(r.stderr)), `${name} calls kharos ${command}, which the CLI knows`);
    }
    if (name !== 'kharos-guide' && name !== 'launch' && name !== 'watch') assert.equal(fm['disable-model-invocation'], 'true', `${name} is for the person only`);
  }
  assert.equal((await captured(() => main(['not-a-command'], sb.env, () => ''))).value, 2);
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin/plugin.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(manifest.name, 'kharos');
  assert.equal(manifest.version, pkg.version);
});
