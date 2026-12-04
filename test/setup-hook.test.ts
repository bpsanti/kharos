// The in-session setup: what the hook does on the cloud machine (runs the declared script once, and not when the
// environment ran that same one), and what a launch writes to its side branch for it.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readSetupConfig, setUp, setupOutput, STAMP_PREFIX, type SetupConfig } from '../cloud/kharos-setup.mjs';
import { close, show } from '../src/commands.ts';
import type { Forge, RepoSnapshot } from '../src/forge.ts';
import { prepare, setupLine } from '../src/launch.ts';
import type { ManagedPolicy } from '../src/managed-policy.ts';
import { HOOK_SCRIPT_PATH } from '../src/permission-hook.ts';
import { loadRegistry } from '../src/registry.ts';
import { planSetupHook, SETUP_COMMAND, SETUP_CONFIG_PATH, SETUP_HOOK_PATH, SETUP_TIMEOUT_S, shippedSetupHook, stampedScript } from '../src/setup-hook.ts';
import { HEADS_OK, sandbox, T0, writeConfig, type Sandbox, WIDE } from './helpers.ts';

const sha = (text: string) => crypto.createHash('sha256').update(text).digest('hex');

/** A clone with a setup script that leaves one line in `ran.txt` per run, and a stamp folder of its own. */
function machine(body = 'echo "$PWD" >> "$RAN"') {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-machine-')));
  const root = path.join(dir, 'demo');
  const stampDir = path.join(dir, 'stamps');
  const ran = path.join(dir, 'ran.txt');
  fs.mkdirSync(path.join(root, 'tools'), { recursive: true });
  fs.mkdirSync(stampDir);
  const text = `#!/bin/bash\n${body}\n`;
  fs.writeFileSync(path.join(root, 'tools/setup.sh'), text);
  const config: SetupConfig = { script: 'tools/setup.sh', sha256: sha(text), variables: [] };
  const env = { PATH: process.env.PATH, RAN: ran };
  return {
    dir, root, stampDir, text, config, env,
    runs: () => (fs.existsSync(ran) ? fs.readFileSync(ran, 'utf8').trim().split('\n') : []),
    start: (over: Partial<Parameters<typeof setUp>[0]> = {}) => setUp({ root, config, env, stampDir, source: 'startup', ...over }),
  };
}

test('setup hook: runs the declared script once per session, in the clone, with its output out of the context', async () => {
  const m = machine('echo "$PWD" >> "$RAN"; echo noisy-output');
  const first = await m.start();
  assert.equal(first.setup, 'ran');
  assert.match(first.text ?? '', /the setup script tools\/setup\.sh ran as this session started, since the environment did not run it, and ended well\.$/);
  assert.doesNotMatch(first.text ?? '', /noisy-output/);
  assert.deepEqual(m.runs(), [m.root]);
  const log = path.join(m.stampDir, `${STAMP_PREFIX}${m.config.sha256}.log`);
  assert.equal(fs.readFileSync(log, 'utf8'), 'noisy-output\n');
  assert.equal(fs.statSync(log).mode & 0o777, 0o600);
  assert.deepEqual((setupOutput(first) as any).hookSpecificOutput, { hookEventName: 'SessionStart', additionalContext: first.text });

  // A resume, a clear, a compaction, or another start on the same machine: nothing runs, and nothing is said.
  for (const source of ['resume', 'clear', 'compact', 'startup']) {
    const again = await m.start({ source });
    assert.deepEqual([again.setup, again.text], ['already', null], source);
    assert.equal(setupOutput(again), null);
  }
  assert.equal(m.runs().length, 1);
});

test('setup hook: skipped when the environment ran the same script, pasted with its stamp', async () => {
  const m = machine();
  // The platform runs the pasted script before Claude Code, from a folder of its own.
  const pasted = path.join(m.dir, 'pasted.sh');
  fs.writeFileSync(pasted, stampedScript(m.text).replaceAll('/var/tmp/', `${m.stampDir}/`));
  assert.equal(spawnSync('bash', [pasted], { env: m.env }).status, 0);
  assert.equal(m.runs().length, 1);
  assert.deepEqual(fs.readdirSync(m.stampDir), [`${STAMP_PREFIX}${m.config.sha256}`]);

  const r = await m.start();
  assert.deepEqual([r.setup, r.text], ['already', null]);
  assert.equal(m.runs().length, 1);
});

test('setup hook: an environment that ran another version, or whose run failed, does not count', async () => {
  const other = machine();
  fs.writeFileSync(path.join(other.stampDir, `${STAMP_PREFIX}${'0'.repeat(64)}`), '');
  const r = await other.start();
  assert.equal(r.setup, 'ran');
  assert.match(r.text ?? '', /since the environment ran another version of it/);

  for (const [end, stamped] of [['exit 0', true], ['exit 3', false], ['set -e; false', false]] as const) {
    const m = machine(`echo run >> "$RAN"; ${end}`);
    const pasted = path.join(m.dir, 'pasted.sh');
    fs.writeFileSync(pasted, stampedScript(m.text).replaceAll('/var/tmp/', `${m.stampDir}/`));
    assert.equal(spawnSync('bash', [pasted], { env: m.env }).status, spawnSync('bash', [path.join(m.root, 'tools/setup.sh')], { env: m.env }).status, 'the stamp never changes how the script ends');
    assert.equal(fs.existsSync(path.join(m.stampDir, `${STAMP_PREFIX}${m.config.sha256}`)), stamped, end);
  }
  assert.equal(stampedScript('#!/usr/bin/env python3\nprint(1)\n'), '#!/usr/bin/env python3\nprint(1)\n');
  assert.match(stampedScript('echo x\n'), /^trap .* EXIT # kharos: .*\necho x\n$/);
});

test('setup hook: a failure is told once and not repeated, and the session goes on', async () => {
  const m = machine('echo run >> "$RAN"; exit 7');
  const r = await m.start();
  assert.equal(r.setup, 'failed');
  assert.match(r.text ?? '', /failed with exit code 7, so a tool or dependency may be missing; its output is in .*\.log\. Say so in your final report\.$/);
  const resumed = await m.start({ source: 'resume' });
  assert.deepEqual([resumed.setup, resumed.text], ['failed', null]);
  assert.equal(m.runs().length, 1);
});

test('setup hook: a script past the limit is stopped with everything it started', async () => {
  const m = machine('(sleep 2; echo late >> "$RAN") & sleep 30');
  const started = Date.now();
  const r = await m.start({ limitMs: 300 });
  assert.equal(r.setup, 'failed');
  assert.match(r.text ?? '', /did not end within 0 minutes and was stopped/);
  assert.ok(Date.now() - started < 10_000);
  await new Promise((done) => setTimeout(done, 2500));
  assert.deepEqual(m.runs(), []);
});

test('setup hook: only the script kharos read at launch runs', async () => {
  const m = machine();
  fs.appendFileSync(path.join(m.root, 'tools/setup.sh'), 'echo changed\n');
  const r = await m.start();
  assert.equal(r.setup, 'refused');
  assert.match(r.text ?? '', /was not run: it is not the one kharos read on the launch branch/);
  fs.rmSync(path.join(m.root, 'tools/setup.sh'));
  assert.match((await m.start()).text ?? '', /it cannot be read in this clone/);
  assert.deepEqual(m.runs(), []);
});

test('setup hook: missing variables are named, and no value is said or written', async () => {
  const m = machine('true');
  const config = { ...m.config, variables: ['QUEUE_TOKEN', 'EMPTY_ONE', 'SET_ONE'] };
  const env = { ...m.env, EMPTY_ONE: '', SET_ONE: 'do-not-show' };
  const r = await m.start({ config, env });
  assert.deepEqual(r.missing, ['QUEUE_TOKEN', 'EMPTY_ONE']);
  assert.match(r.text ?? '', /variables that are not set here: QUEUE_TOKEN, EMPTY_ONE\. Only a person can set them, in the environment's settings on claude\.ai\/code\. Say so in your final report\.$/);
  assert.doesNotMatch(JSON.stringify(setupOutput(r)), /do-not-show/);
  for (const f of fs.readdirSync(m.stampDir)) assert.doesNotMatch(fs.readFileSync(path.join(m.stampDir, f), 'utf8'), /do-not-show/);
  // With the script already run, a new session still hears of it, and a resume does not.
  assert.match((await m.start({ config, env })).text ?? '', /^kharos environment: The repository declares/);
  assert.equal((await m.start({ config, env, source: 'resume' })).text, null);
});

test('setup hook: the installed files run it in a cloud session only, and nowhere without the hook file', () => {
  const m = machine();
  for (const c of planSetupHook(null, m.config)) {
    fs.mkdirSync(path.dirname(path.join(m.root, c.path)), { recursive: true });
    fs.writeFileSync(path.join(m.root, c.path), (c.after as string).replaceAll("'/var/tmp'", JSON.stringify(m.stampDir)));
  }
  const settings = JSON.parse(fs.readFileSync(path.join(m.root, '.claude/settings.json'), 'utf8'));
  const command = settings.hooks.SessionStart[0].hooks[0].command as string;
  const run = (remote: string | undefined) =>
    spawnSync('sh', ['-c', command], { encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup' }), env: { ...m.env, CLAUDE_PROJECT_DIR: m.root, ...(remote ? { CLAUDE_CODE_REMOTE: remote } : {}) } });
  const local = run(undefined);
  assert.deepEqual([local.status, local.stdout, m.runs().length], [0, '', 0]);
  const cloud = run('true');
  assert.equal(cloud.status, 0, cloud.stderr);
  assert.match(JSON.parse(cloud.stdout).hookSpecificOutput.additionalContext, /ran as this session started/);
  assert.deepEqual(m.runs(), [m.root]);
  assert.equal(run('true').stdout, '');
  // The session took kharos's commit out of its branch.
  fs.rmSync(path.join(m.root, SETUP_HOOK_PATH));
  assert.deepEqual([run('true').status, run('true').stderr], [0, '']);
});

test('setup hook: its configuration is checked', () => {
  const good = { version: 1, script: 'a/b.sh', sha256: 'a'.repeat(64), variables: ['A'] };
  assert.deepEqual(readSetupConfig(good), { script: 'a/b.sh', sha256: good.sha256, variables: ['A'] });
  for (const bad of [null, { ...good, version: 2 }, { ...good, script: '/etc/x' }, { ...good, script: '../x' }, { ...good, sha256: 'x' }, { ...good, variables: [1] }]) assert.throws(() => readSetupConfig(bad));
});

// --- at launch ------------------------------------------------------------------------------------

const C = 'c'.repeat(40);
const T = 'd'.repeat(40);
const N = 'e'.repeat(40);
const NO_POLICY: ManagedPolicy = { status: 'absent', file: 'f' };
const POLICY = { status: 'found', file: 'f', ask: ['Bash(psql:*)'], deny: [], bypassDisabled: false, managedHooksOnly: false } as unknown as ManagedPolicy;
const SCRIPT = '#!/bin/bash\necho setup\n';
const DECLARED = JSON.stringify({ setup_script: 'tools/cloud/setup.sh', variables: [{ name: 'QUEUE_TOKEN' }, { name: 'OPTIONAL', required: false }] });
const FILES: Record<string, string> = { '.kharos/environment.json': DECLARED, 'tools/cloud/setup.sh': SCRIPT, '.claude/settings.json': '{\n  "permissions": { "deny": ["Bash(rm:*)"] },\n  "hooks": { "SessionStart": [{ "hooks": [{ "type": "command", "command": "echo own" }] }] }\n}\n' };

interface FakeForge extends Forge {
  created: { name: string; message: string; files: Record<string, string> }[];
  reads: string[];
  deleted: string[];
}

function fakeForge(files: Record<string, string>, opts: { failCreate?: string; failRead?: string } = {}): FakeForge {
  const f: FakeForge = {
    created: [],
    reads: [],
    deleted: [],
    snapshot: (_repo, revision, select) => {
      f.reads.push(revision);
      if (opts.failRead) return { ok: false, error: opts.failRead };
      const picked = new Set(select(Object.keys(files)));
      const snapshot: RepoSnapshot = { label: `example/demo@${revision}`, paths: Object.keys(files), files: new Map(Object.entries(files).filter(([p]) => picked.has(p))), unreadable: new Set(), base: { commit: C, tree: T } };
      return { ok: true, snapshot };
    },
    createBranch: (_repo, name, _base, written, message) => {
      if (opts.failCreate) return { ok: false, error: opts.failCreate };
      f.created.push({ name, message, files: Object.fromEntries(written.map((w) => [w.path, w.content])) });
      return { ok: true, commit: N };
    },
    branchTip: () => ({ ok: true, tip: N }),
    deleteBranch: (_repo, name) => (f.deleted.push(name), { ok: true }),
  };
  return f;
}

function launch(sb: Sandbox, forge: Forge, opts: { on?: boolean; policy?: ManagedPolicy; config?: Record<string, unknown>; revision?: string } = {}) {
  writeConfig(sb, {
    profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01TESTENVIRONMENT', ...(opts.on === false ? {} : { session_setup: true }) } },
    ...opts.config,
  });
  return prepare(sb.paths, {
    instruction: 'Find why the orders query is slow; use psql.',
    claude_session: null,
    now: T0,
    env: sb.env,
    heads: () => HEADS_OK,
    hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
    managedPolicy: () => opts.policy ?? NO_POLICY,
    forge,
    ...(opts.revision ? { revision: opts.revision } : {}),
  });
}

const bodyOf = (sb: Sandbox, id: string) => JSON.parse(fs.readFileSync(path.join(sb.paths.bodies, `${id}.json`), 'utf8'));

test('launch: the in-session setup goes to the side branch, pinned to the script on it, and close deletes the branch', () => {
  const sb = sandbox();
  const forge = fakeForge(FILES);
  const s = launch(sb, forge);
  assert.equal(s.revision, 'kharos/k-0001');
  assert.equal(s.preflight, null, 'automatic preflight is off');
  assert.deepEqual(s.session_setup, { status: 'applied', branch: 'kharos/k-0001', base: 'main', commit: N, script: 'tools/cloud/setup.sh', deleted_at: null });
  assert.deepEqual(forge.reads, ['main', C], 'the script is read at the commit the branch is made from');
  const written = forge.created[0]!;
  assert.deepEqual(Object.keys(written.files).sort(), ['.claude/hooks/kharos-guard.mjs', '.claude/hooks/kharos-setup.mjs', '.claude/kharos-setup.json', '.claude/settings.json']);
  assert.equal(written.files[SETUP_HOOK_PATH], shippedSetupHook());
  assert.deepEqual(readSetupConfig(JSON.parse(written.files[SETUP_CONFIG_PATH]!)), { script: 'tools/cloud/setup.sh', sha256: sha(SCRIPT), variables: ['QUEUE_TOKEN'] });
  const settings = JSON.parse(written.files['.claude/settings.json']!);
  assert.deepEqual(settings.permissions, { deny: ['Bash(rm:*)'] }, 'every other key of the settings stays');
  assert.deepEqual(settings.hooks.SessionStart, [{ hooks: [{ type: 'command', command: 'echo own' }] }, { hooks: [{ type: 'command', command: SETUP_COMMAND, timeout: SETUP_TIMEOUT_S }] }]);
  assert.match(written.message, /^chore: add the kharos in-session setup hook and the kharos guard for cloud session k-0001\n/);

  const body = bodyOf(sb, 'k-0001');
  assert.equal(body.job_config.ccr.session_context.sources[0].git_repository.revision, 'kharos/k-0001');
  assert.match(body.job_config.ccr.events[0].data.message.content, new RegExp(`main plus one commit, ${N}, that only adds the kharos in-session setup hook and the kharos guard for this session`));
  assert.match(setupLine(s) ?? '', /^environment setup: a hook on the side branch kharos\/k-0001 \(from main\) runs tools\/cloud\/setup\.sh as the session starts, unless the environment ran that same script\./);
  assert.match(show(sb.paths, 'k-0001', WIDE), /environment setup: the hook on the side branch kharos\/k-0001/);

  assert.match(close(sb.paths, 'k-0001', T0 + 1000, forge), /Deleted the side branch kharos\/k-0001 of example\/demo, which held only the commit kharos made for this launch/);
  assert.deepEqual(forge.deleted, ['kharos/k-0001']);
  const after = loadRegistry(sb.paths).sessions['k-0001']?.session_setup;
  assert.ok(after?.status === 'applied' && after.deleted_at);
});

test('launch: with automatic preflight, both go in one commit', () => {
  const sb = sandbox();
  const forge = fakeForge({ ...FILES, 'package.json': JSON.stringify({ scripts: { q: 'psql -h 127.0.0.1 -U dev -d app -f sql/q.sql' } }) });
  const s = launch(sb, forge, { policy: POLICY, config: { permission_hook: true, preflight_auto: true } });
  assert.equal(s.preflight?.status, 'applied');
  assert.equal(s.session_setup?.status, 'applied');
  assert.equal(forge.created.length, 1);
  const { files, message } = forge.created[0]!;
  assert.ok(files[HOOK_SCRIPT_PATH] && files[SETUP_HOOK_PATH]);
  const { hooks } = JSON.parse(files['.claude/settings.json']!);
  assert.equal(hooks.PermissionRequest.length, 1);
  assert.equal(hooks.SessionStart.length, 2);
  assert.match(message, /^chore: add the kharos permission hook, the kharos in-session setup hook and the kharos guard for cloud session k-0001\n/);
  close(sb.paths, 'k-0001', T0 + 1000, forge);
  assert.equal(forge.deleted.length, 1);
  const rec = loadRegistry(sb.paths).sessions['k-0001'];
  for (const r of [rec?.preflight, rec?.session_setup]) assert.ok(r?.status === 'applied' && r.deleted_at);
});

test('launch: a preflight with nothing to add does not hold back the in-session setup', () => {
  const s = launch(sandbox(), fakeForge(FILES), { policy: { ...POLICY, ask: [] } as ManagedPolicy, config: { permission_hook: true, preflight_auto: true } });
  assert.equal(s.preflight?.status, 'skipped');
  assert.equal(s.session_setup?.status, 'applied');
  assert.equal(s.revision, 'kharos/k-0001');
});

test('launch: off, nothing is read or written for it', () => {
  const forge = fakeForge(FILES);
  const s = launch(sandbox(), forge, { on: false });
  assert.deepEqual([s.session_setup, s.revision, forge.reads, forge.created, setupLine(s)], [undefined, 'main', [], [], null]);
});

test('launch: what stops the in-session setup is said, and the launch goes on without it', () => {
  const none = { ...FILES };
  delete none['.kharos/environment.json'];
  const cases: [FakeForge, ManagedPolicy, RegExp][] = [
    [fakeForge(none), NO_POLICY, /has no \.kharos\/environment\.json/],
    [fakeForge({ ...FILES, '.kharos/environment.json': '{"variables":[{"name":"A","value":"do-not-show"}]}' }), NO_POLICY, /must not have "value"/],
    [fakeForge({ ...FILES, '.kharos/environment.json': '{}' }), NO_POLICY, /declares no setup script/],
    [fakeForge({ ...FILES, '.kharos/environment.json': '{"setup_script":"gone.sh"}' }), NO_POLICY, /declares gone\.sh, which is not there/],
    [fakeForge({ ...FILES, '.claude/settings.json': '{ broken' }), NO_POLICY, /\.claude\/settings\.json is not valid JSON/],
    [fakeForge({ ...FILES, '.claude/settings.json': '{"hooks":{"SessionStart":"x"}}' }), NO_POLICY, /"hooks\.SessionStart" must be a list/],
    [fakeForge({ ...FILES, '.claude/settings.json': '{"hooks":{"PreToolUse":{"matcher":"Bash"}}}' }), NO_POLICY, /"hooks\.PreToolUse" must be a list of objects/],
    [fakeForge(FILES, { failRead: 'HTTP 502' }), NO_POLICY, /could not be read with gh \(HTTP 502\)/],
    [fakeForge(FILES, { failCreate: 'HTTP 403' }), NO_POLICY, /could not be created \(HTTP 403\).*without the in-session setup/],
    [fakeForge(FILES), { ...POLICY, managedHooksOnly: true } as ManagedPolicy, /allowManagedHooksOnly/],
  ];
  for (const [forge, policy, why] of cases) {
    const sb = sandbox();
    const s = launch(sb, forge, { policy });
    assert.equal(s.revision, 'main', why.source);
    assert.equal(s.session_setup?.status, 'skipped', why.source);
    assert.match(setupLine(s) ?? '', why);
    assert.doesNotMatch(setupLine(s) ?? '', /do-not-show/);
    assert.equal(bodyOf(sb, 'k-0001').job_config.ccr.session_context.sources[0].git_repository.revision, 'main');
    assert.deepEqual(forge.created, []);
  }
});

test('launch: a branch that already carries the entry gets it once, and the hook of this kharos', () => {
  const [first] = planSetupHook(FILES['.claude/settings.json']!, { script: 'a.sh', sha256: 'a'.repeat(64), variables: [] });
  const [again] = planSetupHook(first!.after, { script: 'a.sh', sha256: 'a'.repeat(64), variables: [] });
  assert.deepEqual(JSON.parse(again!.after!), JSON.parse(first!.after!));
});

test('launch: the pinned script is the one of the revision the launch names', () => {
  const forge = fakeForge(FILES);
  const s = launch(sandbox(), forge, { revision: 'release' });
  assert.equal(s.session_setup?.status === 'applied' && s.session_setup.base, 'release');
  assert.deepEqual(forge.reads, ['release', C]);
});
