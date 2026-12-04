// The commit of a launch's side branch never reaching the launch branch (issue #59), end to end on real git
// repositories: a bare repository stands in for GitHub, kharos makes the side branch in it, a clone plays the
// cloud session, and the guard and the permission hook run through the exact commands the side branch's
// .claude/settings.json declares.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { bashActions, check, parseArgs, pushTargets, shellCommands, toolActions, type GuardConfig } from '../cloud/kharos-guard.mjs';
import { formatChecks, runDoctor, type DoctorDeps } from '../src/doctor.ts';
import type { Forge } from '../src/forge.ts';
import { GUARD_PATH } from '../src/guard.ts';
import { prepare, preflightLine } from '../src/launch.ts';
import { parseManagedPolicy, type ManagedPolicy } from '../src/managed-policy.ts';
import { saveConfirmation } from '../src/org-confirmations.ts';
import { HOOK_RULES_PATH, HOOK_SCRIPT_PATH, hookSnapshot, type HookFiles } from '../src/permission-hook.ts';
import { loadRegistry } from '../src/registry.ts';
import { SETTINGS_PATH } from '../src/settings.ts';
import { HEADS_OK, sandbox, WIDE, writeConfig, type Sandbox } from './helpers.ts';

/** An organization policy with example rules; never a real one. */
const POLICY_JSON = { permissions: { ask: ['Bash(psql:*)'], deny: [] } };
const POLICY = parseManagedPolicy(JSON.stringify(POLICY_JSON), '/home/test/.claude/remote-settings.json');
/** The same organization a few days later, with one more ask rule: the confirmation of the preset no longer matches. */
const LATER = parseManagedPolicy(JSON.stringify({ permissions: { ask: ['Bash(psql:*)', 'Bash(aws:*)'], deny: [] } }), '/home/test/.claude/remote-settings.json');
const REPO = 'https://github.com/example/demo';

/** git with no configuration of the person who runs the tests. */
function gitEnv(sb: Sandbox): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? '',
    HOME: sb.dir,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: path.join(sb.dir, 'no-gitconfig'),
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
}

function gitIn(sb: Sandbox, cwd: string) {
  return (...args: string[]): string => {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: gitEnv(sb) });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
}

/** GitHub as kharos uses it, over a bare repository: the files of a branch, and a branch of one commit on top of another. */
function localForge(sb: Sandbox, bare: string): Forge {
  const g = gitIn(sb, bare);
  return {
    snapshot(_repo, revision, select) {
      const commit = g('rev-parse', `${revision}^{commit}`);
      const tree = g('rev-parse', `${commit}^{tree}`);
      const paths = g('ls-tree', '-r', '--name-only', commit).split('\n').filter(Boolean);
      const files = new Map(select(paths).map((p) => [p, g('show', `${commit}:${p}`) + '\n']));
      return { ok: true, snapshot: { label: `example/demo@${revision}`, paths, files, unreadable: new Set(), base: { commit, tree } } };
    },
    createBranch(_repo, name, base, files, message) {
      const index = path.join(sb.dir, `index-${process.hrtime.bigint()}`);
      const env = { ...gitEnv(sb), GIT_INDEX_FILE: index };
      const run = (args: string[], input?: string) => {
        const r = spawnSync('git', args, { cwd: bare, encoding: 'utf8', env, ...(input === undefined ? {} : { input }) });
        if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
        return r.stdout.trim();
      };
      run(['read-tree', base.tree]);
      for (const f of files) run(['update-index', '--add', '--cacheinfo', `${f.mode ?? '100644'},${run(['hash-object', '-w', '--stdin'], f.content)},${f.path}`]);
      const commit = run(['commit-tree', run(['write-tree']), '-p', base.commit, '-m', message]);
      run(['update-ref', `refs/heads/${name}`, commit]);
      return { ok: true, commit };
    },
    branchTip: (_repo, name) => ({ ok: true, tip: spawnSync('git', ['rev-parse', '-q', '--verify', `refs/heads/${name}`], { cwd: bare, encoding: 'utf8', env: gitEnv(sb) }).stdout.trim() || null }),
    deleteBranch(_repo, name) {
      g('update-ref', '-d', `refs/heads/${name}`);
      return { ok: true };
    },
  };
}

/** The permission hook's three files on a branch of the bare repository. */
function hookFilesAt(sb: Sandbox, bare: string, rev: string): HookFiles {
  const read = (p: string) => {
    const r = spawnSync('git', ['show', `${rev}:${p}`], { cwd: bare, encoding: 'utf8', env: gitEnv(sb) });
    return r.status === 0 ? r.stdout : null;
  };
  return { settings: read(SETTINGS_PATH), script: read(HOOK_SCRIPT_PATH), rules: read(HOOK_RULES_PATH) };
}

/** Runs a hook command of the clone's own .claude/settings.json, as Claude Code runs it in a session. */
function runEntry(sb: Sandbox, clone: string, event: 'PreToolUse' | 'PermissionRequest', input: Record<string, unknown>, cloud = true) {
  const settings = JSON.parse(fs.readFileSync(path.join(clone, SETTINGS_PATH), 'utf8'));
  const entry = settings.hooks[event].find((e: { hooks: { command: string }[] }) => e.hooks[0]?.command.includes(event === 'PreToolUse' ? 'kharos-guard.mjs' : 'kharos-permission.mjs'));
  const r = spawnSync('/bin/sh', ['-c', entry.hooks[0].command], {
    input: JSON.stringify({ ...input, cwd: clone }),
    encoding: 'utf8',
    env: { ...gitEnv(sb), CLAUDE_PROJECT_DIR: clone, ...(cloud ? { CLAUDE_CODE_REMOTE: 'true' } : {}) },
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout === '' ? null : JSON.parse(r.stdout);
}

const bash = (command: string) => ({ tool_name: 'Bash', tool_input: { command } });
const refused = (out: { hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string } } | null) =>
  out?.hookSpecificOutput?.permissionDecision === 'deny' ? (out.hookSpecificOutput.permissionDecisionReason ?? '') : null;

function makeOrigin(sb: Sandbox): string {
  const bare = path.join(sb.dir, 'origin.git');
  const work = path.join(sb.dir, 'seed');
  spawnSync('git', ['init', '-q', '--bare', '-b', 'main', bare], { env: gitEnv(sb) });
  fs.mkdirSync(work);
  const g = gitIn(sb, work);
  g('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(work, 'README.md'), '# demo\n\nA tpyo here.\n');
  g('add', '-A');
  g('commit', '-q', '-m', 'initial');
  g('push', '-q', bare, 'main');
  return bare;
}

function clone(sb: Sandbox, bare: string, name: string, branch: string): { dir: string; g: (...a: string[]) => string } {
  const dir = path.join(sb.dir, name);
  spawnSync('git', ['clone', '-q', '-b', branch, bare, dir], { env: gitEnv(sb) });
  return { dir, g: gitIn(sb, dir) };
}

function launch(sb: Sandbox, bare: string, now: number, policy: ManagedPolicy, instruction = 'Fix the typo in README.md and open a pull request.') {
  return prepare(sb.paths, {
    instruction,
    claude_session: 'claude-session-1',
    now,
    env: sb.env,
    heads: () => HEADS_OK,
    hookFiles: (_repo, rev) => ({ status: 'found', files: hookFilesAt(sb, bare, rev) }),
    managedPolicy: () => policy,
    forge: localForge(sb, bare),
  });
}

test('side branch, end to end: the guard keeps the commit out of pull requests, its rules expire, and a later launch never inherits the preset', () => {
  const sb = sandbox();
  const bare = makeOrigin(sb);
  const now = Date.now();
  if (POLICY.status !== 'found') throw new Error('test policy');
  writeConfig(sb, { permission_hook: true, preflight_auto: true, permission_unblock: true });
  saveConfirmation(sb.paths, 'unblock', POLICY, now);

  // 1. The launch: one commit on top of main, with the hook, its rules for this launch, and the guard.
  const s = launch(sb, bare, now, POLICY);
  assert.equal(s.revision, 'kharos/k-0001');
  const origin = gitIn(sb, bare);
  const side = origin('rev-parse', 'kharos/k-0001');
  const base = origin('rev-parse', 'main');
  assert.equal(origin('rev-parse', `${side}^`), base);
  assert.deepEqual(origin('diff', '--name-only', 'main', 'kharos/k-0001').split('\n').sort(), [GUARD_PATH, HOOK_SCRIPT_PATH, HOOK_RULES_PATH, SETTINGS_PATH].sort());
  const rules = JSON.parse(origin('show', `kharos/k-0001:${HOOK_RULES_PATH}`));
  assert.equal(rules.launch, 'k-0001');
  assert.equal(rules.unblock, true);
  assert.equal(Date.parse(rules.expires) - now < 3 * 24 * 3600_000 + 1000, true);

  // 2. The session works on a branch of its own, and pushes it as it goes: the guard lets that through.
  const session = clone(sb, bare, 'session', 'kharos/k-0001');
  session.g('checkout', '-q', '-b', 'fix');
  fs.writeFileSync(path.join(session.dir, 'README.md'), '# demo\n\nA typo here.\n');
  session.g('commit', '-q', '-am', 'docs: fix the typo in README');
  assert.equal(runEntry(sb, session.dir, 'PreToolUse', bash('git push -u origin fix')), null);
  assert.equal(runEntry(sb, session.dir, 'PreToolUse', bash('git add -A && git commit -m wip && git push')), null);
  session.g('push', '-q', '-u', 'origin', 'fix');

  // 3. A pull request, or a push into main, that carries the commit is refused, with the commands that take it out.
  for (const call of [
    bash('gh pr create --base main --title "docs: fix the typo" --body x'),
    bash('cd . && gh pr create --fill --head fix'),
    bash('gh api -X POST repos/example/demo/pulls -f head=fix -f base=main -f title=x'),
    bash('git push origin HEAD:main'),
    bash('git push origin fix:refs/heads/main'),
    { tool_name: 'mcp__github__create_pull_request', tool_input: { owner: 'example', repo: 'demo', head: 'fix', base: 'main', title: 'x' } },
  ]) {
    const why = refused(runEntry(sb, session.dir, 'PreToolUse', call));
    assert.ok(why, JSON.stringify(call));
    assert.match(why, new RegExp(`^Refused by the kharos guard: .* would carry commit ${side}, which only adds kharos's hooks for this cloud session; merged, they would run in every cloud session on main\\. Take it out of your branch first: run \`git fetch origin main\` and then \`git rebase --onto FETCH_HEAD ${side}\``));
  }
  // On a person's machine the guard says nothing, as the permission hook does.
  assert.equal(runEntry(sb, session.dir, 'PreToolUse', bash('gh pr create --fill'), false), null);
  // Reading a pull request is no pull request.
  assert.equal(runEntry(sb, session.dir, 'PreToolUse', bash('gh pr view 7 && gh api repos/example/demo/pulls')), null);

  // 4. The footer's two commands take it out: the same pull request goes through.
  const cfg = parseArgs(JSON.parse(fs.readFileSync(path.join(session.dir, SETTINGS_PATH), 'utf8')).hooks.PreToolUse.at(-1).hooks[0].command.split(' ').slice(-8)) as GuardConfig;
  assert.deepEqual(cfg, { launch: 'k-0001', base: 'main', baseCommit: base, expires: rules.expires });
  session.g('fetch', '-q', 'origin', 'main');
  session.g('rebase', '-q', '--onto', 'FETCH_HEAD', side);
  const gitAt = (dir: string) => (args: string[]) => {
    const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: gitEnv(sb) });
    return { status: r.status, stdout: r.stdout };
  };
  assert.equal(check({ ...bash('gh pr create --base main --fill'), cwd: session.dir }, cfg, gitAt, session.dir, now), null);
  session.g('push', '-q', '--force-with-lease', 'origin', 'fix');
  assert.equal(origin('diff', '--name-only', 'main...fix'), 'README.md');
  // Past the launch's expiry the guard says nothing, even about a branch that carries the commit.
  const late = clone(sb, bare, 'late', 'kharos/k-0001');
  assert.ok(check({ ...bash('gh pr create --fill'), cwd: late.dir }, cfg, gitAt, late.dir, now));
  assert.equal(check({ ...bash('gh pr create --fill'), cwd: late.dir }, cfg, gitAt, late.dir, Date.parse(cfg.expires)), null);

  // 5. A branch that skipped the rebase, pushed by the session, and opened as a pull request by a person on github.com.
  const skipped = clone(sb, bare, 'skipped', 'kharos/k-0001');
  skipped.g('checkout', '-q', '-b', 'fix-b');
  fs.writeFileSync(path.join(skipped.dir, 'README.md'), '# demo\n\nA typo here.\n');
  skipped.g('commit', '-q', '-am', 'docs: fix the typo');
  skipped.g('push', '-q', 'origin', 'fix-b');

  // 6. A maintainer merges it anyway (squash): main now carries the hook with the preset.
  const merger = clone(sb, bare, 'merger', 'main');
  merger.g('merge', '-q', '--squash', 'origin/fix-b');
  merger.g('commit', '-q', '-m', 'docs: fix the typo (#7)');
  merger.g('push', '-q', 'origin', 'main');
  const onMain = hookFilesAt(sb, bare, 'main');
  assert.equal(JSON.parse(onMain.rules ?? '{}').unblock, true);
  // Its rules stop acting with the launch they were written for.
  assert.ok(hookSnapshot(onMain, now));
  assert.equal(hookSnapshot(onMain, Date.parse(rules.expires)), null);

  // The doctor says what is on main without contradicting itself.
  const deps: DoctorDeps = {
    claudeVersion: () => '2.1.332 (Claude Code)',
    auth: () => ({ loggedIn: true, authMethod: 'claude.ai', account: 'org-test', subscriptionType: 'max' }) as never,
    heads: () => HEADS_OK,
    ownerType: () => null,
    settings: () => ({ status: 'found', text: onMain.settings ?? '' }),
    hookFiles: () => ({ status: 'found', files: onMain }),
    setupScript: () => ({ status: 'absent' }),
    managedPolicy: () => POLICY,
    repoRole: () => 'admin',
  };
  const doctor = formatChecks(runDoctor(sb.paths, { now, env: sb.env }, deps), { look: WIDE });
  const hookLine = doctor.split('\n').find((l) => l.includes('demo: permission hook')) ?? '';
  assert.match(hookLine, new RegExp(`^  warn  demo: permission hook: example/demo@main has the kharos permission hook until ${rules.expires}: 0 allow pattern\\(s\\), 1 mirrored organization ask rule\\(s\\), any other prompt allowed by the unblock preset`));
  assert.doesNotMatch(hookLine, /denied with the allowed forms/);
  assert.match(hookLine, /its rules were written for launch k-0001, on that launch's side branch, so they likely came in with a merged pull request; remove them/);

  // 7. The next launch, with the confirmation no longer matching: its side branch has no preset, though main has it, and it says so.
  writeConfig(sb, { permission_hook: true, preflight_auto: true, permission_unblock: true, watch: { max_open: 5 } });
  const s2 = launch(sb, bare, now, LATER, 'Another task.');
  assert.equal(s2.revision, 'kharos/k-0002', 'a side branch even with no rule to add: main carries the hook');
  const rules2 = JSON.parse(origin('show', `kharos/k-0002:${HOOK_RULES_PATH}`));
  assert.deepEqual(rules2, { version: 1, launch: 'k-0002', expires: rules2.expires, allow: [], mirror: [] });
  assert.equal(s2.preflight?.status === 'applied' && s2.preflight.unblock, false);
  const line = preflightLine(s2) ?? '';
  assert.match(line, /Note: the unblock preset was not applied: the organization's managed settings changed since you confirmed the unblock preset/);
  assert.match(line, /example\/demo@main itself carries the kharos permission hook \(written for launch k-0001\), which kharos only ever writes to a side branch, so it likely came in with a merged pull request: every cloud session on it, of anyone, runs that hook with the unblock preset, which allows every permission prompt\. Remove/);
  assert.doesNotMatch(line, /on the branch already/);
  // In that session the hook denies what no rule allows, as a hook without the preset does.
  const second = clone(sb, bare, 'second', 'kharos/k-0002');
  const answer = runEntry(sb, second.dir, 'PermissionRequest', { tool_name: 'WebFetch', tool_input: { url: 'https://example.invalid/' } });
  assert.equal(answer.hookSpecificOutput.decision.behavior, 'deny');
  // Only one guard entry: the one main carries is replaced by this launch's.
  const pre = JSON.parse(fs.readFileSync(path.join(second.dir, SETTINGS_PATH), 'utf8')).hooks.PreToolUse;
  assert.equal(pre.length, 1);
  assert.match(pre[0].hooks[0].command, /--launch k-0002 /);
  assert.equal(loadRegistry(sb.paths).sessions['k-0002']?.permission_hook?.unblock, undefined);
});

test('launch: a launch branch whose merged hook has lapsed gets no side branch when there is no rule to apply, and its rules get no new expiry', () => {
  const sb = sandbox();
  const bare = makeOrigin(sb);
  const now = Date.now();
  writeConfig(sb, { permission_hook: true, preflight_auto: true, permission_unblock: true });
  if (POLICY.status !== 'found') throw new Error('test policy');
  saveConfirmation(sb.paths, 'unblock', POLICY, now);
  launch(sb, bare, now, POLICY);
  const merger = clone(sb, bare, 'merger', 'main');
  merger.g('merge', '-q', '--squash', 'origin/kharos/k-0001');
  merger.g('commit', '-q', '-m', 'chore: hooks by mistake (#7)');
  merger.g('push', '-q', 'origin', 'main');
  const merged = hookFilesAt(sb, bare, 'main');
  const expires = JSON.parse(merged.rules ?? '{}').expires;
  const later = Date.parse(expires) + 1000;
  assert.equal(hookSnapshot(merged, later), null);

  // A launch after that expiry, with no rule of its own and no preset: it starts on main, as from a clean branch.
  writeConfig(sb, { permission_hook: true, preflight_auto: true, watch: { max_open: 5 } });
  const s = launch(sb, bare, later, POLICY, 'Another task.');
  assert.equal(s.revision, 'main');
  assert.equal(s.preflight?.status, 'skipped');
  assert.equal(spawnSync('git', ['rev-parse', '-q', '--verify', 'refs/heads/kharos/k-0002'], { cwd: bare, env: gitEnv(sb) }).status, 1);
  assert.deepEqual(hookFilesAt(sb, bare, 'main'), merged);
  assert.equal(loadRegistry(sb.paths).sessions['k-0002']?.permission_hook ?? null, null);
  assert.match(
    preflightLine(s) ?? '',
    new RegExp(`^permission preflight: the preflight found no narrow rule to apply; example/demo@main itself carries the kharos permission hook \\(written for launch k-0001\\), .*: its rules expired at ${expires.replace(/\./g, '\\.')}, so it answers no prompt any more\\. Remove ${HOOK_SCRIPT_PATH}, ${HOOK_RULES_PATH} and the hook's entry in ${SETTINGS_PATH} from it\\.$`),
  );
});

test('launch: an allow rule of a lapsed hook on the launch branch never reaches the side branch of a launch with rules of its own', () => {
  const sb = sandbox();
  const bare = makeOrigin(sb);
  const now = Date.now();
  writeConfig(sb, { permission_hook: true, preflight_auto: true, permission_unblock: true });
  if (POLICY.status !== 'found') throw new Error('test policy');
  saveConfirmation(sb.paths, 'unblock', POLICY, now);
  launch(sb, bare, now, POLICY);
  // The side commit reaches main, with an allow rule of that launch, and a script that runs psql comes later.
  const merger = clone(sb, bare, 'merger', 'main');
  merger.g('merge', '-q', '--squash', 'origin/kharos/k-0001');
  const rulesFile = path.join(merger.dir, HOOK_RULES_PATH);
  const old = JSON.parse(fs.readFileSync(rulesFile, 'utf8'));
  fs.writeFileSync(rulesFile, JSON.stringify({ ...old, allow: ['npm run lint'] }, null, 2) + '\n');
  fs.writeFileSync(path.join(merger.dir, 'package.json'), JSON.stringify({ scripts: { db: 'psql -h 127.0.0.1 -U dev -d app -f sql/check.sql' } }));
  merger.g('add', '-A');
  merger.g('commit', '-q', '-m', 'chore: hooks by mistake (#7)');
  merger.g('push', '-q', 'origin', 'main');
  const later = Date.parse(old.expires) + 1000;

  writeConfig(sb, { permission_hook: true, preflight_auto: true, watch: { max_open: 5 } });
  const s = launch(sb, bare, later, POLICY, 'Another task.');
  assert.equal(s.revision, 'kharos/k-0002');
  const rules = JSON.parse(gitIn(sb, bare)('show', `kharos/k-0002:${HOOK_RULES_PATH}`));
  assert.equal(rules.launch, 'k-0002');
  assert.ok(rules.allow.length > 0, 'the launch has a rule of its own');
  assert.ok(rules.allow.every((p: string) => p.startsWith('psql ')), JSON.stringify(rules.allow));
  assert.equal(rules.allow.includes('npm run lint'), false);
  // The note says the side branch has this launch's rules, as it does here.
  assert.match(preflightLine(s) ?? '', /from it; this launch's side branch writes its own rules over them/);
});

test('guard: a commit that carries kharos files without being the side commit is refused with what it changed', () => {
  const sb = sandbox();
  const bare = makeOrigin(sb);
  writeConfig(sb, { permission_hook: true, preflight_auto: true, permission_unblock: true });
  if (POLICY.status !== 'found') throw new Error('test policy');
  saveConfirmation(sb.paths, 'unblock', POLICY, Date.now());
  launch(sb, bare, Date.now(), POLICY);
  const s = clone(sb, bare, 'squash', 'kharos/k-0001');
  // The session squashes everything, kharos's commit included, into one commit of its own.
  s.g('checkout', '-q', '-b', 'squashed');
  fs.writeFileSync(path.join(s.dir, 'README.md'), 'changed\n');
  s.g('reset', '-q', '--soft', 'origin/main');
  s.g('commit', '-q', '-am', 'feat: everything');
  const why = refused(runEntry(sb, s.dir, 'PreToolUse', bash('gh pr create --fill')));
  assert.match(why ?? '', /^Refused by the kharos guard: this pull request would carry kharos's hook files .*, changed by commit\(s\) [0-9a-f]{12}; they belong to this cloud session only\. Take those changes out of your branch's history first, then open the pull request; never commit those files\.$/);
});

/** The guard's settings, as the command of the guard entry in a clone's .claude/settings.json carries them. */
function guardConfigOf(dir: string): GuardConfig {
  const pre = JSON.parse(fs.readFileSync(path.join(dir, SETTINGS_PATH), 'utf8')).hooks.PreToolUse;
  return parseArgs(pre.at(-1).hooks[0].command.split(' ').slice(-8)) as GuardConfig;
}

function realGitAt(sb: Sandbox) {
  return (dir: string) => (args: string[]) => {
    const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: gitEnv(sb) });
    return { status: r.status, stdout: r.stdout };
  };
}

test('guard: a commit that adds any kharos file, the setup declaration or the guard itself, is refused before a pull request', () => {
  const sb = sandbox();
  const bare = makeOrigin(sb);
  const now = Date.now();
  writeConfig(sb, { permission_hook: true, preflight_auto: true, permission_unblock: true });
  if (POLICY.status !== 'found') throw new Error('test policy');
  saveConfirmation(sb.paths, 'unblock', POLICY, now);
  launch(sb, bare, now, POLICY);
  const s = clone(sb, bare, 'session', 'kharos/k-0001');
  const cfg = guardConfigOf(s.dir);
  for (const file of ['.claude/kharos-setup.json', GUARD_PATH]) {
    s.g('checkout', '-q', '-B', 'only-one', 'origin/main');
    fs.mkdirSync(path.dirname(path.join(s.dir, file)), { recursive: true });
    fs.writeFileSync(path.join(s.dir, file), '{}\n');
    s.g('add', file);
    s.g('commit', '-q', '-m', 'feat: everything');
    const why = check({ ...bash('gh pr create --fill'), cwd: s.dir }, cfg, realGitAt(sb), s.dir, now);
    assert.match(why ?? '', /^Refused by the kharos guard: this pull request would carry kharos's hook files /, file);
  }
});

test('guard: a commit that removes kharos files a merged pull request left on the launch branch goes through', () => {
  const sb = sandbox();
  const bare = makeOrigin(sb);
  const now = Date.now();
  writeConfig(sb, { permission_hook: true, preflight_auto: true, permission_unblock: true });
  if (POLICY.status !== 'found') throw new Error('test policy');
  saveConfirmation(sb.paths, 'unblock', POLICY, now);
  launch(sb, bare, now, POLICY);
  // The side commit reaches main in a squashed pull request.
  const merger = clone(sb, bare, 'merger', 'main');
  merger.g('merge', '-q', '--squash', 'origin/kharos/k-0001');
  merger.g('commit', '-q', '-m', 'chore: hooks by mistake (#7)');
  merger.g('push', '-q', 'origin', 'main');
  // A session on main, with the guard main now carries, takes the files out.
  const s = clone(sb, bare, 'cleanup', 'main');
  const cfg = guardConfigOf(s.dir);
  s.g('checkout', '-q', '-b', 'remove-hooks');
  s.g('rm', '-q', GUARD_PATH, HOOK_SCRIPT_PATH, HOOK_RULES_PATH);
  const settings = JSON.parse(fs.readFileSync(path.join(s.dir, SETTINGS_PATH), 'utf8'));
  delete settings.hooks.PreToolUse;
  delete settings.hooks.PermissionRequest;
  fs.writeFileSync(path.join(s.dir, SETTINGS_PATH), JSON.stringify(settings, null, 2) + '\n');
  s.g('commit', '-q', '-am', 'chore: remove the kharos hooks');
  for (const command of ['gh pr create --base main --fill', 'git push origin HEAD:main']) {
    assert.equal(check({ ...bash(command), cwd: s.dir }, cfg, realGitAt(sb), s.dir, now), null, command);
  }
});

test('guard: a launch branch whose settings kharos cannot add the guard to gets no side branch, and says why', () => {
  const sb = sandbox();
  const bare = makeOrigin(sb);
  const seed = clone(sb, bare, 'odd', 'main');
  fs.mkdirSync(path.join(seed.dir, '.claude'));
  fs.writeFileSync(path.join(seed.dir, SETTINGS_PATH), '{"hooks":{"PreToolUse":{"matcher":"Bash"}}}\n');
  seed.g('add', '-A');
  seed.g('commit', '-q', '-m', 'chore: settings');
  seed.g('push', '-q', 'origin', 'main');
  const now = Date.now();
  writeConfig(sb, { permission_hook: true, preflight_auto: true, permission_unblock: true });
  if (POLICY.status !== 'found') throw new Error('test policy');
  saveConfirmation(sb.paths, 'unblock', POLICY, now);
  const s = launch(sb, bare, now, POLICY);
  assert.equal(s.revision, 'main');
  assert.equal(s.preflight?.status, 'skipped');
  assert.match(preflightLine(s) ?? '', /"hooks\.PreToolUse" must be a list of objects; nothing was applied/);
  assert.equal(loadRegistry(sb.paths).sessions['k-0001']?.preflight?.status, 'skipped');
  assert.equal(spawnSync('git', ['rev-parse', '-q', '--verify', 'refs/heads/kharos/k-0001'], { cwd: bare, env: gitEnv(sb) }).status, 1);
});

test('guard: what a Bash line pushes or opens', () => {
  const cfg: GuardConfig = { launch: 'k-0001', base: 'main', baseCommit: 'a'.repeat(40), expires: '2030-01-01T00:00:00Z' };
  assert.deepEqual(shellCommands(`git add -A && git commit -m "a; b" | cat; (gh pr create)`), [['git', 'add', '-A'], ['git', 'commit', '-m', 'a; b'], ['cat'], ['gh', 'pr', 'create']]);
  assert.deepEqual(pushTargets(['-u', 'origin', 'HEAD']), { every: false, pairs: [{ src: 'HEAD', dst: null }] });
  assert.deepEqual(pushTargets(['--force-with-lease', 'origin', '+fix:refs/heads/main', 'other']), { every: false, pairs: [{ src: 'fix', dst: 'main' }, { src: 'other', dst: 'other' }] });
  assert.deepEqual(pushTargets(['-o', 'ci.skip', 'origin']), { every: false, pairs: [{ src: 'HEAD', dst: null }] });
  assert.deepEqual(pushTargets(['--all', 'origin']), { every: true, pairs: [] });
  // A push counts only when it goes into the launch branch; the branch checked out stands for a push with no refspec.
  assert.deepEqual(bashActions('git push', cfg, 'fix'), []);
  assert.deepEqual(bashActions('git push', cfg, 'main'), [{ kind: 'push', what: 'this push into main', refs: ['HEAD'], dir: null }]);
  assert.deepEqual(bashActions('GIT_TRACE=1 git -C sub push origin fix:main', cfg, 'fix'), [{ kind: 'push', what: 'this push into main', refs: ['fix'], dir: 'sub' }]);
  assert.deepEqual(bashActions('git push --mirror origin', cfg, 'fix'), [{ kind: 'push', what: 'this push into main', refs: ['refs/heads/main'], dir: null }]);
  assert.deepEqual(bashActions('gh pr create -H someone:fix', cfg, 'x')[0]?.refs, ['fix']);
  assert.deepEqual(bashActions('gh api repos/o/r/pulls -X GET', cfg, 'x'), []);
  assert.deepEqual(bashActions('gh api repos/o/r/pulls --input body.json', cfg, 'x')[0]?.refs, ['HEAD']);
  assert.deepEqual(bashActions('hub pull-request -h fix', cfg, 'x')[0]?.refs, ['fix']);
  assert.deepEqual(toolActions('mcp__github__create_pull_request', { head: 'o:fix' }), [{ kind: 'pr', what: 'this pull request', refs: ['fix'], dir: null }]);
  assert.deepEqual(toolActions('mcp__github__get_pull_request', { head: 'fix' }), []);
  assert.equal(parseArgs(['--launch', 'k-0001', '--base', 'main']), null, 'a command without every setting says nothing');
});
