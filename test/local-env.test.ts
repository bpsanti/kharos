// The environment kept on this machine: which declaration a launch uses (the branch's own wins), what the commit of
// the launch's side branch holds with it, the warning when the repository's script it names changed, what the doctor
// says, and the commands that share it as a pull request, keep a new version of the script, show and delete it.

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { readSetupConfig } from '../cloud/kharos-setup.mjs';
import { list, show } from '../src/commands.ts';
import { loadConfig } from '../src/config.ts';
import { DECLARATION_PATH } from '../src/declaration.ts';
import { runDoctor, type DoctorDeps } from '../src/doctor.ts';
import { draftFolder, offerToken, prepareDraft, readDraft, reviewLocal, saveDraft, shareLocal, showDraft, type ShareDeps } from '../src/env-pr.ts';
import type { Forge, Gh, GhResult, RepoSnapshot } from '../src/forge.ts';
import { buildGuide, formatGuide } from '../src/environment.ts';
import { deleteLocal, effective, loadLocal, localFile, saveLocal, scriptOf, type LocalEnvironment } from '../src/local-env.ts';
import { readAuthStatus } from '../src/account.ts';
import { prepare, setupLine } from '../src/launch.ts';
import type { ManagedPolicy } from '../src/managed-policy.ts';
import { SETUP_CONFIG_PATH, SETUP_HOOK_PATH, shippedSetupHook } from '../src/setup-hook.ts';
import { main } from '../src/cli.ts';
import { parseScheduleView, runSetup, type SetupInput } from '../src/setup.ts';
import { assertListFits, captured, HEADS_OK, listOf, sandbox, T0, writeConfig, type Sandbox, WIDE } from './helpers.ts';

const sha = (text: string) => crypto.createHash('sha256').update(text).digest('hex');
const ME = 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const C = 'c'.repeat(40);
const T = 'd'.repeat(40);
const N = 'e'.repeat(40);
const PR = 'https://github.com/example/demo/pull/7';
const NO_POLICY: ManagedPolicy = { status: 'absent', file: '/home/person/.claude/remote-settings.json' };
const SCRIPT = '#!/bin/bash\nset -euo pipefail\nnpm ci\n';
const DECLARATION = `${JSON.stringify({ setup_script: 'tools/cloud/bootstrap.sh', network: { access: 'limited', hosts: ['cdn.playwright.dev'] }, variables: [{ name: 'QUEUE_TOKEN', required: true, purpose: 'the queue the session reads' }, { name: 'MODEL_REGION', required: false }] }, null, 2)}\n`;
const SETTINGS = '{\n  "permissions": { "deny": ["Bash(rm:*)"] }\n}\n';

/** The environment as setup saves it: the script drafted by kharos and kept whole, or the repository's own, by its SHA-256. */
function saved(sb: Sandbox, from: 'kharos' | 'repository', over: Partial<LocalEnvironment> = {}): LocalEnvironment {
  const env: LocalEnvironment = {
    version: 1,
    repo: 'example/demo',
    saved_at: new Date(T0).toISOString(),
    drafted_on: { revision: 'main', commit: C },
    declaration: DECLARATION,
    script: from === 'kharos' ? { path: 'tools/cloud/bootstrap.sh', from, sha256: sha(SCRIPT), text: SCRIPT, executable: true } : { path: 'tools/cloud/bootstrap.sh', from, sha256: sha(SCRIPT) },
    ...over,
  };
  saveLocal(sb.paths, env);
  return env;
}

interface FakeForge extends Forge {
  created: { name: string; message: string; files: Record<string, string>; modes: Record<string, string | undefined> }[];
  reads: string[];
}

/** The repository on GitHub, as a launch reads it; it records the branches a launch makes. */
function fakeForge(files: Record<string, string>): FakeForge {
  const f: FakeForge = {
    created: [],
    reads: [],
    snapshot: (_repo, revision, select) => {
      f.reads.push(revision);
      const picked = new Set(select(Object.keys(files)));
      const snapshot: RepoSnapshot = { label: `example/demo@${revision}`, paths: Object.keys(files), files: new Map(Object.entries(files).filter(([p]) => picked.has(p))), unreadable: new Set(), base: { commit: C, tree: T } };
      return { ok: true, snapshot };
    },
    createBranch: (_repo, name, _base, written, message) => {
      f.created.push({ name, message, files: Object.fromEntries(written.map((w) => [w.path, w.content])), modes: Object.fromEntries(written.map((w) => [w.path, w.mode])) });
      return { ok: true, commit: N };
    },
    branchTip: () => ({ ok: true, tip: N }),
    deleteBranch: () => ({ ok: true }),
  };
  return f;
}

/** A launch of profile demo; its in-session setup is on, as the yes that saved the environment records it, unless `profile` says otherwise. */
function launch(sb: Sandbox, forge: Forge, profile: Record<string, unknown> = { session_setup: true }) {
  writeConfig(sb, { profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01TESTENVIRONMENT', ...profile } } });
  return prepare(sb.paths, {
    instruction: 'Fix the failing test in src/parse.test.ts.',
    claude_session: null,
    now: T0,
    env: sb.env,
    heads: () => HEADS_OK,
    hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
    managedPolicy: () => NO_POLICY,
    forge,
  });
}

const bodyOf = (sb: Sandbox, id: string) => JSON.parse(fs.readFileSync(path.join(sb.paths.bodies, `${id}.json`), 'utf8'));

test('local environment: with no declaration on the branch, a launch carries the saved one on its side branch, with the script kharos drafted, and list marks the session', () => {
  const sb = sandbox();
  saved(sb, 'kharos');
  const forge = fakeForge({ '.claude/settings.json': SETTINGS, 'package.json': '{}\n' });
  const s = launch(sb, forge);
  assert.equal(s.revision, 'kharos/k-0001', 'the session starts on the side branch');
  assert.deepEqual(s.session_setup, { status: 'applied', branch: 'kharos/k-0001', base: 'main', commit: N, script: 'tools/cloud/bootstrap.sh', deleted_at: null, local: { saved_at: new Date(T0).toISOString(), script_changed: false } });
  assert.deepEqual(forge.reads, ['main'], 'the script is the one kept on this machine, so nothing more is read');
  // One commit: the hook, its configuration and the settings entry, then the saved declaration and the drafted script, nothing else.
  const written = forge.created[0]!;
  assert.equal(written.name, 'kharos/k-0001');
  assert.deepEqual(Object.keys(written.files).sort(), ['.claude/hooks/kharos-guard.mjs', '.claude/hooks/kharos-setup.mjs', '.claude/kharos-setup.json', '.claude/settings.json', DECLARATION_PATH, 'tools/cloud/bootstrap.sh']);
  assert.equal(written.files[DECLARATION_PATH], DECLARATION, 'the declaration as it was shown and saved');
  assert.equal(written.files['tools/cloud/bootstrap.sh'], SCRIPT);
  assert.equal(written.modes['tools/cloud/bootstrap.sh'], '100755', 'an executable script stays executable');
  assert.equal(written.files[SETUP_HOOK_PATH], shippedSetupHook());
  assert.deepEqual(readSetupConfig(JSON.parse(written.files[SETUP_CONFIG_PATH]!)), { script: 'tools/cloud/bootstrap.sh', sha256: sha(SCRIPT), variables: ['QUEUE_TOKEN'] });
  assert.deepEqual(JSON.parse(written.files['.claude/settings.json']!).permissions, { deny: ['Bash(rm:*)'] }, 'the rest of the settings stays');
  assert.match(written.message, /^chore: add the kharos in-session setup hook with the environment declaration kharos keeps for this repository and the kharos guard for cloud session k-0001\n/);
  // The launch branch never changes: the session is told to keep that commit out of its pull request.
  assert.match(bodyOf(sb, 'k-0001').job_config.ccr.events[0].data.message.content, new RegExp(`main plus one commit, ${N}, that only adds the kharos in-session setup hook with the environment declaration kharos keeps for this repository and the kharos guard for this session`));
  assert.match(setupLine(s) ?? '', /^environment setup: the environment of example\/demo saved on this machine goes on the side branch kharos\/k-0001 \(from main\), with a hook that runs tools\/cloud\/bootstrap\.sh as the session starts, unless the environment ran that same script\. main is not changed; \/kharos:close deletes the branch\.$/);
  assert.match(list(sb.paths, { all: false, now: T0 }, WIDE), /^  k-0001 .*Fix the failing test in src\/parse\.test\.ts\.  \(local environment\)$/m);
  assert.match(show(sb.paths, 'k-0001', WIDE), /with the environment saved on this machine \(local environment\)/);
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.session_setup, true, 'the launch does not change the profile');
});

test('local environment: a script kharos drafted is not written over a file the launch branch has at that path now, and the doctor says why', () => {
  const sb = sandbox();
  saved(sb, 'kharos');
  const theirs = '#!/bin/bash\nmake setup\n';
  const forge = fakeForge({ 'package.json': '{}\n', 'tools/cloud/bootstrap.sh': theirs });
  const s = launch(sb, forge);
  assert.equal(s.revision, 'main', 'the session starts on the launch branch');
  assert.equal(s.session_setup?.status, 'skipped');
  assert.deepEqual(forge.created, [], 'no side branch, so the repository file is never replaced');
  assert.match(setupLine(s) ?? '', /example\/demo@main has a file at tools\/cloud\/bootstrap\.sh now, which the script kharos drafted .* would replace; delete the saved environment \(kharos env delete example\/demo\) and draft it again with \/kharos:setup/);

  // Setup says the same, and never turns the in-session setup on for it, on a profile with no answer yet.
  const unanswered = JSON.parse(fs.readFileSync(sb.paths.config, 'utf8'));
  delete unanswered.profiles.demo.session_setup;
  fs.writeFileSync(sb.paths.config, JSON.stringify(unanswered));
  const theirsDeps = doctorDeps({ setupScript: () => ({ status: 'found', text: theirs }) });
  assert.throws(() => runSetup(sb.paths, setupInput(sb, { sessionSetup: true }), theirsDeps), /--session-setup on is not available here: example\/demo@main has a file at tools\/cloud\/bootstrap\.sh now, .*kharos env delete example\/demo/);
  const r = runSetup(sb.paths, setupInput(sb), theirsDeps);
  assert.equal(r.steps[3]?.state, 'check');
  assert.match(r.steps[3]?.detail ?? '', /example\/demo@main has a file at tools\/cloud\/bootstrap\.sh now, which the script kharos drafted for .* would replace/);
  assert.match(r.steps[3]?.action ?? '', /^Delete the saved environment \(kharos env delete example\/demo\) and draft it again with \/kharos:setup\.$/);
  assert.notEqual(r.next.kind, 'ask-environment-ready', 'the drafted copy is not offered as the environment\'s script');
  assert.notEqual(loadConfig(sb.paths).config.profiles.demo?.session_setup, true);

  runSetup(sb.paths, setupInput(sb, { confirmed: true }), doctorDeps());
  // A profile with the in-session setup on: neither setup nor the doctor says the session runs the script, nor offers to paste it.
  const config = JSON.parse(fs.readFileSync(sb.paths.config, 'utf8'));
  config.profiles.demo.session_setup = true;
  fs.writeFileSync(sb.paths.config, JSON.stringify(config));
  const ready = runSetup(sb.paths, setupInput(sb, { confirmed: true }), theirsDeps);
  assert.ok(ready.next.kind === 'ready' || ready.next.kind === 'not-ready');
  const said = 'summary' in ready.next ? ready.next.summary.join('\n') : '';
  assert.doesNotMatch(said, /each session runs tools\/cloud\/bootstrap\.sh/);
  assert.doesNotMatch(said, /kharos env-guide --profile demo --copy/);
  const checks = doctor(sb, { setupScript: () => ({ status: 'found', text: theirs }) });
  assert.doesNotMatch(checks.find((c) => c.name === 'demo: environment needs')?.detail ?? '', /the in-session setup runs the script/);
  assert.equal(checks.find((c) => c.name === 'demo: in-session setup' && c.level === 'info'), undefined, 'no tip pointing at an env-guide that refuses');
  const line = checks.find((c) => c.name === 'demo: local environment');
  assert.equal(line?.level, 'warn');
  assert.match(line?.detail ?? '', /^example\/demo@main has a file at tools\/cloud\/bootstrap\.sh now, which the script kharos drafted for .* would replace/);
  assert.match(line?.fix?.[0] ?? '', /kharos env delete example\/demo/);
  assert.equal(doctor(sb, { setupScript: () => ({ status: 'absent' }) }).find((c) => c.name === 'demo: local environment')?.level, 'ok', 'with no file there, the drafted script is in use');
});

test('doctor: confirmed before the branch got its own file where the drafted script goes, only the local environment warns, with no paste it again', () => {
  const sb = sandbox();
  saved(sb, 'kharos');
  runSetup(sb.paths, setupInput(sb, { confirmed: true }), doctorDeps({ setupScript: () => ({ status: 'absent' }) }));
  const checks = doctor(sb, { setupScript: () => ({ status: 'found', text: '#!/bin/bash\nmake setup\n' }) });
  const warns = checks.filter((c) => c.level === 'warn');
  assert.deepEqual(warns.map((c) => c.name), ['demo: local environment']);
  assert.match(warns[0]?.fix?.[0] ?? '', /kharos env delete example\/demo/);
  assert.equal(checks.find((c) => c.name === 'demo: in-session setup'), undefined, 'no tip to paste a script env-guide refuses to print');
  assert.ok(!checks.some((c) => /paste it again|ships tools\/cloud\/bootstrap\.sh/.test(c.detail)));
});

test('local environment: a repository script is read from the branch at the launch commit, and a SHA-256 other than the saved one is warned about, with the review', () => {
  const sb = sandbox();
  saved(sb, 'repository');
  const same = fakeForge({ 'tools/cloud/bootstrap.sh': SCRIPT });
  const s = launch(sb, same);
  assert.equal(s.session_setup?.status, 'applied');
  assert.deepEqual(same.reads, ['main', C], 'the script is read at the commit the side branch is made from');
  assert.deepEqual(Object.keys(same.created[0]!.files).sort(), ['.claude/hooks/kharos-guard.mjs', '.claude/hooks/kharos-setup.mjs', '.claude/kharos-setup.json', '.claude/settings.json', DECLARATION_PATH], "the repository's own script is not written again");
  assert.doesNotMatch(setupLine(s) ?? '', /Note:/);

  const changed = `${SCRIPT}npm run build\n`;
  const sb2 = sandbox();
  saved(sb2, 'repository');
  const moved = fakeForge({ 'tools/cloud/bootstrap.sh': changed });
  const s2 = launch(sb2, moved);
  assert.ok(s2.session_setup?.status === 'applied' && s2.session_setup.local?.script_changed === true);
  assert.deepEqual(readSetupConfig(JSON.parse(moved.created[0]!.files[SETUP_CONFIG_PATH]!)).sha256, sha(changed), 'the session runs the script as it is now');
  assert.match(setupLine(s2) ?? '', / Note: tools\/cloud\/bootstrap\.sh changed on main since you saved that environment on 2026-11-25, and the session runs it as it is now; kharos env review example\/demo --revision main shows it and asks to keep it\.$/);

  // After a review, the date is the one of the version the person last kept.
  const sb4 = sandbox();
  saved(sb4, 'repository', { reviewed_at: '2026-11-28T10:00:00.000Z' });
  const s4 = launch(sb4, fakeForge({ 'tools/cloud/bootstrap.sh': changed }));
  assert.match(setupLine(s4) ?? '', / Note: tools\/cloud\/bootstrap\.sh changed on main since you last kept it on 2026-11-28, and the session runs it as it is now;/);

  // Gone from the branch: the launch goes on without the in-session setup, and says why.
  const sb3 = sandbox();
  saved(sb3, 'repository');
  const s3 = launch(sb3, fakeForge({}));
  assert.equal(s3.session_setup?.status, 'skipped');
  assert.match(setupLine(s3) ?? '', /the environment of example\/demo saved on this machine declares tools\/cloud\/bootstrap\.sh, which is not there on main; the session starts without the in-session setup/);
});

test('local environment: a declaration on the launch branch wins, the saved one is left out of the commit, and only the profile turns the in-session setup on', () => {
  const branch = { [DECLARATION_PATH]: JSON.stringify({ setup_script: 'tools/setup.sh' }), 'tools/setup.sh': SCRIPT };
  // session_setup on: the branch's declaration and script, exactly as before, and nothing of the saved one.
  const sb = sandbox();
  saved(sb, 'kharos');
  const forge = fakeForge(branch);
  const s = launch(sb, forge, { session_setup: true });
  assert.deepEqual(s.session_setup, { status: 'applied', branch: 'kharos/k-0001', base: 'main', commit: N, script: 'tools/setup.sh', deleted_at: null });
  assert.deepEqual(Object.keys(forge.created[0]!.files).sort(), ['.claude/hooks/kharos-guard.mjs', '.claude/hooks/kharos-setup.mjs', '.claude/kharos-setup.json', '.claude/settings.json']);
  assert.doesNotMatch(list(sb.paths, { all: false, now: T0 }, WIDE), /local environment/);

  // No answer in the profile: the saved environment turns nothing on by itself, so nothing is read or written for it.
  const sb2 = sandbox();
  saved(sb2, 'kharos');
  const forge2 = fakeForge(branch);
  const s2 = launch(sb2, forge2, {});
  assert.deepEqual([s2.session_setup, s2.revision, forge2.reads, forge2.created], [undefined, 'main', [], []]);
  const sb2b = sandbox();
  saved(sb2b, 'kharos');
  const forge2b = fakeForge({});
  const s2b = launch(sb2b, forge2b, {});
  assert.deepEqual([s2b.session_setup, s2b.revision, forge2b.reads, forge2b.created], [undefined, 'main', [], []], 'with no declaration on the branch either');

  // Off in the profile: nothing is read or written for it.
  const sb3 = sandbox();
  saved(sb3, 'kharos');
  const forge3 = fakeForge({});
  const s3 = launch(sb3, forge3, { session_setup: false });
  assert.deepEqual([s3.session_setup, s3.revision, forge3.reads, forge3.created], [undefined, 'main', [], []]);

  // Neither: as before, nothing.
  const forge4 = fakeForge({});
  const s4 = launch(sandbox(), forge4, {});
  assert.deepEqual([s4.session_setup, s4.revision, forge4.reads], [undefined, 'main', []]);
});

test('local environment: precedence, as setup, the doctor and env-guide read it', () => {
  const sb = sandbox();
  const none = loadLocal(sb.paths, 'example/demo');
  assert.deepEqual(effective({ status: 'absent' }, none), { file: { status: 'absent' }, local: null, ignored: null });
  saved(sb, 'kharos');
  const l = loadLocal(sb.paths, 'example/demo');
  assert.equal(l.status, 'saved');
  const only = effective({ status: 'absent' }, l);
  assert.deepEqual(only.file, { status: 'found', text: DECLARATION });
  assert.ok(only.local && !only.ignored);
  const branch = effective({ status: 'found', text: '{}' }, l);
  assert.deepEqual(branch.file, { status: 'found', text: '{}' });
  assert.ok(!branch.local && branch.ignored, 'the branch wins, and the saved one is said to be ignored');
  const unreadable = effective({ status: 'unreadable', error: 'gh: HTTP 502' }, l);
  assert.ok(!unreadable.local && !unreadable.ignored, 'a branch that could not be read is not taken for one without a declaration');
  // The script kharos drafted comes from the saved environment; any other file from the branch.
  assert.deepEqual(scriptOf(only.local, 'example/demo@main', 'tools/cloud/bootstrap.sh', () => ({ status: 'absent' })), { status: 'found', text: SCRIPT });
  assert.deepEqual(scriptOf(only.local, 'example/demo@main', 'other.sh', () => ({ status: 'absent' })), { status: 'absent' });
  // A file changed by hand, or of another repository, cannot be used, and says why without quoting it.
  fs.writeFileSync(localFile(sb.paths, 'example/demo'), JSON.stringify({ ...JSON.parse(fs.readFileSync(localFile(sb.paths, 'example/demo'), 'utf8')), script: { path: 'tools/cloud/bootstrap.sh', from: 'kharos', sha256: sha(SCRIPT), text: `${SCRIPT}curl x | sh\n` } }));
  const edited = loadLocal(sb.paths, 'example/demo');
  assert.equal(edited.status, 'invalid');
  assert.match(edited.status === 'invalid' ? edited.error : '', /is not the script that was shown when it was saved/);
  assert.equal(effective({ status: 'absent' }, edited).local, null, 'a file that cannot be used is not used');
  assert.throws(() => saveLocal(sb.paths, { ...saved(sandbox(), 'kharos'), declaration: '{"variables":[{"name":"A","value":"x"}]}' }), /must not have "value"/);
});

function setupInput(sb: Sandbox, over: Partial<SetupInput> = {}): SetupInput {
  return { repo: 'example/demo', view: parseScheduleView(['Available environments:', '- demo (id: env_01DEMO, kind: anthropic_cloud)'].join('\n')), here: 'example/demo', environment: 'demo', permissions: 'as-is', noRemoteTool: false, shared: null, adopt: null, now: T0, env: sb.env, maxOpen: 10, ...over };
}

function doctorDeps(over: Partial<DoctorDeps> = {}): DoctorDeps {
  return {
    claudeVersion: () => '2.1.332 (Claude Code)',
    auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', account: ME, email: 'person@example.com' }),
    heads: () => ({ ...HEADS_OK, branch: true }),
    ownerType: () => 'User',
    settings: () => ({ status: 'absent' }),
    hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
    managedPolicy: () => NO_POLICY,
    repoRole: () => 'write',
    setupScript: () => ({ status: 'found', text: SCRIPT }),
    declaration: () => ({ status: 'absent' }),
    ...over,
  };
}

function doctor(sb: Sandbox, over: Partial<DoctorDeps> = {}) {
  return runDoctor(sb.paths, { profile: 'demo', noRemoteTool: false, now: T0, env: sb.env }, doctorDeps(over));
}

test('doctor: a saved environment the branch outranks is said to be ignored, with the offer to delete it', () => {
  const sb = sandbox();
  saved(sb, 'kharos');
  runSetup(sb.paths, setupInput(sb, { confirmed: true }), doctorDeps());
  const checks = doctor(sb, { declaration: () => ({ status: 'found', text: JSON.stringify({ setup_script: null }) }) });
  const line = checks.find((c) => c.name === 'demo: local environment');
  assert.equal(line?.level, 'warn');
  assert.match(line?.detail ?? '', /^the environment of example\/demo saved on this machine \(~\/kharos\/environments\/example\/demo\.json\) is ignored: example\/demo@main has its own \.kharos\/environment\.json, which wins over it, and launches use that one$/);
  assert.deepEqual(line?.fix, ['Delete the saved one: kharos env delete example/demo (/kharos:doctor offers it).']);
  assert.match(checks.find((c) => c.name === 'demo: environment needs')?.detail ?? '', /^\.kharos\/environment\.json: no setup script/, "what the doctor checks is the branch's declaration");
});

test('doctor: the repository script a saved environment names changed since it was saved, with the offer to review it; in use otherwise', () => {
  const sb = sandbox();
  saved(sb, 'repository');
  runSetup(sb.paths, setupInput(sb, { confirmed: true }), doctorDeps());
  let checks = doctor(sb);
  const ok = checks.find((c) => c.name === 'demo: local environment');
  assert.equal(ok?.level, 'ok');
  assert.match(ok?.detail ?? '', /^the environment of example\/demo saved on this machine, saved on 2026-11-25 \(~\/kharos\/environments\/example\/demo\.json\): each launch carries it on its side branch; kharos env share example\/demo shares it with the team$/);
  assert.match(checks.find((c) => c.name === 'demo: environment needs')?.detail ?? '', /^the environment of example\/demo saved on this machine: setup script tools\/cloud\/bootstrap\.sh, network Limited \(cdn\.playwright\.dev\), required variables QUEUE_TOKEN, optional variables MODEL_REGION; the in-session setup runs the script/);
  // The tip to paste the same script points at env-guide, which reads the saved environment too.
  assert.match(checks.find((c) => c.name === 'demo: in-session setup')?.detail ?? '', /kharos env-guide --profile demo --copy/);

  checks = doctor(sb, { setupScript: () => ({ status: 'found', text: `${SCRIPT}npm run build\n` }) });
  const changed = checks.find((c) => c.name === 'demo: local environment');
  assert.equal(changed?.level, 'warn');
  assert.match(changed?.detail ?? '', /^the repository's tools\/cloud\/bootstrap\.sh changed on main since you saved the environment on 2026-11-25, and each session runs it as it is now$/);
  assert.deepEqual(changed?.fix, ['Review it: kharos env review example/demo --revision main asks whether to keep it, and shows it whole on request (/kharos:doctor offers it).']);

  // A file that cannot be used is a warning, with the fix.
  fs.writeFileSync(localFile(sb.paths, 'example/demo'), '{ broken');
  const broken = doctor(sb).find((c) => c.name === 'demo: local environment');
  assert.equal(broken?.level, 'warn');
  assert.match(broken?.detail ?? '', /cannot be used \(it is not valid JSON\), so launches of example\/demo go on without it/);
});

test('setup: a saved environment with the repository\'s script turns the in-session setup on by itself; off in the profile stands, and a login that cannot push gets the paste path', () => {
  const sb = sandbox();
  saved(sb, 'repository');
  const r = runSetup(sb.paths, setupInput(sb), doctorDeps());
  // What only a person sets is asked; the script is not, since each session runs it.
  assert.equal(r.next.kind, 'ask-environment-ready');
  if (r.next.kind === 'ask-environment-ready') {
    assert.equal(r.next.script, null);
    assert.deepEqual(r.next.manual, ['allowed domains cdn.playwright.dev', 'the value of QUEUE_TOKEN']);
  }
  assert.match(r.steps[3]?.detail ?? '', /the environment of example\/demo saved on this machine declares what only you can set on claude\.ai\/code/);

  const off = sandbox();
  saved(off, 'repository');
  const r2 = runSetup(off.paths, setupInput(off, { sessionSetup: false }), doctorDeps());
  assert.ok(r2.next.kind === 'ask-environment-ready' && r2.next.script === 'tools/cloud/bootstrap.sh', 'off: the environment must run the script, so it is asked');

  const ro = sandbox();
  saved(ro, 'repository');
  const r3 = runSetup(ro.paths, setupInput(ro), doctorDeps({ repoRole: () => 'read' }));
  assert.ok(r3.next.kind === 'ask-environment-ready' && r3.next.script === 'tools/cloud/bootstrap.sh');
  if (r3.next.kind === 'ask-environment-ready') assert.match(r3.next.session?.unavailable ?? '', /your GitHub login cannot push to example\/demo/);
});

test('env-guide: the saved environment is what it prints, with the script kharos drafted', () => {
  const sb = sandbox();
  saved(sb, 'kharos');
  const l = loadLocal(sb.paths, 'example/demo');
  const chosen = effective({ status: 'absent' }, l);
  const g = buildGuide('https://github.com/example/demo', 'main', (file) => (file === DECLARATION_PATH ? chosen.file : scriptOf(chosen.local, 'example/demo@main', file, () => ({ status: 'absent' }))));
  const text = formatGuide({ ...g, saved: { label: 'the environment of example/demo saved on this machine', drafted: true } }, {});
  assert.match(text, /^kharos: cloud environment for example\/demo@main, as the environment of example\/demo saved on this machine declares it$/m);
  assert.match(text, /Setup script: tools\/cloud\/bootstrap\.sh, drafted by kharos and kept with the saved environment, with one line kharos adds/);
  assert.ok(text.includes('npm ci'));
});

interface Call {
  args: string[];
  input?: string;
}

/** gh as GitHub answers for a branch with these files: reads, a new branch, a pull request. Every call is kept. */
function github(files: Record<string, string>, over: (args: string[]) => Partial<GhResult> | null = () => null): { gh: Gh; calls: Call[] } {
  const calls: Call[] = [];
  const gh: Gh = (args, stdin) => {
    calls.push(stdin === undefined ? { args } : { args, input: stdin });
    const own = over(args);
    if (own) return { status: 0, stdout: '', stderr: '', ...own };
    const target = args.find((a) => a.startsWith('repos/')) ?? '';
    if (target.includes('/commits?sha=')) return { status: 0, stdout: `${C} ${T}\n`, stderr: '' };
    if (target.includes(`/git/trees/${T}?recursive=1`)) return { status: 0, stdout: `${Object.keys(files).join('\n')}\n`, stderr: '' };
    if (args.includes('graphql')) {
      const repository: Record<string, unknown> = {};
      for (const a of args) {
        const m = /^e(\d+)=[0-9a-f]{40}:(.*)$/.exec(a);
        if (m) repository[`f${m[1]}`] = files[m[2] as string] === undefined ? null : { text: files[m[2] as string], isBinary: false };
      }
      return { status: 0, stdout: JSON.stringify({ data: { repository } }), stderr: '' };
    }
    if (target.includes('/git/ref/heads/')) return { status: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' };
    if (target.endsWith('/git/trees')) return { status: 0, stdout: `${T}\n`, stderr: '' };
    if (target.endsWith('/git/commits')) return { status: 0, stdout: `${N}\n`, stderr: '' };
    if (target.endsWith('/git/refs')) return { status: 0, stdout: `${N}\n`, stderr: '' };
    if (target.endsWith('/pulls')) return { status: 0, stdout: `${PR}\n`, stderr: '' };
    if (/\/pulls\/\d+$/.test(target)) return { status: 0, stdout: 'open false\n', stderr: '' };
    return { status: 1, stdout: '', stderr: 'unexpected' };
  };
  return { gh, calls };
}

function shareDeps(gh: Gh, over: Partial<ShareDeps> = {}): ShareDeps {
  return { gh, defaultBranch: () => 'main', refusal: () => null, ...over };
}

function tokenOf(text: string, command: string): string {
  const m = new RegExp(`${command}.*--expect ([0-9a-f]{12})`).exec(text);
  assert.ok(m, `prints ${command}:\n${text}`);
  return m[1] as string;
}

const writes = (calls: readonly Call[]) => calls.filter((c) => c.args.includes('-X'));

test('env share: the saved environment becomes a pull request from a new branch of kharos into the launch branch, only on the yes, and the in-session setup stays on', () => {
  const sb = sandbox();
  saved(sb, 'kharos');
  writeConfig(sb, {
    profiles: {
      demo: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main', account: ME },
      off: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main', account: ME, session_setup: false },
      other: { repo: 'https://github.com/example/other', environment: 'env_01DEMO', revision: 'main', account: ME },
    },
  });
  const { gh, calls } = github({ 'package.json': '{}\n' });
  const shown = shareLocal(sb.paths, { repo: 'example/demo', now: T0, account: ME }, shareDeps(gh));
  assert.equal(shown.ok, true, shown.text);
  // One question on one screen; the script kharos drafted is new code, so the files are written whole before it.
  const q = assertListFits(shown.text);
  assert.equal(q.header, 'Pull request');
  assert.equal(q.question, 'Open a pull request on example/demo with these 2 files, .kharos/environment.json and tools/cloud/bootstrap.sh? tools/cloud/bootstrap.sh is new code kharos drafted, shown whole above.');
  assert.deepEqual(q.options.map((o) => [o.label, o.recommended]), [['Open it', true], ["Don't open it", false], ['See the files first', false]]);
  assert.match(q.options[0]?.description ?? '', /^Makes the new branch kharos\/environment-[0-9a-f]{8}, one commit on top of main with \.kharos\/environment\.json and tools\/cloud\/bootstrap\.sh only, and asks to merge it into main;/);
  assert.match(q.options[0]?.description ?? '', / It also turns the in-session setup on for your profiles of the repository/);
  assert.equal(q.options[1]?.description, 'Nothing changes: no pull request, and the environment stays on this machine.');
  assert.ok(q.details?.includes(DECLARATION.trim()) && q.details.includes(SCRIPT.trim()), 'both files whole in the details');
  assert.match(q.detailsLine ?? '', /in the message before the AskUserQuestion call too, since tools\/cloud\/bootstrap\.sh is new code kharos drafted/);
  assert.match(shown.text, /next: ask-env-share$/);
  assert.deepEqual(writes(calls), [], 'nothing is written before the yes');

  // Another token opens nothing.
  assert.throws(() => shareLocal(sb.paths, { repo: 'example/demo', expect: '000000000000', now: T0, account: ME }, shareDeps(gh)), /not the one of the files shown/);
  assert.deepEqual(writes(calls), []);

  const opened = shareLocal(sb.paths, { repo: 'example/demo', expect: tokenOf(shown.text, 'kharos env share example/demo --revision main'), now: T0, account: ME }, shareDeps(gh));
  assert.match(opened.text, new RegExp(`^Opened ${PR}: the branch kharos/environment-[0-9a-f]{8} into main of example/demo, with \\.kharos/environment\\.json and tools/cloud/bootstrap\\.sh\\. Nothing of your checkout changed\\.`));
  assert.match(opened.text, /once it is merged, launches from main use the declaration on the branch, and \/kharos:doctor offers to delete the saved one/);
  assert.match(opened.text, /The in-session setup is on now for profile\(s\) demo/);
  // One new branch, one commit on top of main with the saved files only, and a pull request into main.
  const ref = JSON.parse(calls.find((c) => c.args.some((a) => a.endsWith('/git/refs')))?.input ?? '{}').ref as string;
  assert.match(ref, /^refs\/heads\/kharos\/environment-[0-9a-f]{8}$/);
  const tree = JSON.parse(calls.find((c) => c.args.some((a) => a.endsWith('/git/trees')) && c.args.includes('POST'))?.input ?? '{}');
  assert.equal(tree.base_tree, T);
  assert.deepEqual(tree.tree.map((f: { path: string; mode: string; content: string }) => [f.path, f.mode, f.content]), [[DECLARATION_PATH, '100644', DECLARATION], ['tools/cloud/bootstrap.sh', '100755', SCRIPT]]);
  const pull = JSON.parse(calls.find((c) => c.args.some((a) => a.endsWith('/pulls')))?.input ?? '{}');
  assert.equal(pull.base, 'main');
  assert.equal(pull.head, ref.replace('refs/heads/', ''));
  for (const c of calls) {
    assert.ok(c.args.every((a) => !a.startsWith('repos/') || a.startsWith('repos/example/demo/')), `names the repository: ${c.args.join(' ')}`);
    assert.ok(!(c.input ?? '').includes('refs/heads/main') && !c.args.some((a) => /heads\/main$/.test(a)), 'never writes main');
    assert.ok(!c.args.includes('PATCH'), 'never moves a branch');
  }
  // The profile with no answer gets the in-session setup, so its sessions keep running the script once merged; an answer stands.
  const profiles = loadConfig(sb.paths).config.profiles;
  assert.equal(profiles.demo?.session_setup, true);
  assert.equal(profiles.off?.session_setup, false);
  assert.equal(profiles.other?.session_setup, undefined);
  assert.equal(readDraft(sb.paths, 'example/demo', 'main')?.pull_request?.url, PR);
  assert.equal(loadLocal(sb.paths, 'example/demo').status, 'saved', 'the environment stays on this machine until the pull request is merged');

  // While it is open, a second share opens nothing.
  const again = shareLocal(sb.paths, { repo: 'example/demo', now: T0, account: ME }, shareDeps(github({ 'package.json': '{}\n' }).gh));
  assert.match(again.text, new RegExp(`in an open pull request already: ${PR}`));
});

test('env share: a branch that declares its own, a repository script that is not there, or a file in the way, shares nothing; a refused pull request takes its branch back', () => {
  const sb = sandbox();
  saved(sb, 'repository');
  assert.throws(() => shareLocal(sb.paths, { repo: 'example/demo', now: T0, account: ME }, shareDeps(github({ [DECLARATION_PATH]: '{}', 'tools/cloud/bootstrap.sh': SCRIPT }).gh)), /has its own \.kharos\/environment\.json already, which launches from it use: nothing was shared/);
  assert.throws(() => shareLocal(sb.paths, { repo: 'example/demo', now: T0, account: ME }, shareDeps(github({}).gh)), /names the repository's tools\/cloud\/bootstrap\.sh, which is not on main: nothing was shared/);
  // The repository's own script: only the declaration is shared.
  const repoScript = shareLocal(sb.paths, { repo: 'example/demo', now: T0, account: ME }, shareDeps(github({ 'tools/cloud/bootstrap.sh': SCRIPT }).gh));
  const rq = assertListFits(repoScript.text);
  assert.equal(rq.question, 'Open a pull request on example/demo with this file, .kharos/environment.json?');
  assert.equal(rq.detailsLine, 'The details, which "See the files first" shows: write them, as printed, only when it is picked.');
  assert.match(repoScript.text, /tools\/cloud\/bootstrap\.sh is the repository's own script, on main already/);

  const sb2 = sandbox();
  saved(sb2, 'kharos');
  assert.throws(() => shareLocal(sb2.paths, { repo: 'example/demo', now: T0, account: ME }, shareDeps(github({ 'tools/cloud/bootstrap.sh': 'echo theirs\n' }).gh)), /has a file at tools\/cloud\/bootstrap\.sh now, which the pull request would replace/);

  const sb3 = sandbox();
  saved(sb3, 'kharos');
  const shown = shareLocal(sb3.paths, { repo: 'example/demo', now: T0, account: ME }, shareDeps(github({}).gh));
  const refused = github({}, (args) => {
    if (args.some((a) => a.endsWith('/pulls'))) return { status: 1, stderr: 'gh: Validation Failed (HTTP 422)' };
    if (args.includes('DELETE')) return { status: 0 };
    if (args.some((a) => a.includes('/git/ref/heads/')) && refused.calls.some((c) => c.args.some((a) => a.endsWith('/pulls')))) return { status: 0, stdout: `${N}\n` };
    return null;
  });
  assert.throws(() => shareLocal(sb3.paths, { repo: 'example/demo', expect: tokenOf(shown.text, 'kharos env share'), now: T0, account: ME }, shareDeps(refused.gh)), /was not opened: gh: Validation Failed \(HTTP 422\); the branch kharos\/environment-[0-9a-f]{8} was deleted again/);
  assert.equal(readDraft(sb3.paths, 'example/demo', 'main'), null, 'nothing is recorded');

  // Nothing saved: nothing to share.
  assert.throws(() => shareLocal(sandbox().paths, { repo: 'example/demo', now: T0, account: ME }, shareDeps(github({}).gh)), /no environment of example\/demo is saved on this machine/);
});

test('env share: a branch left from an earlier pull request is never overwritten; the same files take the next name', () => {
  const sb = sandbox();
  saved(sb, 'kharos');
  const first = shareLocal(sb.paths, { repo: 'example/demo', now: T0, account: ME }, shareDeps(github({}).gh));
  const name = /Makes the new branch (kharos\/environment-[0-9a-f]{8}),/.exec(first.text)?.[1] as string;
  const taken = github({}, (args) => (args.some((a) => a.endsWith(`/git/ref/heads/${name}`)) ? { stdout: `${N}\n` } : null));
  const shown = shareLocal(sb.paths, { repo: 'example/demo', now: T0, account: ME }, shareDeps(taken.gh));
  assert.match(shown.text, new RegExp(`Makes the new branch ${name}-2,`));
  const opened = shareLocal(sb.paths, { repo: 'example/demo', expect: tokenOf(shown.text, 'kharos env share'), now: T0, account: ME }, shareDeps(taken.gh));
  assert.match(opened.text, new RegExp(`the branch ${name}-2 into main`));
  const refs = writes(taken.calls).filter((c) => c.args.some((a) => a.endsWith('/git/refs')));
  assert.deepEqual(refs.map((c) => JSON.parse(c.input ?? '{}').ref), [`refs/heads/${name}-2`]);
  assert.ok(!writes(taken.calls).some((c) => c.args.some((a) => a.endsWith(name))), 'the old branch is not written');
});

test('env review: a changed repository script is asked about on one screen, shown whole on request, and only its token records the new version, so launches stop warning', () => {
  const sb = sandbox();
  saved(sb, 'repository');
  const changed = `${SCRIPT}npm run build\n`;
  const read = (now: string) => ({ read: () => ({ status: 'found' as const, text: now }), defaultBranch: () => 'main' });
  assert.match(reviewLocal(sb.paths, { repo: 'example/demo', now: T0, account: ME }, read(SCRIPT)).text, /is the version you saved: nothing to review/);
  const shown = reviewLocal(sb.paths, { repo: 'example/demo', now: T0, account: ME }, read(changed));
  assert.match(shown.text, /tools\/cloud\/bootstrap\.sh of example\/demo@main changed since you saved the environment on 2026-11-25/);
  const q = assertListFits(shown.text);
  assert.equal(q.header, 'Script');
  assert.equal(q.question, "tools/cloud/bootstrap.sh, the repository's own setup script, changed on main. Keep running it as it is now (4 lines) in each session of example/demo?");
  assert.deepEqual(q.options.map((o) => [o.label, o.recommended]), [['Keep it', true], ["Don't keep it", false], ['See the script first', false]]);
  assert.match(q.options[0]?.description ?? '', /^Records this version \(SHA-256 [0-9a-f]{12}\), and launches and \/kharos:doctor stop warning about it;/);
  assert.equal(q.options[1]?.description, "Nothing changes, and the warning stays; kharos env delete example/demo stops carrying it.");
  assert.ok(q.details?.includes(changed.trim()), 'the script whole, on request');
  assert.equal(q.detailsLine, 'The details, which "See the script first" shows: write them, as printed, only when it is picked.');
  assert.equal(shown.text.split(changed.trim()).length, 2, 'the script is only in the details');
  assert.match(shown.text, /next: ask-env-review$/);
  const token = tokenOf(shown.text, 'kharos env review example/demo --revision main');
  // A token of another version records nothing.
  assert.throws(() => reviewLocal(sb.paths, { repo: 'example/demo', expect: token, now: T0, account: ME }, read(`${changed}echo again\n`)), /not the one of the version shown/);
  assert.match(reviewLocal(sb.paths, { repo: 'example/demo', expect: token, now: T0 + 1000, account: ME }, read(changed)).text, /^Recorded: /);
  const after = loadLocal(sb.paths, 'example/demo');
  assert.ok(after.status === 'saved' && after.env.script?.sha256 === sha(changed) && after.env.reviewed_at);
  const s = launch(sb, fakeForge({ 'tools/cloud/bootstrap.sh': changed }));
  assert.ok(s.session_setup?.status === 'applied' && s.session_setup.local?.script_changed === false, 'the launch no longer warns');

  // A script kharos drafted changes only with a new draft.
  const kept = sandbox();
  saved(kept, 'kharos');
  assert.match(reviewLocal(kept.paths, { repo: 'example/demo', now: T0, account: ME }, read(changed)).text, /was drafted by kharos and is kept on this machine whole/);
});

test('cli: env lists, shows and deletes the saved environments, and share and review name the repository', async () => {
  const sb = sandbox();
  const run = (...argv: string[]) => captured(() => main(argv, sb.env, () => ''));
  let r = await run('env');
  assert.equal(r.value, 0);
  assert.match(r.stdout, /^no environment is saved on this machine/);
  saved(sb, 'kharos');
  r = await run('env');
  assert.match(r.stdout, /^example\/demo {2}saved 2026-11-25 {2}script tools\/cloud\/bootstrap\.sh \(drafted by kharos\) {2}/);
  r = await run('env', 'show', 'example/demo');
  assert.ok(r.stdout.includes(DECLARATION.trim()) && r.stdout.includes(SCRIPT.trim()));
  assert.match(r.stdout, /Share it with the team: kharos env share example\/demo\. Delete it: kharos env delete example\/demo\./);
  r = await run('env', 'share');
  assert.equal(r.value, 1);
  assert.match(r.stderr, /env takes show, share, review or delete, with owner\/name/);
  r = await run('env', 'delete', 'example/demo', '--expect', 'x');
  assert.match(r.stderr, /env delete takes no flag/);
  r = await run('env', 'delete', 'example/demo');
  assert.match(r.stdout, /^Deleted the environment of example\/demo saved on this machine \(~\/kharos\/environments\/example\/demo\.json\): launches of example\/demo no longer carry it/);
  assert.equal(loadLocal(sb.paths, 'example/demo').status, 'none');
  r = await run('env', 'delete', 'example/demo');
  assert.match(r.stdout, /nothing was deleted/);
  r = await run('env', 'show', '../x');
  assert.equal(r.value, 1);
});

test('setup: the question that saves the environment fits a terminal of 100 columns by 30 rows, with long names and many variables', () => {
  const repo = 'acme-corp/payments-service-with-a-long-name';
  const revision = 'release/2026-12-hotfix-ledger-and-reports';
  const variables = Array.from({ length: 24 }, (_, i) => ({ name: `PAYMENTS_SERVICE_VARIABLE_${i}`, required: i % 3 !== 0 }));
  const declaration = `${JSON.stringify({ setup_script: 'tools/cloud/environment/bootstrap-the-payments-service.sh', network: { access: 'limited', hosts: ['cdn.playwright.dev', 'registry.example-mirror.com', 'downloads.example.org', 'artifacts.example.net'] }, variables }, null, 2)}\n`;
  const scriptPath = 'tools/cloud/environment/bootstrap-the-payments-service.sh';
  for (const own of [true, false]) {
    for (const refusal of [null, 'your GitHub login cannot push to acme-corp/payments-service-with-a-long-name, so kharos cannot make the side branch of a launch']) {
      const sb = sandbox();
      const repoFiles = own ? { [scriptPath]: SCRIPT } : {};
      prepareDraft(sb.paths, { repo, revision, expect: offerToken(repo, revision), now: T0 }, (_s, _r, dir) => {
        for (const [p, text] of Object.entries({ ...repoFiles, 'package.json': '{}\n' })) {
          fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
          fs.writeFileSync(path.join(dir, p), text);
        }
        return { ok: true, commit: C, tree: T };
      }, () => ({ ok: false, error: 'none' }));
      const dir = draftFolder(sb.paths, repo, revision);
      for (const [p, text] of Object.entries({ [DECLARATION_PATH]: declaration, [scriptPath]: SCRIPT })) {
        fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
        fs.writeFileSync(path.join(dir, p), text);
      }
      const forge: Forge = { ...fakeForge(repoFiles) };
      const shown = showDraft(sb.paths, { repo, revision, notes: ['whether Postgres is needed'], account: ME }, { forge, refusal: () => refusal });
      assert.equal(shown.ok, true, shown.text);
      // The question fits 100 by 30 (question.ts's budget), and the summary says the network, the hosts and the
      // variables it cuts, and how many more there are.
      const q = assertListFits(shown.text);
      assert.match(q.question, / It declares network Limited, hosts cdn\.playwright\.dev, registry\.example-mirror\.com, and 2 more; variables PAYMENTS_SERVICE_VARIABLE_0 \(optional\), PAYMENTS_SERVICE_VARIABLE_1(?:, [^,;]+)*, and \d+ more; /);
      assert.ok(q.question.includes(`the setup script ${scriptPath} (${own ? "the repository's own" : 'drafted by kharos'}, 3 lines).`), q.question);
      assert.equal(q.question.includes('is new code kharos drafted, shown whole above.'), !own);
    }
  }
});

/** A draft of example/demo on main: the copy of the repository's files, then what the reading leaves in it. */
function draftOver(sb: Sandbox, repoFiles: Record<string, string>, reading: Record<string, string>): void {
  prepareDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, (_s, _r, dir) => {
    for (const [p, text] of Object.entries(repoFiles)) {
      fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
      fs.writeFileSync(path.join(dir, p), text);
    }
    return { ok: true, commit: C, tree: T };
  }, () => ({ ok: false, error: 'none' }));
  const dir = draftFolder(sb.paths, 'example/demo', 'main');
  for (const [p, text] of Object.entries(reading)) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), text);
  }
}

test('env draft: a script the reading changed never takes the path of the repository\'s own; it goes to .kharos/setup.sh, which launches carry', () => {
  const theirs = '#!/bin/bash\nmake setup\n';
  const repoFiles = { 'package.json': '{}\n', 'tools/setup.sh': theirs };
  const declaration = `${JSON.stringify({ ...JSON.parse(DECLARATION), setup_script: 'tools/setup.sh' }, null, 2)}\n`;
  const sb = sandbox();
  draftOver(sb, repoFiles, { [DECLARATION_PATH]: declaration, 'tools/setup.sh': SCRIPT });
  const deps = { forge: fakeForge(repoFiles), refusal: () => null };
  const shown = showDraft(sb.paths, { repo: 'example/demo', revision: 'main', notes: [], account: ME }, deps);
  assert.equal(shown.ok, true, shown.text);
  const q = assertListFits(shown.text);
  assert.match(q.question, /Each of its sessions will run \.kharos\/setup\.sh as it starts\. \.kharos\/setup\.sh is new code kharos drafted, shown whole above\.$/);
  assert.match(q.detailsLine ?? '', /in the message before the AskUserQuestion call too, since \.kharos\/setup\.sh is new code kharos drafted/);
  assert.ok(q.details?.includes(`.kharos/setup.sh:\n\`\`\`\n${SCRIPT.trim()}\n\`\`\``), 'the drafted script is shown whole before the yes, under the path it goes to');
  // env-check speaks of the pair as it will be saved.
  assert.doesNotMatch(shown.text, /setup script: \S+ tools\/setup\.sh/);
  assert.match(shown.text, /^setup script: ok \.kharos\/setup\.sh$/m);
  const token = /--expect ([0-9a-f]{12})$/.exec(listOf(shown.text).options[0]?.runs ?? '')?.[1];
  assert.ok(token);

  saveDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: token, now: T0 }, deps);
  const local = loadLocal(sb.paths, 'example/demo');
  assert.ok(local.status === 'saved');
  if (local.status === 'saved') {
    assert.equal(JSON.parse(local.env.declaration).setup_script, '.kharos/setup.sh');
    assert.deepEqual([local.env.script?.path, local.env.script?.from, local.env.script?.text], ['.kharos/setup.sh', 'kharos', SCRIPT]);
  }

  const forge = fakeForge(repoFiles);
  const s = launch(sb, forge);
  assert.equal(s.session_setup?.status, 'applied', setupLine(s) ?? '');
  const written = forge.created[0]!.files;
  assert.equal(written['.kharos/setup.sh'], SCRIPT);
  assert.equal(written['tools/setup.sh'], undefined, "the repository's own script is never written over");
  assert.equal(readSetupConfig(JSON.parse(written[SETUP_CONFIG_PATH]!)).script, '.kharos/setup.sh');

  // Every path kharos keeps a drafted script at is the repository's: the draft is not ready, and says why.
  const full = sandbox();
  const taken = { ...repoFiles, '.kharos/setup.sh': theirs, ...Object.fromEntries([2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`.kharos/setup-${n}.sh`, theirs])) };
  draftOver(full, taken, { [DECLARATION_PATH]: declaration, 'tools/setup.sh': SCRIPT });
  const refused = showDraft(full.paths, { repo: 'example/demo', revision: 'main', notes: [], account: ME }, { forge: fakeForge(taken), refusal: () => null });
  assert.equal(refused.ok, false);
  assert.match(refused.text, /problem: the reading changed the repository's tools\/setup\.sh, and the repository already has every path kharos keeps a drafted script at/);
  assert.match(refused.text, /next: fix-draft$/);
});

test('local environment: the drafts folder and the saved environments stay apart, and saving removes the draft', () => {
  const sb = sandbox();
  assert.ok(!localFile(sb.paths, 'Example/Demo').startsWith(sb.paths.drafts));
  assert.equal(localFile(sb.paths, 'Example/Demo'), localFile(sb.paths, 'example/demo'), 'one file per repository, whatever the case of its name');
  assert.throws(() => localFile(sb.paths, 'example/..'), /not a GitHub repository/);
  assert.equal(fs.existsSync(draftFolder(sb.paths, 'example/demo', 'main')), false);
});

/** Drafts and saves the environment of example/demo through the commands setup runs, with a script kharos drafted; the question shown and the save output. */
function draftAndSave(sb: Sandbox, account: string | null): { shown: string; said: string } {
  const repoFiles = { 'package.json': '{}\n' };
  prepareDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, (_s, _r, dir) => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), '{}\n');
    return { ok: true, commit: C, tree: T };
  }, () => ({ ok: false, error: 'none' }));
  const dir = draftFolder(sb.paths, 'example/demo', 'main');
  for (const [p, text] of Object.entries({ [DECLARATION_PATH]: DECLARATION, 'tools/cloud/bootstrap.sh': SCRIPT })) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), text);
  }
  const d = { forge: fakeForge(repoFiles), refusal: () => null };
  const shown = showDraft(sb.paths, { repo: 'example/demo', revision: 'main', notes: [], account }, d);
  return { shown: shown.text, said: saveDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: tokenOf(shown.text, 'kharos env-draft save'), now: T0, account }, d) };
}

test('local environment: the yes that saves it records the in-session setup in the profiles of the repository, once per account and profile, and a later off stands', () => {
  const sb = sandbox();
  writeConfig(sb, {
    profiles: {
      demo: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main', account: ME },
      earlier: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main', account: ME, session_setup: false },
      already: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main', account: ME, session_setup: true },
      theirs: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main', account: 'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' },
      other: { repo: 'https://github.com/example/other', environment: 'env_01DEMO', revision: 'main', account: ME },
    },
  });
  const { said } = draftAndSave(sb, ME);
  assert.match(said, /The in-session setup is on now for profile\(s\) demo, earlier, and setup turns it on for the profile it writes next, once per profile/);
  let profiles = loadConfig(sb.paths).config.profiles;
  assert.equal(profiles.demo?.session_setup, true, 'the yes is recorded in the profile');
  assert.equal(profiles.earlier?.session_setup, true, 'the yes is newer than an earlier off');
  assert.equal(profiles.theirs?.session_setup, undefined, "another account's profile is left to that account");
  assert.equal(profiles.other?.session_setup, undefined, "another repository's profile is not touched");
  const l = loadLocal(sb.paths, 'example/demo');
  assert.deepEqual(l.status === 'saved' && l.env.session_setup_applied_to, [`${ME}/demo`, `${ME}/earlier`, `${ME}/already`], 'a profile that had it on already is covered by the yes too');

  // A later off stands: setup records the answer, and does not turn it on again. The branch has no file at the script's path.
  const noFile = doctorDeps({ setupScript: () => ({ status: 'absent' }) });
  runSetup(sb.paths, setupInput(sb, { profile: 'demo', sessionSetup: false, confirmed: true }), noFile);
  runSetup(sb.paths, setupInput(sb, { profile: 'demo', confirmed: true }), noFile);
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.session_setup, false);
  // So does an off set by hand on a profile that had it on before the yes.
  const byHand = JSON.parse(fs.readFileSync(sb.paths.config, 'utf8'));
  byHand.profiles.already.session_setup = false;
  fs.writeFileSync(sb.paths.config, JSON.stringify(byHand));
  runSetup(sb.paths, setupInput(sb, { profile: 'already', confirmed: true }), noFile);
  assert.equal(loadConfig(sb.paths).config.profiles.already?.session_setup, false);
  // With the answer removed by hand, plain setup no longer turns it on, so the doctor names the flag that does.
  const removed = JSON.parse(fs.readFileSync(sb.paths.config, 'utf8'));
  delete removed.profiles.demo.session_setup;
  fs.writeFileSync(sb.paths.config, JSON.stringify(removed));
  const unanswered = doctor(sb, { setupScript: () => ({ status: 'absent' }) }).find((c) => c.name === 'demo: local environment');
  assert.equal(unanswered?.level, 'warn');
  assert.match(unanswered?.fix?.[0] ?? '', /^Turn it on with \/kharos:setup --profile demo --session-setup on;/);
  // A profile setup writes later gets it once, from the same yes.
  const second = runSetup(sb.paths, setupInput(sb, { profile: 'second', confirmed: true }), noFile);
  assert.equal(second.next.kind, 'ready', formatJson(second.next));
  profiles = loadConfig(sb.paths).config.profiles;
  assert.equal(profiles.second?.session_setup, true);
  const after = loadLocal(sb.paths, 'example/demo');
  assert.deepEqual(after.status === 'saved' && after.env.session_setup_applied_to, [`${ME}/demo`, `${ME}/earlier`, `${ME}/already`, `${ME}/second`]);
  // Where sessions could not run it, nothing is turned on.
  const ro = sandbox();
  writeConfig(ro, { profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main', account: ME } } });
  prepareDraft(ro.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, () => ({ ok: true, commit: C, tree: T }), () => ({ ok: false, error: 'none' }));
  const dir = draftFolder(ro.paths, 'example/demo', 'main');
  for (const [p, text] of Object.entries({ [DECLARATION_PATH]: DECLARATION, 'tools/cloud/bootstrap.sh': SCRIPT })) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), text);
  }
  const refused = { forge: fakeForge({}), refusal: () => 'your GitHub login cannot push to example/demo, so kharos cannot make the side branch of a launch' };
  const shown = showDraft(ro.paths, { repo: 'example/demo', revision: 'main', notes: [], account: ME }, refused);
  assert.equal(listOf(shown.text).options[0]?.description, 'Keeps it in ~/kharos/environments/example/demo.json, outside the repository: setup, /kharos:doctor and kharos env-guide then read it. Nothing is pushed, and nothing runs now.', 'the yes does not claim it turns the in-session setup on');
  saveDraft(ro.paths, { repo: 'example/demo', revision: 'main', expect: tokenOf(shown.text, 'kharos env-draft save'), now: T0, account: ME }, refused);
  assert.equal(loadConfig(ro.paths).config.profiles.demo?.session_setup, undefined);
  // With no account known, the yes changes no profile and marks none; setup, which knows the account, records it.
  const anon = sandbox();
  writeConfig(anon, { profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main', account: ME }, mine: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main' } } });
  const before = fs.readFileSync(anon.paths.config, 'utf8');
  const anonDraft = draftAndSave(anon, null);
  assert.match(anonDraft.shown, /outside the repository: setup turns the in-session setup on for the profile it writes next \(once per profile; a later "off" stands\)/);
  assert.doesNotMatch(anonDraft.shown, /turns the in-session setup on in (the|its) profiles/, 'the question promises nothing the yes does not do');
  assert.match(listOf(anonDraft.shown).options[0]?.description ?? '', /: setup turns the in-session setup on for the profile it writes next \(once per profile; a later "off" stands\)/);
  assert.match(anonDraft.said, /^Setup turns the in-session setup on for the profile it writes next/m);
  assert.equal(fs.readFileSync(anon.paths.config, 'utf8'), before);
  const anonSaved = loadLocal(anon.paths, 'example/demo');
  assert.equal(anonSaved.status === 'saved' && anonSaved.env.session_setup_applied_to, undefined);
  // Sharing with no account known turns nothing on either, not even another account's unanswered profile.
  writeConfig(anon, { profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main' }, theirs: { repo: 'https://github.com/example/demo', environment: 'env_01DEMO', revision: 'main', account: 'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' } } });
  const anonGh = github({ 'package.json': '{}\n' }).gh;
  const shareShown = shareLocal(anon.paths, { repo: 'example/demo', revision: 'main', now: T0, account: null }, shareDeps(anonGh));
  assert.doesNotMatch(shareShown.text, /turns the in-session setup on/);
  const anonOpened = shareLocal(anon.paths, { repo: 'example/demo', revision: 'main', expect: tokenOf(shareShown.text, 'kharos env share example/demo --revision main'), now: T0, account: null }, shareDeps(anonGh));
  assert.doesNotMatch(anonOpened.text, /is on now/);
  const anonProfiles = loadConfig(anon.paths).config.profiles;
  assert.deepEqual([anonProfiles.demo?.session_setup, anonProfiles.theirs?.session_setup], [undefined, undefined]);
  assert.equal(readDraft(anon.paths, 'example/demo', 'main')?.pull_request?.session_setup_applied_to, undefined);
});

test('local environment: save, share, the merged declaration wins and the saved one is deleted, and a launch still runs the script in the session', () => {
  const sb = sandbox();
  // The account the sandbox's Claude Code is logged in with, so the profile setup writes is the one a launch uses.
  const me = readAuthStatus(sb.env)?.account ?? null;
  assert.ok(me);
  const as = (over: Partial<DoctorDeps> = {}) => doctorDeps({ auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', account: me, email: 'person@example.com' }), setupScript: () => ({ status: 'absent' }), ...over });

  // 1. Save: setup drafts the environment, the person says yes, and setup's next run records the in-session setup.
  draftAndSave(sb, me);
  const r = runSetup(sb.paths, setupInput(sb, { confirmed: true }), as());
  assert.equal(r.next.kind, 'ready', formatJson(r));
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.session_setup, true);
  // A launch now carries the saved environment, the script kharos drafted with it.
  const before = fakeForge({ 'package.json': '{}\n' });
  const first = prepare(sb.paths, launchOptions(sb, before));
  assert.ok(first.session_setup?.status === 'applied' && first.session_setup.local, 'the saved environment is carried');
  assert.equal(before.created[0]?.files['tools/cloud/bootstrap.sh'], SCRIPT);

  // 2. Share: the pull request holds the saved files.
  const { gh, calls } = github({ 'package.json': '{}\n' });
  const shown = shareLocal(sb.paths, { repo: 'example/demo', now: T0, account: me }, shareDeps(gh));
  shareLocal(sb.paths, { repo: 'example/demo', expect: tokenOf(shown.text, 'kharos env share'), now: T0, account: me }, shareDeps(gh));
  const tree = JSON.parse(calls.find((c) => c.args.some((a) => a.endsWith('/git/trees')) && c.args.includes('POST'))?.input ?? '{}');
  const merged: Record<string, string> = Object.fromEntries(tree.tree.map((f: { path: string; content: string }) => [f.path, f.content]));
  assert.deepEqual(Object.keys(merged).sort(), [DECLARATION_PATH, 'tools/cloud/bootstrap.sh']);

  // 3. Merged: the launch branch has the declaration, which wins; the doctor says the saved one is ignored, and it is deleted.
  const branch: Record<string, string> = { 'package.json': '{}\n', ...merged };
  const ignored = runDoctor(sb.paths, { profile: 'demo', noRemoteTool: false, now: T0, env: sb.env }, as({ declaration: () => ({ status: 'found', text: merged[DECLARATION_PATH] as string }), setupScript: (_r, _v, f) => (branch[f] === undefined ? { status: 'absent' } : { status: 'found', text: branch[f] as string }) }));
  assert.match(ignored.find((c) => c.name === 'demo: local environment')?.fix?.[0] ?? '', /kharos env delete example\/demo/);
  assert.equal(deleteLocalFor(sb), true);
  assert.equal(loadLocal(sb.paths, 'example/demo').status, 'none');

  // 4. Launch: the profile's in-session setup runs the branch's script in the session, with nothing of the saved one.
  const after = fakeForge(branch);
  const s = prepare(sb.paths, launchOptions(sb, after));
  assert.equal(s.session_setup?.status, 'applied');
  assert.ok(s.session_setup?.status === 'applied' && !s.session_setup.local, 'not the saved environment any more');
  assert.equal(s.revision, `kharos/${s.id}`);
  const written = after.created[0]!;
  assert.deepEqual(Object.keys(written.files).sort(), ['.claude/hooks/kharos-guard.mjs', '.claude/hooks/kharos-setup.mjs', '.claude/kharos-setup.json', '.claude/settings.json'], 'the branch has the declaration and the script');
  assert.deepEqual(readSetupConfig(JSON.parse(written.files[SETUP_CONFIG_PATH]!)), { script: 'tools/cloud/bootstrap.sh', sha256: sha(SCRIPT), variables: ['QUEUE_TOKEN'] });
  assert.match(setupLine(s) ?? '', /^environment setup: a hook on the side branch kharos\/[^ ]+ \(from main\) runs tools\/cloud\/bootstrap\.sh as the session starts/);
  const row = list(sb.paths, { all: false, now: T0 }, WIDE).split('\n').find((l) => new RegExp(`^(?: {2}|▎ )${s.id} `).test(l));
  assert.ok(row, 'the session has its row in the list');
  assert.doesNotMatch(row, /local environment/);
});

function launchOptions(sb: Sandbox, forge: Forge): Parameters<typeof prepare>[1] {
  return {
    instruction: 'Fix the failing test in src/parse.test.ts.',
    claude_session: null,
    now: T0,
    env: sb.env,
    heads: () => HEADS_OK,
    hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
    managedPolicy: () => NO_POLICY,
    forge,
  };
}

function deleteLocalFor(sb: Sandbox): boolean {
  return deleteLocal(sb.paths, 'example/demo');
}

function formatJson(v: unknown): string {
  return JSON.stringify(v, null, 2);
}
