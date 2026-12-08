import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { migrate, planMigration, unmigratedNote } from '../src/accounts.ts';
import { loadConfig, pickProfile, parseConfig, type Profile } from '../src/config.ts';
import { formatChecks, permissionsQuiet, runDoctor, type DoctorDeps } from '../src/doctor.ts';
import type { ManagedPolicy } from '../src/managed-policy.ts';
import { accountKey, resolvePaths, sharedPaths } from '../src/paths.ts';
import { updateRegistry } from '../src/registry.ts';
import { result as showResult } from '../src/commands.ts';
import { saveEnvironments } from '../src/state.ts';
import { applyUnblockAll, describeUnblockAll, preview, readUnblockAll } from '../src/unblock-all.ts';
import { formatSetup, parseScheduleView, readGitHub, runSetup, type Next, type SetupInput, type SetupResult } from '../src/setup.ts';
import { assertListFits, HEADS_EMPTY, HEADS_OK, listOf, listsOf, sandbox, T0, writeConfig, type Sandbox, WIDE } from './helpers.ts';
import { listRows } from '../src/question.ts';

const ME = 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

const OTHER = 'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const NO_POLICY: ManagedPolicy = { status: 'absent', file: '/home/person/.claude/remote-settings.json' };

/** What the /schedule skill shows, in its own format, for an account with two environments. */
const LISTED = ['Available environments:', '- demo (id: env_01DEMO, kind: anthropic_cloud)', '- Default (id: env_01DEFAULT, kind: anthropic_cloud)'].join('\n');
const NOT_CONNECTED = `${LISTED}\n⚠ Heads-up:\n- GitHub isn't connected to your Claude account, so example/demo can't be cloned in the cloud. Run /web-setup to connect with your GitHub CLI login, or connect on the web at https://claude.ai/connect-github`;

function deps(over: Partial<DoctorDeps> = {}): DoctorDeps {
  return {
    claudeVersion: () => '2.1.332 (Claude Code)',
    auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', account: ME, email: 'person@example.com' }),
    heads: () => HEADS_OK,
    ownerType: () => 'User',
    settings: () => ({ status: 'absent' }),
    hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
    managedPolicy: () => NO_POLICY,
    repoRole: () => 'admin',
    setupScript: () => ({ status: 'absent' }),
    ...over,
  };
}

function input(sb: Sandbox, over: Partial<SetupInput> = {}): SetupInput {
  return { repo: 'example/demo', view: parseScheduleView(LISTED), here: 'example/demo', noRemoteTool: false, shared: null, adopt: null, now: T0, env: sb.env, maxOpen: 10, ...over };
}

test('setup: reads the environments and the GitHub heads-up the /schedule skill shows', () => {
  const v = parseScheduleView(NOT_CONNECTED)!;
  assert.deepEqual(v.environments, [
    { name: 'demo', id: 'env_01DEMO', kind: 'anthropic_cloud' },
    { name: 'Default', id: 'env_01DEFAULT', kind: 'anthropic_cloud' },
  ]);
  assert.equal(v.notes.length, 1);
  assert.equal(readGitHub(v, 'example/demo', 'example/demo').state, 'not-connected');
  assert.equal(readGitHub(v, 'other/repo', 'example/demo').state, 'not-connected', 'a missing connection is about the account, whatever the folder');

  const ok = parseScheduleView(LISTED);
  assert.equal(readGitHub(ok, 'example/demo', 'example/demo').state, 'connected');
  assert.equal(readGitHub(ok, 'Example/Demo', 'example/demo').state, 'connected');
  assert.equal(readGitHub(ok, 'other/repo', 'example/demo').state, 'not-checked', 'silence says nothing about another repository');
  assert.equal(readGitHub(ok, null, 'example/demo').state, 'not-checked');
  assert.equal(readGitHub(null, 'example/demo', 'example/demo').state, 'not-checked');
  assert.equal(readGitHub(parseScheduleView(''), 'example/demo', 'example/demo').state, 'not-checked', 'no list means the skill did not run all the way');

  const app = parseScheduleView(`${LISTED}\n- Claude GitHub App not installed on example/demo — install at https://claude.ai/code/onboarding?magic=github-app-setup if your scheduled task needs this repo.`);
  assert.equal(readGitHub(app, 'example/demo', 'example/demo').state, 'no-access');
  const transient = parseScheduleView(`${LISTED}\n- Couldn't verify GitHub access for example/demo (the check failed in a way that may be temporary)`);
  assert.equal(readGitHub(transient, 'example/demo', 'example/demo').state, 'unverified');
});

test('setup: one list up front, then each step in order, and the profile only once all are settled', () => {
  const sb = sandbox();
  // GitHub is missing: the whole list shows, the first gap is the next action, nothing is written.
  let r = runSetup(sb.paths, input(sb, { view: parseScheduleView(NOT_CONNECTED) }), deps());
  assert.equal(r.steps.length, 7);
  assert.deepEqual(r.steps.map((s) => s.state), ['ok', 'missing', 'check', 'choose', 'note', 'choose', 'waiting']);
  assert.deepEqual(r.next, { kind: 'person', step: 2, action: r.steps[1]?.action });
  assert.match(r.steps[1]?.action ?? '', /\/web-setup/);
  assert.match(r.steps[0]?.detail ?? '', /person@example\.com/, 'says which account it checks');
  const text = formatSetup(r);
  for (const t of ['Account and plan', 'GitHub connection', 'Repository access', 'Cloud environment', 'Commit identity', 'Permission prompts', 'Profile']) assert.match(text, new RegExp(t));
  assert.match(text, /Claude <noreply@anthropic\.com>/);
  assert.match(text, /GIT_AUTHOR_NAME, GIT_AUTHOR_EMAIL, GIT_COMMITTER_NAME and GIT_COMMITTER_EMAIL/);
  assert.match(text, /next: person \(step 2\)$/);
  assert.equal(loadConfig(sb.paths).exists, false);

  // Connected: the environment is picked by name, the best fit for the repository first.
  r = runSetup(sb.paths, input(sb), deps());
  assert.equal(r.steps[1]?.state, 'ok');
  assert.equal(r.next.kind, 'ask-environment');
  if (r.next.kind === 'ask-environment') {
    assert.deepEqual(r.next.options, [
      { name: 'demo', recommended: true, why: "Its name is the repository's name." },
      { name: 'Default', recommended: false, why: "Claude's default cloud environment." },
    ]);
  }
  const env = assertListFits(formatSetup(r));
  assert.equal(env.header, 'Environment');
  assert.equal(env.question, 'Which cloud environment should launches of example/demo use?');
  assert.deepEqual(
    env.options.map((o) => [o.label, o.recommended, o.runs, o.description]),
    [
      ['demo', true, 'step 3 with --environment "demo"', "Its name is the repository's name. Profile demo launches in it; setup then checks what it has."],
      ['Default', false, 'step 3 with --environment "Default"', "Claude's default cloud environment. Profile demo launches in it; setup then checks what it has."],
      ['A new environment', false, 'step 3 with --environment new', 'Create one for example/demo on claude.ai/code: setup says what to paste, then lists your environments again.'],
    ],
  );
  assert.doesNotMatch(formatSetup(r).slice(formatSetup(r).indexOf('Ask one AskUserQuestion')), /env_/, 'the person never sees an id');

  // Then the permission mode, asked once: leave the rules as they are, or unblock all.
  r = runSetup(sb.paths, input(sb, { environment: 'Demo' }), deps());
  assert.equal(r.next.kind, 'ask-permissions');
  if (r.next.kind === 'ask-permissions') {
    assert.deepEqual(r.next.options.map((o) => o.id), ['unblock-all', 'as-is']);
    assert.deepEqual(r.next.offer, ['unblock-all', 'as-is'], 'unblock all, the recommended mode, comes first');
  }
  assert.deepEqual(
    assertListFits(formatSetup(r)).options.map((o) => [o.label, o.recommended]),
    [['Unblock all', true], ['Keep prompts', false], ['See the details first', false]],
  );
  assert.equal(loadConfig(sb.paths).exists, false);

  // Settled: the profile is written, with the name, the choice and the account, and the summary is short.
  r = runSetup(sb.paths, input(sb, { environment: 'demo', permissions: 'as-is' }), deps());
  assert.equal(r.next.kind, 'ready');
  if (r.next.kind === 'ready') {
    assert.ok(r.next.summary.length <= 6, r.next.summary.join('\n'));
    assert.match(r.next.summary[0] ?? '', /^Ready: profile demo \(default\) launches on example\/demo@main in "demo"\.$/);
    assert.match(r.next.summary.join('\n'), /GitHub: Claude reaches example\/demo\./);
    assert.match(r.next.summary.at(-1) ?? '', /^Next: \/kharos:run/);
  }
  const p = loadConfig(sb.paths).config.profiles.demo;
  assert.equal(p?.environment, 'env_01DEMO');
  assert.equal(p?.environment_name, 'demo');
  assert.equal(p?.permissions, 'as-is');
  assert.equal(p?.account, ME);

  // Run again: nothing is asked a second time.
  r = runSetup(sb.paths, input(sb), deps());
  assert.equal(r.next.kind, 'ready');
});

test('setup: a single environment is picked without a question, and an empty repository asks for a first commit', () => {
  const sb = sandbox();
  const one = parseScheduleView('Available environments:\n- Default (id: env_01DEFAULT, kind: anthropic_cloud)');
  const r = runSetup(sb.paths, input(sb, { view: one, permissions: 'as-is' }), deps());
  assert.equal(r.next.kind, 'ready');
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.environment_name, 'Default');
  if (r.next.kind === 'ready') assert.match(r.next.summary.at(-1) ?? '', /^Next: \/kharos:run/);

  const empty = sandbox();
  const e = runSetup(empty.paths, input(empty, { view: one, permissions: 'as-is' }), deps({ heads: () => HEADS_EMPTY }));
  assert.equal(e.next.kind, 'ask-initial-commit');
  assert.equal(loadConfig(empty.paths).exists, false);
});

test('setup: reads the newer environment lines, `- id: env_..., kind: ..., name: "..."`, as the older ones', () => {
  const one = parseScheduleView('Available environments:\n- id: env_01DEFAULT, kind: anthropic_cloud, name: "Default"');
  assert.deepEqual(one, { listed: true, environments: [{ name: 'Default', id: 'env_01DEFAULT', kind: 'anthropic_cloud' }], notes: [] });

  const several = parseScheduleView(['Available environments:', '- id: env_01DEMO, kind: anthropic_cloud, name: "demo"', '- id: env_01DEFAULT, kind: anthropic_cloud, name: "Default"'].join('\n'));
  assert.deepEqual(
    several?.environments.map((e) => [e.name, e.id]),
    [['demo', 'env_01DEMO'], ['Default', 'env_01DEFAULT']],
  );

  const odd = parseScheduleView('- id: env_01ODD, kind: anthropic_cloud, name: "My team, \\"prod\\" env"');
  assert.equal(odd?.environments[0]?.name, 'My team, "prod" env');
  assert.equal(parseScheduleView('- id: env_01SP, kind: anthropic_cloud, name: "two  words"')?.environments[0]?.name, 'two words');

  const spaced = parseScheduleView('  -   id:env_01A ,  kind :  byoc ,name:  "Spaced"  ');
  assert.deepEqual(spaced?.environments, [{ name: 'Spaced', id: 'env_01A', kind: 'byoc' }]);
  const reordered = parseScheduleView('- name: "Reordered", id: env_01B, kind: anthropic_cloud');
  assert.deepEqual(reordered?.environments, [{ name: 'Reordered', id: 'env_01B', kind: 'anthropic_cloud' }]);
  assert.equal(parseScheduleView('- id: env_01C, kind: anthropic_cloud, name: Plain, unquoted')?.environments[0]?.name, 'Plain, unquoted');

  const mixed = parseScheduleView(['Available environments:', '- Old (id: env_01OLD, kind: anthropic_cloud)', '- id: env_01NEW, kind: anthropic_cloud, name: "New"', '- id: env_01OLD, kind: anthropic_cloud, name: "Old again"'].join('\n'));
  assert.deepEqual(
    mixed?.environments.map((e) => [e.name, e.id]),
    [['Old', 'env_01OLD'], ['New', 'env_01NEW']],
    'old and new lines mix, and an id is kept once',
  );

  assert.deepEqual(parseScheduleView('Available environments:\n'), { listed: true, environments: [], notes: [] }, 'listed but empty');

  // A line that is not clearly the same shape is not an environment.
  for (const bad of [
    '- id: env_01X, kind: anthropic_cloud',
    '- id: env_01X, name: "No kind"',
    '- id: abc, kind: anthropic_cloud, name: "Bad id"',
    '- id: env_01X, kind: anthropic_cloud, name: "Cut',
    '- id: env_01X, id: env_01Y, kind: anthropic_cloud, name: "Twice"',
    '- id: env_01X, kind: anthropic_cloud, name: "N", extra: 1',
    '- id: env_01X, kind: anthropic_cloud, name: "N" trailing',
    'id: env_01X, kind: anthropic_cloud, name: "No dash"',
  ]) {
    assert.equal(parseScheduleView(bad), null, bad);
  }
});

test('setup: an empty --from-schedule paste reads as not listed, so an existing environment or an env_ id is kept', () => {
  assert.equal(parseScheduleView(''), null);
  assert.deepEqual(parseScheduleView('Available environments:'), { listed: true, environments: [], notes: [] }, 'a list with no entry is an account with no environment');

  const onlyNote = parseScheduleView("- GitHub isn't connected to your Claude account, so example/demo can't be cloned in the cloud. Run /web-setup to connect with your GitHub CLI login");
  assert.equal(readGitHub(onlyNote, 'example/demo', 'example/demo').state, 'not-connected', 'a paste with only the GitHub heads-up still names the missing connection');

  const noteOnly = sandbox();
  const kept = runSetup(noteOnly.paths, input(noteOnly, { view: onlyNote, environment: 'env_01PASTED', permissions: 'as-is' }), deps());
  assert.equal(kept.steps[3]?.state, 'ok', 'a paste with GitHub lines only does not say the account has no environment');

  const sb = sandbox();
  const byId = runSetup(sb.paths, input(sb, { view: parseScheduleView(''), environment: 'env_01PASTED', permissions: 'as-is' }), deps());
  assert.equal(byId.steps[3]?.state, 'ok');
  assert.equal(byId.next.kind, 'ready');
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.environment, 'env_01PASTED');

  const again = runSetup(sb.paths, input(sb, { view: parseScheduleView(''), permissions: 'as-is' }), deps());
  assert.equal(again.steps[3]?.state, 'check');
  assert.doesNotMatch(again.steps[3]?.detail ?? '', /listed no environment/);
});

test('setup: a repository other than this folder keeps GitHub unconfirmed, and the summary says the first launch checks it', () => {
  const sb = sandbox();
  const r = runSetup(sb.paths, input(sb, { here: 'other/repo', environment: 'demo', permissions: 'as-is' }), deps());
  assert.equal(r.steps[1]?.state, 'check');
  assert.equal(r.next.kind, 'ready');
  if (r.next.kind === 'ready') assert.match(r.next.summary.join('\n'), /GitHub: not confirmed for example\/demo yet; the first launch checks it/);
});

test('setup: the parts of unblock all the organization rules out are named, and a mode earlier versions offered is refused', () => {
  const sb = sandbox();
  const strict: ManagedPolicy = { status: 'found', file: 'f', ask: ['Bash(psql *)'], deny: [], bypassDisabled: true, managedHooksOnly: false };
  const r = runSetup(sb.paths, input(sb, { environment: 'demo' }), deps({ managedPolicy: () => strict }));
  assert.equal(r.next.kind, 'ask-permissions');
  if (r.next.kind === 'ask-permissions') {
    assert.equal(r.next.options.find((o) => o.id === 'unblock-all')?.unavailable, null, 'auto mode for the account is still possible');
    assert.deepEqual(r.next.offer, ['unblock-all', 'as-is']);
    assert.match(r.next.unblockAll.details, /2\. automatic unblock: .*not available here: .*disableBypassPermissionsMode/);
  }
  assert.match(
    listOf(formatSetup(r)).options[0]?.description ?? '',
    /^Here it does only part of it: every Claude Code session of this account on this computer starts in auto mode, not only kharos launches, so launches need no approval prompt\. Cloud sessions still stop at prompts, because your organization does not let its ask rules be skipped\./,
  );
  for (const gone of ['standard', 'hook', 'standard+hook', 'auto-preflight', 'unblock']) {
    assert.throws(() => runSetup(sb.paths, input(sb, { environment: 'demo', permissions: gone }), deps({ managedPolicy: () => strict })), /--permissions must be one of as-is, unblock-all/, gone);
  }

  const hooksOnly: ManagedPolicy = { status: 'found', file: 'f', ask: [], deny: [], bypassDisabled: false, managedHooksOnly: true };
  const h = runSetup(sb.paths, input(sb, { environment: 'demo' }), deps({ managedPolicy: () => hooksOnly }));
  if (h.next.kind === 'ask-permissions') {
    assert.match(h.next.unblockAll.details, /allowManagedHooksOnly/);
    assert.deepEqual(h.next.offer, ['unblock-all', 'as-is']);
    assert.match(listOf(formatSetup(h)).options[0]?.description ?? '', /Cloud sessions still stop at prompts, because your organization lets only its own hooks run, so kharos's hook never answers them\./);
  } else assert.fail(`expected the permission question, got ${h.next.kind}`);
});

test('setup: a profile that stored a mode of an earlier version loads, read as as-is, and is not asked again', () => {
  const sb = sandbox();
  for (const old of ['standard', 'hook', 'standard+hook', 'auto-preflight', 'unblock']) {
    writeConfig(sb, { profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', permissions: old } } });
    assert.equal(loadConfig(sb.paths).config.profiles.demo?.permissions, 'as-is', old);
  }
  assert.equal(runSetup(sb.paths, input(sb, { environment: 'demo' }), deps()).next.kind, 'ready');
});

test('setup: a profile of another account keeps its name, and this account gets one of its own', () => {
  const sb = sandbox();
  writeConfig(sb, { profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01THEIRS', account: OTHER } } });
  const r = runSetup(sb.paths, input(sb, { environment: 'demo', permissions: 'as-is' }), deps());
  assert.equal(r.profile, 'demo-aaaaaa');
  const profiles = loadConfig(sb.paths).config.profiles;
  assert.equal(profiles.demo?.environment, 'env_01THEIRS', "the other account's profile is untouched");
  assert.equal(profiles['demo-aaaaaa']?.environment, 'env_01DEMO');
  assert.throws(() => runSetup(sb.paths, input(sb, { profile: 'demo' }), deps()), /another Claude account/);

  // With no name, a launch takes this account's only profile over a default another account set.
  const picked = pickProfile(loadConfig(sb.paths).config, undefined, ME);
  assert.equal(picked.name, 'demo-aaaaaa');
  assert.throws(() => pickProfile(parseConfig({ version: 1, default_profile: 'demo', profiles: { demo: { repo: 'a/b', environment: 'env_1', account: OTHER } } }), undefined, ME), /another Claude account/);
});

test('paths: the default Claude folder keeps the files kharos always used; any other account gets its own', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-home-'));
  const base = { HOME: home };
  assert.equal(accountKey(base), null);
  assert.equal(accountKey({ ...base, CLAUDE_CONFIG_DIR: path.join(home, '.claude') }), null);
  const key = accountKey({ ...base, CLAUDE_CONFIG_DIR: '~/.claude-work' });
  assert.match(key ?? '', /^claude-work-[0-9a-f]{8}$/);
  assert.equal(resolvePaths(base).config, path.join(home, '.config', 'kharos', 'config.json'));
  assert.equal(resolvePaths({ ...base, CLAUDE_CONFIG_DIR: '~/.claude-work' }).config, path.join(home, '.config', 'kharos', 'accounts', key as string, 'config.json'));
  assert.equal(sharedPaths(base), null);
  assert.equal(sharedPaths({ ...base, CLAUDE_CONFIG_DIR: '~/.claude-work' })?.config, path.join(home, '.config', 'kharos', 'config.json'));
  assert.equal(sharedPaths({ ...base, KHAROS_HOME: path.join(home, 'k'), CLAUDE_CONFIG_DIR: '~/.claude-work' }), null);
});

test('accounts: this account takes its profiles and sessions out of the shared files once, and is asked only about the unknown ones', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-home-'));
  const env = { HOME: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude-work') };
  const mine = resolvePaths(env);
  const shared = sharedPaths(env);
  assert.ok(shared);
  fs.mkdirSync(path.dirname(shared.config), { recursive: true });
  fs.writeFileSync(
    shared.config,
    JSON.stringify({
      version: 1,
      default_profile: 'work',
      profiles: {
        work: { repo: 'example/work', environment: 'env_01WORK' }, // launched by this account
        stamped: { repo: 'example/stamped', environment: 'env_01S', account: ME },
        theirs: { repo: 'example/theirs', environment: 'env_01T', account: OTHER },
        unused: { repo: 'example/unused', environment: 'env_01U' },
      },
      outputs: [],
      account_mode: 'auto',
    }),
  );
  updateRegistry(shared, (reg) => {
    reg.next_seq = 3;
    reg.sessions['k-0001'] = { id: 'k-0001', profile: 'work', account: ME } as never;
    reg.sessions['k-0002'] = { id: 'k-0002', profile: 'theirs', account: OTHER } as never;
  });
  fs.mkdirSync(shared.logs, { recursive: true });
  fs.writeFileSync(path.join(shared.logs, 'k-0001.jsonl'), '{}\n');

  assert.deepEqual(planMigration(shared, ME), { mine: ['work', 'stamped'], unknown: ['unused'], sessions: ['k-0001'] });
  assert.deepEqual(migrate(mine, shared, ME, null, T0), { state: 'ask', unknown: ['unused'] });
  assert.equal(fs.existsSync(mine.config), false, 'nothing moves before the answer');

  const done = migrate(mine, shared, ME, [], T0);
  assert.equal(done.state, 'done');
  const own = loadConfig(mine).config;
  assert.deepEqual(Object.keys(own.profiles).sort(), ['stamped', 'work']);
  assert.equal(own.profiles.work?.account, ME);
  assert.equal(own.default_profile, 'work');
  assert.equal(own.account_mode, undefined, "the default account's answer about its own settings is not this account's");
  const left = loadConfig(shared).config;
  assert.deepEqual(Object.keys(left.profiles).sort(), ['theirs', 'unused']);
  assert.equal(left.default_profile, null);
  assert.ok(fs.existsSync(path.join(mine.logs, 'k-0001.jsonl')));
  assert.equal(fs.existsSync(path.join(shared.logs, 'k-0001.jsonl')), false);
  const reg = JSON.parse(fs.readFileSync(mine.registry, 'utf8'));
  assert.deepEqual(Object.keys(reg.sessions), ['k-0001']);
  assert.equal(reg.next_seq, 3, 'new ids do not collide with the shared ones');
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(shared.registry, 'utf8')).sessions), ['k-0002']);
  // Once only.
  assert.equal(migrate(mine, shared, ME, null, T0).state, 'done');
  assert.equal(planMigration(shared, ME)?.unknown[0], 'unused');
});

test('setup: asks once which shared profiles are this account\'s, before anything else is written', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-home-'));
  const sb = sandbox();
  const env = { ...sb.env, KHAROS_HOME: '', HOME: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude-work') } as NodeJS.ProcessEnv;
  delete env.KHAROS_HOME;
  const paths = resolvePaths(env);
  const shared = sharedPaths(env);
  fs.mkdirSync(path.dirname(shared!.config), { recursive: true });
  fs.writeFileSync(shared!.config, JSON.stringify({ version: 1, profiles: { old: { repo: 'example/old', environment: 'env_01OLD' } } }));
  const r = runSetup(paths, { ...input(sb), env, shared, permissions: 'as-is', environment: 'demo' }, deps());
  assert.deepEqual(r.next, { kind: 'ask-adopt', profiles: ['old'] });
  // One profile: one question, and no answer recommended, since only the person knows.
  const q = assertListFits(formatSetup(r));
  assert.equal(q.header, 'Profiles');
  assert.equal(q.question, 'Did you make the profile old on this Claude account? The files every account of this machine shared hold it, and kharos cannot tell whose it is.');
  assert.deepEqual(
    q.options.map((o) => [o.label, o.recommended, o.runs]),
    [
      ['Yes, it is mine', false, 'step 3 with --adopt old'],
      ['No', false, 'step 3 with --adopt none'],
    ],
  );
  assert.equal(listsOf(formatSetup(r)).length, 1);
  assert.equal(r.steps[0]?.state, 'choose');
  assert.equal(fs.existsSync(paths.config), false);
  const doc = formatChecks(runDoctor(paths, { now: T0, env, shared }, deps()), { look: WIDE });
  assert.match(doc, /warn {2}account files: .*1 profile\(s\) whose account kharos cannot tell \(old\)/);

  const again = runSetup(paths, { ...input(sb), env, shared, permissions: 'as-is', environment: 'demo', adopt: ['old'] }, deps());
  assert.equal(again.next.kind, 'ready');
  assert.deepEqual(Object.keys(loadConfig(paths).config.profiles).sort(), ['demo', 'old']);
});

test('setup: several shared profiles of unknown account are one question, all, none or one by one, each then a question of its own', () => {
  const text = formatSetup({ repo: 'example/demo', profile: 'demo', steps: [], next: { kind: 'ask-adopt', profiles: ['old', 'older', 'oldest'] }, maxOpen: null });
  assertListFits(text);
  const [all, ...each] = listsOf(text);
  assert.equal(all?.question, 'Did you make these 3 profiles on this Claude account: old, older, oldest? The files every account of this machine shared hold them, and kharos cannot tell whose they are.');
  assert.deepEqual(
    all?.options.map((o) => [o.label, o.recommended, o.runs]),
    [
      ['All of them', false, 'step 3 with --adopt old,older,oldest'],
      ['None of them', false, 'step 3 with --adopt none'],
      ['Choose one by one', false, 'the questions below, one per profile'],
    ],
  );
  assert.match(text, /^Only on "Choose one by one": ask the 3 questions below in turn, one call each and never two in one call; then run step 3 again with --adopt and the profiles they said yes to, comma-separated, or --adopt none\.$/m);
  assert.deepEqual(each.map((q) => [q.question.split('?')[0], q.options.map((o) => o.runs)]), [
    ['Did you make the profile old on this Claude account', ['nothing yet: old goes in --adopt below', 'nothing: it is left out']],
    ['Did you make the profile older on this Claude account', ['nothing yet: older goes in --adopt below', 'nothing: it is left out']],
    ['Did you make the profile oldest on this Claude account', ['nothing yet: oldest goes in --adopt below', 'nothing: it is left out']],
  ]);
});

test('doctor: on a new account, only what the person can act on is a warning', () => {
  const sb = sandbox();
  writeConfig(sb);
  saveEnvironments(sb.paths, [], T0); // no routine uses an environment yet
  const settings = () => ({ status: 'found' as const, text: JSON.stringify({ permissions: { allow: ['Bash(*)', 'Bash(npm test)'] } }) });
  const checks = runDoctor(sb.paths, { now: T0, env: sb.env }, deps({ settings, repoRole: () => 'write' }));
  const text = formatChecks(checks, { look: WIDE });
  assert.doesNotMatch(text, /warn/, text);
  assert.doesNotMatch(text, /not used by any of your routines/);
  assert.match(text, /Claude's GitHub access is not confirmed yet for demo/);
  const verbose = formatChecks(checks, { verbose: true, look: WIDE });
  assert.match(verbose, /info  demo: permissions: .*broad allow rule.*which its maintainers decide/);
  assert.match(verbose, /info  demo: environment: .*expected on a new account/);
  assert.match(verbose, /info  commits: .*Claude <noreply@anthropic\.com>/);
  assert.match(verbose, /info  limits: /);

  // The person who can change the repository is told, as an action.
  assert.match(formatChecks(runDoctor(sb.paths, { now: T0, env: sb.env }, deps({ settings })), { look: WIDE }), /warn {2}demo: permissions: .*broad allow rule/);
  // So is a profile on an account that has routines, none of them on that environment.
  saveEnvironments(sb.paths, [{ id: 'env_other', routines: 1, last_used: null }], T0);
  assert.match(formatChecks(runDoctor(sb.paths, { now: T0, env: sb.env }, deps()), { look: WIDE }), /warn {2}demo: environment: .*\n {8}Run \/kharos:setup to pick the environment by name/);
});

test('doctor: a profile of another account is not checked as this one\'s, and fails when named', () => {
  const sb = sandbox();
  writeConfig(sb, { profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01T', account: OTHER } } });
  const all = runDoctor(sb.paths, { now: T0, env: sb.env }, deps());
  assert.equal(all.find((c) => c.name === 'profile demo')?.level, 'info');
  assert.equal(all.find((c) => c.name === 'demo: repo'), undefined);
  const named = runDoctor(sb.paths, { profile: 'demo', now: T0, env: sb.env }, deps());
  assert.equal(named.find((c) => c.name === 'profile demo')?.level, 'fail');
});

test('result: the command that brings a branch here names the repository, never origin', () => {
  const sb = sandbox();
  updateRegistry(sb.paths, (reg) => {
    reg.sessions['k-0001'] = { id: 'k-0001', repo: 'https://github.com/example/demo', state: 'finished', step: 'open', result: { status: 'ok', pr: null, branch: 'feat/x', summary: null, question: null }, session_id: null, url: null } as never;
  });
  const text = showResult(sb.paths, 'k-0001', sb.env);
  assert.match(text, /git fetch https:\/\/github\.com\/example\/demo\.git 'feat\/x:feat\/x'/);
  assert.doesNotMatch(text, /\borigin\b/);
});

test('setup: a repository with a setup script asks once whether the environment runs it, and records the answer', () => {
  const sb = sandbox();
  const script = () => ({ status: 'found' as const, text: '#!/bin/sh\necho setup\n' });
  let r = runSetup(sb.paths, input(sb, { environment: 'demo', permissions: 'as-is' }), deps({ setupScript: script }));
  assert.equal(r.next.kind, 'ask-environment-ready');
  if (r.next.kind === 'ask-environment-ready') assert.deepEqual(r.next, { kind: 'ask-environment-ready', environment: 'demo', script: 'tools/cloud/bootstrap.sh', changed: false, manual: [], session: null });
  assert.equal(loadConfig(sb.paths).exists, false);

  r = runSetup(sb.paths, input(sb, { environment: 'demo', permissions: 'as-is', confirmed: true }), deps({ setupScript: script }));
  assert.equal(r.next.kind, 'ready');
  // Once recorded, it is not asked again; a changed script asks again.
  assert.equal(runSetup(sb.paths, input(sb), deps({ setupScript: script })).next.kind, 'ready');
  const changed = runSetup(sb.paths, input(sb), deps({ setupScript: () => ({ status: 'found', text: 'echo other\n' }) }));
  assert.equal(changed.next.kind, 'ask-environment-ready');
  if (changed.next.kind === 'ask-environment-ready') assert.equal(changed.next.changed, true);

  // "A new environment" hands over to the assisted path of kharos env-guide.
  const fresh = sandbox();
  const n = runSetup(fresh.paths, input(fresh, { environment: 'new', permissions: 'as-is' }), deps());
  assert.equal(n.next.kind, 'env-assist');
  if (n.next.kind === 'env-assist') assert.match(n.next.action, /kharos env-guide --repo example\/demo --copy --open/);
});

test('setup: the permission question says a launch asks for approval only when the account does not start its sessions in auto mode', () => {
  const sb = sandbox();
  const conf = path.join(sb.dir, 'claude-config');
  fs.mkdirSync(conf);
  const settingsFile = path.join(conf, 'settings.json');
  const ask = () => runSetup(sb.paths, input(sb, { env: { ...sb.env, CLAUDE_CONFIG_DIR: conf }, environment: 'demo' }), deps());

  fs.writeFileSync(settingsFile, JSON.stringify({ permissions: { defaultMode: 'acceptEdits' } }) + '\n');
  const manual = ask();
  if (manual.next.kind !== 'ask-permissions') return assert.fail(`expected the permission question, got ${manual.next.kind}`);
  assert.match(formatSetup(manual), /^Launch approval: each launch asks for your approval before its routine is created and run/m);

  fs.writeFileSync(settingsFile, JSON.stringify({ permissions: { defaultMode: 'auto' } }) + '\n');
  const auto = ask();
  if (auto.next.kind !== 'ask-permissions') return assert.fail(`expected the permission question, got ${auto.next.kind}`);
  const text = formatSetup(auto);
  assert.match(text, /^Launch approval: this account starts its sessions in auto mode, so launches need no approval prompt, unless the folder you launch from sets another permissions\.defaultMode/m);
  assert.doesNotMatch(text, /each launch asks for your approval/, 'the question does not contradict the end of setup');

  const done = runSetup(sb.paths, input(sb, { env: { ...sb.env, CLAUDE_CONFIG_DIR: conf }, environment: 'demo', permissions: 'as-is' }), deps());
  if (done.next.kind !== 'ready') return assert.fail(`expected ready, got ${done.next.kind}`);
  assert.match(done.next.summary.join('\n'), /this account starts its sessions in auto mode, so launches need no approval prompt/);
});

test('setup: unblock all is one option with one confirmation; it frees all three parts, and its own undo takes them back', () => {
  const sb = sandbox();
  const conf = path.join(sb.dir, 'claude-config');
  fs.mkdirSync(conf);
  const settingsFile = path.join(conf, 'settings.json');
  fs.writeFileSync(settingsFile, JSON.stringify({ model: 'opus', permissions: { defaultMode: 'acceptEdits', allow: ['Read'] } }, null, 2) + '\n');
  const env = { ...sb.env, CLAUDE_CONFIG_DIR: conf };
  const policy: ManagedPolicy = { status: 'found', file: path.join(conf, 'remote-settings.json'), ask: ['Bash(psql:*)'], deny: ['Bash(rm:*)'], bypassDisabled: false, managedHooksOnly: false };
  const unanswered = (s: Sandbox): SetupInput => input(s);
  const ask = (over: Partial<SetupInput> = {}) => runSetup(sb.paths, { ...unanswered(sb), env, environment: 'demo', ...over }, deps({ managedPolicy: () => policy }));

  // No separate question about the account's mode: it is part of unblock all, offered with what it frees.
  const r = ask();
  if (r.next.kind !== 'ask-permissions' || !r.next.unblockAll) return assert.fail('the permission question carries what unblock all frees');
  assert.ok(r.next.offer.includes('unblock-all'));
  assert.doesNotMatch(formatSetup(r), /Ask too: start this account's sessions in auto mode/);
  const shown = r.next.unblockAll.details;
  for (const part of [/1\. the unblock preset, confirmed for the organization's managed settings/, /2\. automatic unblock/, /3\. this account's sessions start in auto mode/, /Bash\(psql:\*\)/, /every session of this Claude account starts in auto mode/, /\+\s+"defaultMode": "auto"/]) {
    assert.match(shown, part);
  }
  assert.match(formatSetup(r), new RegExp(`--unblock-expect ${r.next.unblockAll.token}`));

  // Picked without the token: asked again, with nothing written; a stale token writes nothing either.
  const picked = ask({ permissions: 'unblock-all' });
  assert.equal(picked.next.kind, 'ask-permissions');
  if (picked.next.kind === 'ask-permissions') assert.deepEqual(picked.next.offer, [], 'the mode is chosen; only its confirmation is open');
  assert.throws(() => ask({ permissions: 'unblock-all', unblockExpect: '000000000000' }), /nothing was changed/);
  assert.deepEqual(loadConfig(sb.paths).config.profiles, {}, 'a refused confirmation writes no profile either');
  assert.equal(JSON.parse(fs.readFileSync(settingsFile, 'utf8')).permissions.defaultMode, 'acceptEdits');

  const done = ask({ permissions: 'unblock-all', unblockExpect: r.next.unblockAll.token as string });
  assert.equal(done.next.kind, 'ready');
  if (done.next.kind === 'ready') {
    assert.match(done.next.summary.join('\n'), /Permissions: unblock all: .*\(now on: all three parts/);
    assert.match(done.next.summary.join('\n'), /launches need no approval prompt/);
    assert.doesNotMatch(done.next.summary.join('\n'), /Next: \/kharos:permissions/, 'what setup just turned on is not the next step');
  }
  const cfg = loadConfig(sb.paths).config;
  assert.deepEqual([cfg.permission_hook, cfg.preflight_auto, cfg.permission_unblock], [true, true, true]);
  assert.equal(cfg.profiles.demo?.permissions, 'unblock-all');
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsFile, 'utf8')), { model: 'opus', permissions: { defaultMode: 'auto', allow: ['Read'] } }, 'only defaultMode changes');
  assert.equal(ask().next.kind, 'ready', 'asked once');
  assert.match(formatChecks(runDoctor(sb.paths, { now: T0, env }, deps({ managedPolicy: () => policy })), { look: WIDE }), /warn  unblock all: on: all three parts/);

  // Its own undo takes every part back, to what the account and the configuration had.
  const off = preview(sb.paths, env, 'off', policy);
  applyUnblockAll(sb.paths, env, 'off', off.token ?? undefined, T0, policy);
  assert.equal(JSON.parse(fs.readFileSync(settingsFile, 'utf8')).permissions.defaultMode, 'acceptEdits');
  const back = loadConfig(sb.paths).config;
  assert.deepEqual([back.permission_hook, back.preflight_auto, back.permission_unblock], [false, false, false]);
  assert.match(formatChecks(runDoctor(sb.paths, { now: T0, env }, deps({ managedPolicy: () => policy })), { look: WIDE }), /ok {4}unblock all: off: none of the three parts is on; `\/kharos:permissions` frees/);

  // auto-unblock, the older name, is unblock-all: the same confirmation and token, and a stored profile reads as it.
  const alias = sandbox();
  const aliasAsk = (over: Partial<SetupInput> = {}) => runSetup(alias.paths, { ...unanswered(alias), env, environment: 'demo', ...over }, deps({ managedPolicy: () => policy }));
  const asked = aliasAsk({ permissions: 'auto-unblock' });
  if (asked.next.kind !== 'ask-permissions' || !asked.next.unblockAll) return assert.fail('auto-unblock asks for the confirmation of unblock all');
  assert.deepEqual(asked.next.offer, []);
  assert.ok(!asked.next.options.some((o) => o.id === ('auto-unblock' as string)), 'the older name is not offered');
  assert.equal(aliasAsk({ permissions: 'auto-unblock', unblockExpect: asked.next.unblockAll.token as string }).next.kind, 'ready');
  assert.equal(loadConfig(alias.paths).config.profiles.demo?.permissions, 'unblock-all');
  assert.equal(JSON.parse(fs.readFileSync(settingsFile, 'utf8')).permissions.defaultMode, 'auto');
  writeConfig(alias, { profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01TESTENVIRONMENT', permissions: 'auto-unblock' } } });
  assert.equal(loadConfig(alias.paths).config.profiles.demo?.permissions, 'unblock-all', 'a stored auto-unblock reads as unblock-all');
  fs.writeFileSync(settingsFile, JSON.stringify({ model: 'opus', permissions: { defaultMode: 'acceptEdits', allow: ['Read'] } }, null, 2) + '\n');

  // An organization that turns auto mode off leaves that part out, and says why.
  const noAuto: ManagedPolicy = { ...policy, autoModeDisabled: true };
  const fresh = sandbox();
  const r2 = runSetup(fresh.paths, { ...unanswered(fresh), env: { ...fresh.env, CLAUDE_CONFIG_DIR: conf }, environment: 'demo' }, deps({ managedPolicy: () => noAuto }));
  if (r2.next.kind !== 'ask-permissions') return assert.fail(`expected the permission question, got ${r2.next.kind}`);
  assert.match(r2.next.unblockAll.details, /3\. this account's sessions start in auto mode .*not available here: .*disableAutoMode/);
  const noAutoFirst = listOf(formatSetup(r2)).options[0]?.description ?? '';
  assert.match(noAutoFirst, /^Cloud sessions never stop at a permission prompt: .* Your organization turns auto mode off, so sessions on this computer start as they do now\./);
  assert.doesNotMatch(noAutoFirst, /starts in auto mode/, 'it never says what it does not do');
});

test('setup: asks once per account how many sessions may be open at once, alone in its call, once nothing else is left to ask', () => {
  const sb = sandbox();
  const unasked = (over: Partial<SetupInput>): SetupInput => {
    const i = input(sb, over);
    delete i.maxOpen;
    return i;
  };
  // Never in the call of another question (a second question brings tabs and a Submit step): each question is alone.
  let r = runSetup(sb.paths, unasked({}), deps());
  assert.equal(r.next.kind, 'ask-environment');
  assert.deepEqual(r.maxOpen, { options: [10, 5, 20], open: 0 });
  assert.equal(listsOf(formatSetup(r)).length, 1);
  assert.doesNotMatch(formatSetup(r), /open at once|Ask too/);
  r = runSetup(sb.paths, unasked({ environment: 'demo' }), deps());
  assert.equal(r.next.kind, 'ask-permissions');
  assert.doesNotMatch(formatSetup(r), /open at once on this account\?|Ask too/);

  // Everything else settled: it is the last question, and nothing is written before the answer.
  r = runSetup(sb.paths, unasked({ environment: 'demo', permissions: 'as-is' }), deps());
  assert.equal(r.next.kind, 'ask-max-open');
  assert.equal(r.steps[6]?.state, 'choose');
  const q = assertListFits(formatSetup(r));
  assert.equal(q.header, 'Sessions');
  assert.equal(q.question, 'How many cloud sessions may be open at once on this account? Open now: 0. Each open session spends plan usage like any other (ten at once spend ten times). Another number: type it in Other.');
  assert.deepEqual(
    q.options.map((o) => [o.label, o.recommended, o.runs]),
    [
      ['10', true, 'step 3 with --max-open 10'],
      ['5', false, 'step 3 with --max-open 5'],
      ['20', false, 'step 3 with --max-open 20'],
    ],
  );
  assert.equal(q.options[0]?.description, "Up to 10 cloud sessions open at once on this account; a launch past 10 is refused, or with --queue in auto mode waits in kharos's queue until one closes.");
  assert.match(formatSetup(r), /next: ask-max-open$/);
  assert.equal(loadConfig(sb.paths).exists, false);

  r = runSetup(sb.paths, input(sb, { environment: 'demo', permissions: 'as-is', maxOpen: 20 }), deps());
  assert.equal(r.next.kind, 'ready');
  assert.equal(loadConfig(sb.paths).config.watch.max_open, 20);
  assert.equal(JSON.parse(fs.readFileSync(sb.paths.config, 'utf8')).watch.max_open, 20);

  // Answered once: not asked again.
  r = runSetup(sb.paths, unasked({}), deps());
  assert.equal(r.next.kind, 'ready');
  assert.equal(r.maxOpen, null);
});

test('accounts: open sessions that a follower reads from the shared files right now are not moved, and setup says why', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-home-'));
  const sb = sandbox();
  const env = { ...sb.env, HOME: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude-work') } as NodeJS.ProcessEnv;
  delete env.KHAROS_HOME;
  const mine = resolvePaths(env);
  const shared = sharedPaths(env)!;
  fs.mkdirSync(path.dirname(shared.config), { recursive: true });
  fs.writeFileSync(shared.config, JSON.stringify({ version: 1, default_profile: 'work', profiles: { work: { repo: 'example/work', environment: 'env_01WORK', account: ME } } }));
  updateRegistry(shared, (reg) => {
    reg.sessions['k-0004'] = { id: 'k-0004', profile: 'work', account: ME, step: 'open', state: 'running' } as never;
  });
  // A follower of an earlier kharos, alive, reading k-0004 from the shared files.
  fs.mkdirSync(shared.followers, { recursive: true });
  const now = Date.now();
  fs.writeFileSync(path.join(shared.followers, 'k-0004.json'), JSON.stringify({ pid: process.pid, beat: new Date(now).toISOString(), since: new Date(now).toISOString(), kind: 'process' }));

  assert.match(unmigratedNote(mine, shared, ME) ?? '', /has no kharos files of its own yet .*hold 1 profile\(s\) of this account \(work\), 1 session\(s\) it launched\. Run \/kharos:setup once on this account/);
  assert.deepEqual(migrate(mine, shared, ME, null, now), { state: 'busy', sessions: ['k-0004'] });
  assert.equal(fs.existsSync(mine.config), false, 'nothing moves while it is read');
  const r = runSetup(mine, { ...input(sb), env, shared, permissions: 'as-is', environment: 'demo', now }, deps());
  assert.equal(r.steps[0]?.state, 'missing');
  assert.match(r.steps[0]?.detail ?? '', /a follower reads right now from those files \(k-0004\), so nothing moved/);
  assert.equal(fs.existsSync(mine.config), false);

  // Once that follower stops, the move goes on.
  fs.rmSync(path.join(shared.followers, 'k-0004.json'));
  assert.equal(migrate(mine, shared, ME, null, now).state, 'done');
  assert.equal(unmigratedNote(mine, shared, ME), null);
});

test('setup: --permissions default, an older name, is as-is', () => {
  const sb = sandbox();
  const r = runSetup(sb.paths, { ...input(sb), permissions: 'default', environment: 'demo' }, deps());
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.permissions, 'as-is');
  assert.notEqual(r.next.kind, 'ask-permissions');
});

/** An account with a Claude config folder of its own: its mode, the managed settings setup reads for it, and its plan. */
function accountOf(mode: string, policy: ManagedPolicy | 'absent', plan: string | null = 'max') {
  const sb = sandbox();
  const conf = path.join(sb.dir, 'claude-config');
  fs.mkdirSync(conf);
  const settingsFile = path.join(conf, 'settings.json');
  fs.writeFileSync(settingsFile, JSON.stringify({ permissions: { defaultMode: mode } }, null, 2) + '\n');
  const env = { ...sb.env, CLAUDE_CONFIG_DIR: conf };
  const file = path.join(conf, 'remote-settings.json');
  const managed: ManagedPolicy = policy === 'absent' ? { status: 'absent', file } : { ...policy, file };
  const d = deps({ managedPolicy: () => managed, auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: plan, account: ME, email: 'person@example.com' }) });
  const ask = (over: Partial<SetupInput> = {}) => runSetup(sb.paths, { ...input(sb), env, environment: 'demo', ...over }, d);
  return { sb, env, settingsFile, managed, ask, deps: d };
}

/** The permission question of a setup run, checked to fit 100 by 30 as a list. */
function questionOf(r: ReturnType<typeof runSetup>) {
  if (r.next.kind !== 'ask-permissions') return assert.fail(`expected the permission question, got ${r.next.kind}`);
  return { next: r.next, list: assertListFits(formatSetup(r)) };
}

const ORG: ManagedPolicy = { status: 'found', file: 'f', ask: ['Bash(psql:*)', 'Bash(git push:*)', 'WebFetch'], deny: ['Bash(rm:*)'], bypassDisabled: false, managedHooksOnly: false };
const DETAILS_RUNS = 'nothing: write the details below as the last message of this turn, with no tool call after it, and ask this question again once the person answers';
/** The sentence every description of unblock all says, word for word, wherever it holds. */
const AUTO_SENTENCE = 'every Claude Code session of this account on this computer starts in auto mode, not only kharos launches';

test('setup: on a Pro or Max plan with no copy of the organization settings, unblock all comes first and makes the statement the plan settles', () => {
  for (const plan of ['max', 'pro']) {
    const a = accountOf('acceptEdits', 'absent', plan);
    const { next, list } = questionOf(a.ask());
    const shown = preview(a.sb.paths, a.env, 'on', a.managed, plan);
    assert.ok(shown.noOrgSettings && next.unblockAll.noOrgSettings === shown.noOrgSettings);
    assert.equal(list.header, 'Permissions');
    assert.equal(list.question, 'How should cloud sessions handle permission prompts on this Claude account?');
    assert.deepEqual(list.options.map((o) => [o.label, o.recommended]), [['Unblock all', true], ['Keep prompts', false], ['See the details first', false]], plan);
    const Plan = plan === 'max' ? 'Max' : 'Pro';
    assert.equal(
      list.options[0]?.description,
      `Cloud sessions never stop at a permission prompt: every prompt is allowed, for any tool, with nobody asked. Also, ${AUTO_SENTENCE}. Picking it also says no company manages this account, which matches its ${Plan} plan. Undo: /kharos:permissions off.`,
    );
    assert.equal(list.options[0]?.runs, `step 3 with --permissions unblock-all --no-org-settings --unblock-expect ${shown.noOrgSettings}`, 'the same command, and token, as the statement had');
    assert.equal(list.options[1]?.runs, 'step 3 with --permissions as-is');
    assert.equal(list.options[1]?.description, 'Nothing changes. A cloud session waits at each permission prompt until you answer on its page, and kharos tells you when one waits.');
    assert.doesNotMatch(formatSetup(a.ask()), /No organization settings|cannot check/, 'no statement of the person to make');
    // The details are of the change the first option makes, the statement included, and say why the plan settles it.
    assert.match(list.details ?? '', new RegExp(`^This account is on the ${Plan} plan, and only Team and Enterprise plans have organization settings`));
    assert.match(list.details ?? '', /With your statement that this account has no organization settings: there is no copy at /);
    assert.doesNotMatch(list.details ?? '', /Check first|change [0-9a-f]{12}/, 'no check to make, and no command or token for the person to read');

    // Picked, it turns all three parts on with the statement, only with its token.
    assert.equal(a.ask({ permissions: 'unblock-all', noOrgSettings: true, unblockExpect: shown.noOrgSettings as string }).next.kind, 'ready');
    const cfg = loadConfig(a.sb.paths).config;
    assert.deepEqual([cfg.permission_hook, cfg.preflight_auto, cfg.permission_unblock], [true, true, true]);
    assert.equal(JSON.parse(fs.readFileSync(a.settingsFile, 'utf8')).permissions.defaultMode, 'auto');
  }
});

test('setup: on a Max plan whose account starts in auto mode already, unblock all stays first and says that part holds already', () => {
  const a = accountOf('auto', 'absent');
  const before = fs.readFileSync(a.settingsFile, 'utf8');
  const { next, list } = questionOf(a.ask());
  assert.equal(next.unblockAll.token, null, 'without the statement it would change nothing');
  assert.deepEqual(next.offer, ['unblock-all', 'as-is'], 'unblock all is offered, with the statement its plan settles');
  assert.deepEqual(list.options.map((o) => [o.label, o.recommended]), [['Unblock all', true], ['Keep prompts', false], ['See the details first', false]]);
  assert.equal(
    list.options[0]?.description,
    `Cloud sessions never stop at a permission prompt: every prompt is allowed, for any tool, with nobody asked. As now, ${AUTO_SENTENCE}. Picking it also says no company manages this account, which matches its Max plan. Undo: /kharos:permissions off.`,
  );
  assert.equal(list.options[0]?.runs, `step 3 with --permissions unblock-all --no-org-settings --unblock-expect ${next.unblockAll.noOrgSettings}`);
  assert.equal(fs.readFileSync(a.settingsFile, 'utf8'), before, 'nothing is written by asking');
  assert.equal(a.ask({ permissions: 'unblock-all', noOrgSettings: true, unblockExpect: next.unblockAll.noOrgSettings as string }).next.kind, 'ready');
  assert.equal(describeUnblockAll(readUnblockAll(a.sb.paths, a.env).parts).overall, 'on');
});

test('setup: with a copy of the organization settings, unblock all says how many ask rules it answers and deny rules stay, on any plan', () => {
  for (const plan of ['team', 'enterprise', 'max']) {
    const a = accountOf('acceptEdits', ORG, plan);
    const { next, list } = questionOf(a.ask());
    assert.deepEqual(list.options.map((o) => [o.label, o.recommended]), [['Unblock all', true], ['Keep prompts', false], ['See the details first', false]], plan);
    assert.equal(
      list.options[0]?.description,
      `Cloud sessions never stop at a permission prompt: every prompt is allowed, for any tool, with nobody asked, including the 3 ask rules of your organization (its 1 deny rule stays). Also, ${AUTO_SENTENCE}. kharos asks again when your organization changes its rules. Undo: /kharos:permissions off.`,
    );
    assert.equal(list.options[0]?.runs, `step 3 with --permissions unblock-all --unblock-expect ${next.unblockAll.token}`);
    assert.match(list.details ?? '', /Bash\(psql:\*\), Bash\(git push:\*\), WebFetch/, 'the rules by name are in the details');
  }
  // One rule of each, and none.
  const one = questionOf(accountOf('acceptEdits', { ...ORG, ask: ['Bash(psql:*)'], deny: [] }, 'team').ask()).list;
  assert.match(one.options[0]?.description ?? '', /with nobody asked, including the 1 ask rule of your organization\. Also,/);
  const deny = questionOf(accountOf('acceptEdits', { ...ORG, ask: [], deny: ['Bash(rm:*)', 'Bash(dd:*)'] }, 'team').ask()).list;
  assert.match(deny.options[0]?.description ?? '', /with nobody asked \(your organization's 2 deny rules stay\)\. Also,/);
});

test('setup: on a Team or Enterprise plan with no copy, the statement is an option of its own, after the others, never recommended', () => {
  for (const plan of ['team', 'enterprise']) {
    const Plan = plan === 'team' ? 'Team' : 'Enterprise';
    const a = accountOf('acceptEdits', 'absent', plan);
    const { next, list } = questionOf(a.ask());
    assert.deepEqual(
      list.options.map((o) => [o.label, o.recommended]),
      [['Unblock all', true], ['Keep prompts', false], ['No organization settings', false], ['See the details first', false]],
      plan,
    );
    assert.equal(
      list.options[0]?.description,
      `Here it does only part of it: ${AUTO_SENTENCE}, so launches need no approval prompt. Cloud sessions still stop at prompts, because kharos has no copy of your organization's settings on this computer: open Claude Code once in a terminal with this account, then run /kharos:setup again. Undo: /kharos:permissions off.`,
    );
    assert.equal(list.options[0]?.runs, `step 3 with --permissions unblock-all --unblock-expect ${next.unblockAll.token}`);
    assert.equal(
      list.options[2]?.description,
      `Only when you know it. Does all of unblock all on your word that this ${Plan} account has no organization settings, which kharos cannot check. If such settings show up later, kharos stops and asks again.`,
    );
    assert.equal(list.options[2]?.runs, `step 3 with --permissions unblock-all --no-org-settings --unblock-expect ${next.unblockAll.noOrgSettings}`);
    assert.match(formatSetup(a.ask()), /"No organization settings" is the statement that this account has none, which kharos cannot check: it comes after the other answers and is never the recommended one\./);
    assert.match(list.details ?? '', /Check first: open an interactive Claude Code session with this account/);
    assert.match(list.details ?? '', /Choose this only when you know the account has no organization settings: kharos cannot check it\./);
  }

  // Already in auto mode: unblock all without the statement changes nothing, so keeping the prompts is recommended, first.
  const a = accountOf('auto', 'absent', 'team');
  const { next, list } = questionOf(a.ask());
  assert.equal(next.unblockAll.token, null);
  assert.deepEqual(list.options.map((o) => [o.label, o.recommended]), [['Keep prompts', true], ['No organization settings', false], ['See the details first', false]]);
  assert.equal(
    list.options[1]?.description,
    'Only when you know it: on your word that this Team account has no organization settings, which kharos cannot check, cloud sessions never stop at a permission prompt: every prompt is allowed, for any tool, with nobody asked. If such settings show up later, kharos stops and asks again. Undo: /kharos:permissions off.',
  );
  assert.match(formatSetup(a.ask()), /Unblock all without that statement has nothing to change here, so it is not offered, and keeping the prompts is the recommended answer\./);
  // Plain unblock all is refused there: it would write the mode with nothing turned on.
  assert.throws(() => a.ask({ permissions: 'unblock-all' }), /Unblock all is not available here: without the statement/);
  assert.deepEqual(loadConfig(a.sb.paths).config.profiles, {});
  // The statement, picked with its token, turns all of it on.
  assert.equal(a.ask({ permissions: 'unblock-all', noOrgSettings: true, unblockExpect: next.unblockAll.noOrgSettings as string }).next.kind, 'ready');
  assert.equal(loadConfig(a.sb.paths).config.permission_hook, true);
});

test('setup: a plan that cannot be read, or Ultra, is asked as Team is: the plan settles no statement', () => {
  for (const [plan, who] of [[null, 'this account'], ['ultra', 'this Ultra account']] as const) {
    const a = accountOf('acceptEdits', 'absent', plan);
    const { next, list } = questionOf(a.ask());
    assert.equal(next.unblockAll.planStatement, null, String(plan));
    assert.deepEqual(list.options.map((o) => [o.label, o.recommended]), [['Unblock all', true], ['Keep prompts', false], ['No organization settings', false], ['See the details first', false]], String(plan));
    assert.match(list.options[0]?.description ?? '', /^Here it does only part of it: /);
    assert.match(list.options[2]?.description ?? '', new RegExp(`on your word that ${who} has no organization settings, which kharos cannot check`));
    assert.doesNotMatch(formatSetup(a.ask()), /matches its|plan settles/);
  }
});

test('setup: "See the details first" answers nothing: the details are the whole text, shown only then, and the question comes again', () => {
  for (const [mode, policy, plan] of [['acceptEdits', 'absent', 'max'], ['acceptEdits', ORG, 'team'], ['acceptEdits', 'absent', 'team']] as const) {
    const a = accountOf(mode, policy, plan);
    const r = a.ask();
    const { next, list } = questionOf(r);
    const details = list.options.at(-1);
    assert.equal(details?.label, 'See the details first');
    assert.equal(details?.recommended, false);
    assert.equal(details?.runs, DETAILS_RUNS);
    assert.equal(details?.description, 'Not an answer. Shows every setting, rule and file behind unblock all, then asks this again.');
    assert.equal(list.details, next.unblockAll.details, 'the details block holds the whole text, every line of it');
    assert.equal(list.details, preview(a.sb.paths, a.env, 'on', a.managed, plan).details);
    for (const part of [/1\. the unblock preset/, /2\. automatic unblock/, /3\. this account's sessions start in auto mode/, /\+\s+"defaultMode": "auto"/]) assert.match(list.details ?? '', part);
    assert.match(formatSetup(r), /^The details, which "See the details first" shows: write them, as printed, only when it is picked\.$/m);
    // Asking again, as after the details were shown, asks the same question, and nothing was written.
    assert.deepEqual(listOf(formatSetup(a.ask())), list);
    assert.equal(loadConfig(a.sb.paths).exists, false);
  }
});

test('setup: the tokens are those of the same change as before, and each option runs the one of its own change', () => {
  // The same change has the same token whatever the plan: Max makes the statement in its first option, Team in its third.
  const max = accountOf('acceptEdits', 'absent', 'max');
  const team = accountOf('acceptEdits', 'absent', 'team');
  const m = questionOf(max.ask());
  const t = questionOf(team.ask());
  assert.equal(m.next.unblockAll.noOrgSettings, t.next.unblockAll.noOrgSettings);
  assert.equal(m.next.unblockAll.token, t.next.unblockAll.token, 'the change without the statement keeps its token too');
  assert.equal(m.list.options[0]?.runs, t.list.options[2]?.runs);
  // Each token is the one show makes for that change, with no plan read, and only it applies.
  const plain = preview(team.sb.paths, team.env, 'on', team.managed);
  assert.equal(t.next.unblockAll.token, plain.token);
  assert.equal(t.next.unblockAll.noOrgSettings, plain.noOrgSettings);
  assert.throws(() => team.ask({ permissions: 'unblock-all', unblockExpect: plain.noOrgSettings as string }), /nothing was changed/, 'the statement token does not confirm the change without it');
  assert.throws(() => team.ask({ permissions: 'unblock-all', noOrgSettings: true, unblockExpect: plain.token as string }), /nothing was changed/, 'nor the other way round');
  assert.deepEqual(loadConfig(team.sb.paths).config.profiles, {});
  // A copy that appears on this machine later refuses the statement: kharos reads the copy instead.
  const found: ManagedPolicy = { status: 'found', file: max.managed.file, ask: [], deny: [], bypassDisabled: false, managedHooksOnly: false };
  assert.throws(() => runSetup(max.sb.paths, { ...input(max.sb), env: max.env, environment: 'demo', permissions: 'unblock-all', noOrgSettings: true }, deps({ managedPolicy: () => found })), /there is one at .*, which kharos reads instead/);
  assert.throws(() => max.ask({ permissions: 'as-is', noOrgSettings: true }), /--no-org-settings goes with --permissions unblock-all/);
});

test('setup: the label answers nothing, and the mode picked without its token asks the same question again', () => {
  const a = accountOf('acceptEdits', ORG, 'team');
  const before = fs.readFileSync(a.settingsFile, 'utf8');
  const { list } = questionOf(a.ask());
  assert.deepEqual(loadConfig(a.sb.paths).config.profiles, {});
  assert.equal(fs.readFileSync(a.settingsFile, 'utf8'), before);
  const picked = questionOf(a.ask({ permissions: 'unblock-all' }));
  assert.deepEqual(picked.next.offer, [], 'the mode is chosen; only its confirmation is open');
  assert.deepEqual(picked.list.options, list.options, 'the same options: keeping the prompts runs as-is');
  assert.match(formatSetup(a.ask({ permissions: 'unblock-all' }), WIDE), /Pick whether to turn on all of unblock all, with one confirmation; it is asked once\./);
  assert.equal(fs.readFileSync(a.settingsFile, 'utf8'), before, 'nothing turned on without the token');
  assert.equal(a.ask({ permissions: 'as-is' }).next.kind, 'ready');
  assert.equal(loadConfig(a.sb.paths).config.profiles.demo?.permissions, 'as-is');
  assert.equal(fs.readFileSync(a.settingsFile, 'utf8'), before);
  assert.equal(loadConfig(a.sb.paths).config.permission_hook, false, 'unblock all stays off');
});

test('setup: with unblock all in place for the account, the mode is not asked, and the profile records it', () => {
  const a = accountOf('acceptEdits', { ...ORG, ask: [], deny: [] }, 'team');
  const on = preview(a.sb.paths, a.env, 'on', a.managed);
  applyUnblockAll(a.sb.paths, a.env, 'on', on.token ?? undefined, T0, a.managed);
  const r = a.ask();
  assert.equal(r.next.kind, 'ready', formatSetup(r));
  assert.equal(loadConfig(a.sb.paths).config.profiles.demo?.permissions, 'unblock-all');
  if (r.next.kind === 'ready') {
    assert.match(r.next.summary.join('\n'), /Permissions: unblock all: .*\(now on: all three parts/);
    assert.match(r.next.summary.at(-1) ?? '', /^Next: \/kharos:run/);
  }

  // Ruled out here (bypass mode disabled, auto mode off): keeping the prompts is the only answer, so it is not asked either.
  const none = accountOf('acceptEdits', { ...ORG, bypassDisabled: true, autoModeDisabled: true }, 'enterprise');
  const n = none.ask();
  assert.equal(n.next.kind, 'ready', formatSetup(n));
  assert.equal(loadConfig(none.sb.paths).config.profiles.demo?.permissions, 'as-is');
  assert.match(n.steps[5]?.detail ?? '', /^left as they are; .*; set without a question, since there is nothing to choose: unblock all has nothing it can turn on here \(off: .*disableBypassPermissionsMode.*disableAutoMode/);
});

test('setup: an account already in auto mode whose organization disables bypass mode records as-is, not a choice of unblock all', () => {
  const a = accountOf('auto', { ...ORG, bypassDisabled: true }, 'team');
  const r = a.ask();
  assert.equal(r.next.kind, 'ready', formatSetup(r));
  assert.equal(loadConfig(a.sb.paths).config.profiles.demo?.permissions, 'as-is', 'the preset is ruled out, so unblock all is not on');
  const detail = r.steps[5]?.detail ?? '';
  assert.match(detail, /^left as they are; .*; set without a question, since there is nothing to choose: unblock all has nothing it can turn on here \(partly on: .*disableBypassPermissionsMode/);
  assert.doesNotMatch(detail, /unblock preset on a side branch/);
  assert.doesNotMatch(detail + formatSetup(r), /you chose|chose to/);
  const quiet = permissionsQuiet(loadConfig(a.sb.paths).config.profiles.demo as Profile, 'admin');
  assert.ok(quiet, 'the doctor still quiets the repository-settings warnings of an as-is profile');
  assert.doesNotMatch(quiet, /chose/);
  assert.equal(loadConfig(a.sb.paths).config.permission_hook, false, 'nothing is turned on');
});

test('setup: the initial commit question puts yes first, as the recommended answer, and writes nothing without it', () => {
  const sb = sandbox();
  const one = parseScheduleView('Available environments:\n- Default (id: env_01DEFAULT, kind: anthropic_cloud)');
  const r = runSetup(sb.paths, input(sb, { view: one, permissions: 'as-is' }), deps({ heads: () => HEADS_EMPTY }));
  assert.equal(r.next.kind, 'ask-initial-commit');
  const text = formatSetup(r);
  const q = assertListFits(text);
  assert.equal(q.header, 'First commit');
  assert.equal(q.question, 'Create an initial commit with a README.md in example/demo? A cloud session cannot start from an empty repository.');
  assert.deepEqual(
    q.options.map((o) => [o.label, o.recommended, o.runs, o.description]),
    [
      ['Create it', true, 'kharos repo-init example/demo, then step 3 again', 'Commits one README.md to example/demo through your gh; nothing else in the repository changes.'],
      ['Stop here', false, 'nothing: setup stops here', 'Nothing is written to example/demo, and setup stops: no launch can start until it has a commit.'],
    ],
  );
  assert.match(text, /next: ask-initial-commit$/);
  assert.equal(loadConfig(sb.paths).exists, false);
});

test('setup: every permission question fits a terminal of 100 by 30 as one list, in every case, and in the question that only confirms', () => {
  const policies: Array<ManagedPolicy | 'absent'> = [
    ORG,
    { ...ORG, ask: Array.from({ length: 120 }, (_, i) => `Bash(tool${i}:*)`), deny: Array.from({ length: 30 }, (_, i) => `Bash(rm${i}:*)`) },
    { ...ORG, bypassDisabled: true },
    { ...ORG, managedHooksOnly: true },
    { ...ORG, autoModeDisabled: true },
    { status: 'unreadable', file: 'f', error: 'bad JSON' },
    'absent',
  ];
  let asked = 0;
  let most = 0;
  for (const policy of policies) {
    for (const mode of ['acceptEdits', 'default', 'auto']) {
      for (const plan of ['max', 'pro', 'team', 'enterprise', 'ultra', null]) {
        for (const over of [{}, { permissions: 'unblock-all' }] as Partial<SetupInput>[]) {
          const a = accountOf(mode, policy, plan);
          let r;
          try {
            r = a.ask(over);
          } catch {
            continue;
          }
          if (r.next.kind !== 'ask-permissions') continue;
          const list = assertListFits(formatSetup(r));
          asked++;
          most = Math.max(most, listRows(list.question, list.options));
          assert.equal(list.options.filter((o) => o.recommended).length, 1, 'one recommended answer');
          assert.equal(list.options.at(-1)?.label, 'See the details first', 'the details come last');
          assert.ok(!list.options.find((o) => o.label === 'No organization settings')?.recommended, 'the statement of the person is never recommended');
          for (const o of list.options.filter((x) => x.label === 'Unblock all')) {
            if (/never stop|only part of it/.test(o.description) && !/turns auto mode off/.test(o.description)) assert.ok(o.description.includes(AUTO_SENTENCE), o.description);
          }
        }
      }
    }
  }
  assert.ok(asked > 20 && most <= 30, `${asked} questions, the tallest ${most} rows`);
});

test('setup: every question it asks is one list that fits 100 by 30, with long names and long lists, in every case', () => {
  const repo = 'acme-corp-with-a-long-name/payments-service-with-a-long-name';
  const profile = 'payments-service-with-a-long-name';
  const at = (next: Next, maxOpen: SetupResult['maxOpen'] = null) => formatSetup({ repo, profile, steps: [], next, maxOpen });
  const envs = Array.from({ length: 7 }, (_, i) => ({ name: `payments-service-environment-number-${i}`, recommended: i === 0, why: 'One of your cloud environments.' }));
  const hosts = Array.from({ length: 30 }, (_, i) => `registry-${i}.packages.example-mirror.com`);
  const manual = [`allowed domains ${hosts.join(', ')}`, `the values of ${Array.from({ length: 30 }, (_, i) => `PAYMENTS_SERVICE_VARIABLE_${i}`).join(', ')}`];
  const offer = { question: `${repo}@release/2026-12-hotfix-ledger-and-reports has no .kharos/environment.json. Draft its environment now, and keep it on this machine?`, draft: 'kharos copies the branch into a folder of its own.', keep: 'No keeps the setup as it is.' };
  const cases: Array<[string, Next, SetupResult['maxOpen']?]> = [
    ['initial commit', { kind: 'ask-initial-commit' }],
    ['one environment of many', { kind: 'ask-environment', options: envs, problem: `no environment named "${'x'.repeat(100)}"` }],
    ['env draft', { kind: 'ask-env-draft', offer, command: `kharos env-draft prepare --repo ${repo} --revision release/2026-12-hotfix-ledger-and-reports --expect 0123456789ab`, session: 'your GitHub login cannot push to it, so kharos cannot make the side branch of a launch, so sessions would not run its setup script by themselves' }],
    ['ready, in-session offered, long lists', { kind: 'ask-environment-ready', environment: 'payments-service-environment-number-0', script: 'tools/cloud/environment/bootstrap-the-payments-service.sh', changed: true, manual, session: { unavailable: null } }],
    ['ready, in-session refused', { kind: 'ask-environment-ready', environment: 'payments-service-environment-number-0', script: 'tools/cloud/environment/bootstrap-the-payments-service.sh', changed: false, manual: ['network access Full'], session: { unavailable: "the organization's managed settings set allowManagedHooksOnly, so Claude Code runs no repository hook" } }],
    ['ready, manual only', { kind: 'ask-environment-ready', environment: 'payments-service-environment-number-0', script: null, changed: false, manual, session: null }],
    ['adopt one', { kind: 'ask-adopt', profiles: [profile] }],
    ['adopt many', { kind: 'ask-adopt', profiles: Array.from({ length: 12 }, (_, i) => `${profile}-${i}`) }],
    ['max open', { kind: 'ask-max-open' }, { options: [10, 5, 20], open: 12 }],
  ];
  for (const [name, next, maxOpen] of cases) {
    const text = at(next, maxOpen ?? null);
    assert.ok(listsOf(text).length > 0, name);
    assertListFits(text);
  }
  // Seven environments: the three that fit best, each with why, then a new one, and the rest named in the question.
  const many = listOf(at(cases[1]?.[1] as Next));
  assert.deepEqual(many.options.map((o) => o.label), ['payments-service-environment-number-0', 'payments-service-environment-number-1', 'payments-service-environment-number-2', 'A new environment']);
  assert.match(many.question, / Another of yours \("payments-service-environment-number-3", .*\): type its name in Other\.$/);
  // A list of what to set too long for the screen is shown whole behind "See what it needs first".
  const long = listOf(at(cases[3]?.[1] as Next));
  assert.deepEqual(long.options.map((o) => o.label), ['In-session setup', 'Yes', 'No', 'See what it needs first']);
  assert.match(long.question, /, and have what the details list, or should each session run the script instead\?/);
  assert.match(long.details ?? '', /^What "payments-service-environment-number-0" needs:\n- it runs tools\/cloud\/environment\/bootstrap-the-payments-service\.sh as it is now\n- allowed domains registry-0/);
  assert.equal(long.options[3]?.runs, DETAILS_RUNS);
  // A short one stays in the descriptions, with no details.
  assert.equal(listOf(at(cases[4]?.[1] as Next)).details, null);
});
