import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readAuthStatus } from '../src/account.ts';
import { followerSummary, listModel, versionNotes } from '../src/commands.ts';
import { readDispatch, writeMark } from '../src/dispatch-mark.ts';
import { runDoctor, type DoctorDeps } from '../src/doctor.ts';
import { formatChecks } from '../src/doctor.ts';
import { followLoop, type Relay } from '../src/follow.ts';
import { installedNow, newerThan, RUNNING_VERSION } from '../src/handover.ts';
import { postToolUse, preToolUse, type HookInput } from '../src/hook.ts';
import { prepare } from '../src/launch.ts';
import { followerReport, HANDOVER_MS, leasePath, liveFollowers, releaseLease, takeLease } from '../src/lease.ts';
import { dispatchQueued, type Fire } from '../src/queue.ts';
import { loadRegistry, updateRegistry } from '../src/registry.ts';
import { readerGroup } from '../src/round.ts';
import { relaunchLine, wait, type Reader, type WaitOptions } from '../src/wait.ts';
import { HEADS_OK, response, sandbox, T0, WIDE, writeConfig, type Sandbox } from './helpers.ts';
import type { DoctorDeps as Deps } from '../src/doctor.ts';

const SID = 'cse_01TESTSESSIONAAAAAAAAAAA';
const TRIG = 'trig_01TESTROUTINEAAAAAAAAAAA';
const MIN = 60_000;
const OLD = '0.6.1';
const NEW = '0.7.0';
const NEW_ROOT = '/opt/kharos-new';
const newer = () => ({ version: NEW, root: NEW_ROOT });
/** A pid that is alive and is not this process: the next process of a handover. */
const NEXT_PID = process.ppid;

function h(ti: Record<string, unknown>, tool_response?: unknown): HookInput {
  return { hook_event_name: tool_response === undefined ? 'PreToolUse' : 'PostToolUse', session_id: 'launcher', tool_name: 'RemoteTrigger', tool_input: ti, tool_response };
}

function openOne(sb: Sandbox): string {
  writeConfig(sb);
  const id = prepare(sb.paths, { instruction: 'Fix the typo.', claude_session: 'launcher', now: T0, env: sb.env, heads: () => HEADS_OK }).id;
  const pre = preToolUse(sb.ctx(T0), h({ action: 'create', body: { kharos_launch: id } }));
  postToolUse(sb.ctx(T0), h((pre?.hookSpecificOutput as any).updatedInput, response(200, { trigger: { id: TRIG } })));
  preToolUse(sb.ctx(T0), h({ action: 'run', trigger_id: TRIG }));
  postToolUse(sb.ctx(T0), h({ action: 'run', trigger_id: TRIG }, response(200, { session_id: SID })));
  return id;
}

const noRead: Reader = async () => assert.fail('a follower that hands over starts no read');

function waitOpts(sb: Sandbox, id: string, extra: Partial<WaitOptions>): WaitOptions {
  let t = T0 + 30_000;
  return { id, since: null, maxMs: 30_000, minIntervalMs: 15_000, maxIntervalMs: 60_000, env: sb.env, now: () => t, sleep: async (ms) => void (t += ms), read: noRead, account: () => readAuthStatus(sb.env)?.account ?? null, ...extra };
}

/** A plugin install in a config folder: one folder per version, and installed_plugins.json naming the newest. */
function pluginInstall(versions: string[], installed: string[], format: 1 | 2 = 2): { root: (v: string) => string; file: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-install-'));
  const root = (v: string) => path.join(dir, 'plugins', 'cache', 'team', 'kharos', v);
  for (const v of versions) {
    fs.mkdirSync(path.join(root(v), 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(root(v), 'package.json'), JSON.stringify({ name: 'kharos', version: v }));
    fs.writeFileSync(path.join(root(v), 'scripts', 'kharos'), '#!/bin/sh\n');
  }
  const entry = (v: string) => ({ scope: 'user', installPath: root(v), version: v });
  const file = path.join(dir, 'plugins', 'installed_plugins.json');
  const list = installed.map(entry);
  fs.writeFileSync(file, JSON.stringify({ version: format, plugins: { 'kharos@team': format === 2 ? list : list[0] } }));
  return { root, file };
}

test('handover: a plugin update is read from installed_plugins.json, an npm one from its package.json', () => {
  const two = pluginInstall(['0.6.1', '0.7.0'], ['0.7.0']);
  assert.deepEqual(installedNow(two.root('0.6.1')), { version: '0.7.0', root: two.root('0.7.0') });
  // Version 1 of the file has the entry itself instead of a list.
  const one = pluginInstall(['0.6.1', '0.7.0'], ['0.7.0'], 1);
  assert.deepEqual(installedNow(one.root('0.6.1')), { version: '0.7.0', root: one.root('0.7.0') });
  // The newest of several entries, skipping one whose folder is gone.
  const many = pluginInstall(['0.6.1', '0.7.0'], ['0.6.1', '0.7.0', '0.8.0']);
  assert.equal(installedNow(many.root('0.6.1'))?.version, '0.7.0');
  // No readable file, or no usable entry: this folder's own version.
  fs.rmSync(many.file);
  assert.deepEqual(installedNow(many.root('0.6.1')), { version: '0.6.1', root: many.root('0.6.1') });
  // An npm or git install is updated in place.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-npm-'));
  const pkg = path.join(dir, 'node_modules', 'kharos');
  fs.mkdirSync(pkg, { recursive: true });
  fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ version: '0.6.1' }));
  assert.equal(installedNow(pkg)?.version, '0.6.1');
  fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ version: '0.7.0' }));
  assert.equal(installedNow(pkg)?.version, '0.7.0');
  assert.equal(installedNow(path.join(dir, 'nothing')), null);
});

test('handover: only a newer installed version is newer', () => {
  assert.equal(newerThan('0.6.1', '0.7.0'), true);
  assert.equal(newerThan('0.7.0', '0.7.0'), false);
  assert.equal(newerThan('0.7.0', '0.6.1'), false, 'a rollback moves nobody');
  assert.equal(newerThan(null, '0.7.0'), false);
  assert.equal(newerThan('0.6.1', null), false);
  assert.ok(RUNNING_VERSION, 'this process knows its own version');
});

test('handover: a wait that sees a newer install returns before any read, hands its lease over and names the new folder', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const before = loadRegistry(sb.paths).sessions[id]!;
  const o = await wait(sb.paths, waitOpts(sb, id, { since: 'ok', version: OLD, installed: newer, follower: 'agent' }));
  assert.equal(o.changed, true, 'a running agent stops only on a change');
  assert.equal(o.key, 'ok', 'the cursor is the one it had');
  assert.deepEqual(o.handover, { from: OLD, to: NEW, root: NEW_ROOT });
  assert.equal(o.reads, 0);
  assert.match(o.report, /kharos 0\.7\.0 is installed/);
  assert.ok(o.report.endsWith(relaunchLine(id, 'ok', NEW_ROOT)), 'the last line starts the agent from the new folder');
  assert.match(o.report, /\/opt\/kharos-new\/scripts\/kharos/);
  assert.doesNotMatch(o.report, /kharos-new.*kharos-old/);
  const after = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(after.reads, before.reads, 'no read ran, so none is lost or doubled');
  assert.equal(after.last_read_at, before.last_read_at);
  assert.equal(after.pending_cursor, before.pending_cursor);
});

test('handover: after the handover the session stays followed until the new version takes the lease', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  // The old version holds the lease and beats it.
  assert.equal(takeLease(sb.paths, id, T0 + 20_000, process.pid, 'agent', OLD), true);
  const o = await wait(sb.paths, waitOpts(sb, id, { since: 'ok', version: OLD, installed: newer }));
  assert.ok(o.handover);
  // The lease is free to take, and counts as followed for a while: no second follower starts meanwhile.
  assert.equal(followerReport(sb.paths, T0 + 40_000)[0]?.state, 'handover');
  assert.equal(liveFollowers(sb.paths, T0 + 30_000 + HANDOVER_MS - 1).has(id), true);
  // The new version takes it and writes its own version.
  assert.equal(takeLease(sb.paths, id, T0 + 41_000, 777_001, 'agent', NEW), true);
  assert.equal(followerReport(sb.paths, T0 + 42_000)[0]?.version, NEW);
});

test('handover: a wait on the same version, or a newer one than the install, is left alone', async () => {
  for (const installed of [() => ({ version: OLD, root: NEW_ROOT }), () => ({ version: '0.6.0', root: NEW_ROOT }), () => null]) {
    const sb = sandbox();
    const id = openOne(sb);
    const o = await wait(sb.paths, waitOpts(sb, id, { since: 'ok', version: OLD, installed, maxMs: 20_000, read: async () => ({ ok: true, cost_usd: 0, error: null }) }));
    assert.equal(o.handover, undefined);
    assert.equal(o.changed, false);
    assert.doesNotMatch(o.report, /is installed/);
    const lease = followerReport(sb.paths, T0 + 60_000)[0];
    assert.equal(lease?.version, OLD, 'a lease records the version it runs');
  }
});

test('handover: every changed report tells the agent to start from the newest installed folder', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  updateRegistry(sb.paths, (reg) => {
    const s = reg.sessions[id]!;
    s.state = 'waiting_answer';
    s.notice = { event: 'session.waiting_answer', at: new Date(T0).toISOString() };
    s.result.question = 'Which?';
  });
  const o = await wait(sb.paths, waitOpts(sb, id, { follower: 'agent', version: OLD, installed: newer }));
  assert.equal(o.changed, true);
  assert.equal(o.handover, undefined, 'it is a report of its own, not a handover');
  assert.ok(o.report.endsWith(relaunchLine(id, o.key, NEW_ROOT)));
});

/** A relay that records what the follower starts, and what the lease said at that moment. */
function relay(sb: Sandbox, id: string, pid: number | null = NEXT_PID, exit = 0) {
  const calls: { root: string; args: string[]; detached: boolean; lease: unknown }[] = [];
  const start: Relay = (root, args, _log, _env, detached) => {
    calls.push({ root, args, detached, lease: JSON.parse(fs.readFileSync(leasePath(sb.paths, id), 'utf8')) });
    return pid === null ? null : { pid, exit: Promise.resolve(exit) };
  };
  return { calls, start };
}

test('handover: a shell follower passes the lease to the new version, with its cursor, and no other process takes it between', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const r = relay(sb, id, NEXT_PID, 0);
  const lines: string[] = [];
  const code = await followLoop(sb.paths, {
    id,
    env: { ...sb.env, KHAROS_ROLE: 'follower' },
    write: (l) => lines.push(l),
    since: 'ok',
    version: OLD,
    installed: newer,
    relay: r.start,
    deliver: async () => ({ sent: 0, failed: 0, gaveUp: [], skipped: false, configError: null }),
    waitOptions: { read: noRead },
  });
  assert.equal(code, 0);
  assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0]?.root, NEW_ROOT);
  assert.deepEqual(r.calls[0]?.args, ['follow', id, '--since', 'ok'], 'it goes on from the key, which is not reported twice');
  assert.equal(r.calls[0]?.detached, true, 'a detached follower starts a detached one');
  // The lease the new process found: this process's, as a handover; it is the new process's now.
  assert.equal((r.calls[0]?.lease as any).pid, process.pid);
  const lease = followerReport(sb.paths, Date.now())[0]!;
  assert.equal(lease.pid, NEXT_PID);
  assert.equal(lease.version, NEW);
  assert.equal(lease.state, 'live');
  // The old version cannot take it back: no two versions hold the lock at once.
  assert.equal(takeLease(sb.paths, id, Date.now(), process.pid, 'shell', OLD), false);
  assert.equal(JSON.parse(lines.at(-1)!).handover.to, NEW);
});

test('handover: a follower in a terminal runs the new version as its child and exits with its status', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const r = relay(sb, id, NEXT_PID, 3);
  const code = await followLoop(sb.paths, { id, env: sb.env, write: () => {}, version: OLD, installed: newer, relay: r.start, deliver: async () => ({ sent: 0, failed: 0, gaveUp: [], skipped: false, configError: null }), waitOptions: { read: noRead } });
  assert.equal(code, 3);
  assert.equal(r.calls[0]?.detached, false);
});

test('handover: a follower whose lease another process took starts nothing, and one that cannot start the next exits 1 with the lease left to expire', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const quiet = async () => ({ sent: 0, failed: 0, gaveUp: [], skipped: false, configError: null });
  // The next process cannot be started: the lease stays this process's handover, and expires.
  const failing = relay(sb, id, null);
  const code = await followLoop(sb.paths, { id, env: sb.env, write: () => {}, version: OLD, installed: newer, relay: failing.start, deliver: quiet, waitOptions: { read: noRead } });
  assert.equal(code, 1);
  const kept = followerReport(sb.paths, Date.now())[0]!;
  assert.equal(kept.pid, process.pid);
  assert.equal(kept.state, 'handover');
  assert.equal(followerReport(sb.paths, Date.now() + HANDOVER_MS + 1).length, 0, 'it expires, and the next turn end starts a follower of the installed version');

  // Another process took the lease meanwhile: nothing is started, nothing is overwritten.
  releaseLease(sb.paths, id);
  fs.rmSync(leasePath(sb.paths, id), { force: true });
  const taken = relay(sb, id);
  let first = true;
  const code2 = await followLoop(sb.paths, {
    id,
    env: sb.env,
    write: () => {},
    version: OLD,
    installed: newer,
    relay: taken.start,
    deliver: quiet,
    wait: async (paths, o) => {
      const out = await wait(paths, o);
      if (first) {
        first = false;
        fs.writeFileSync(leasePath(sb.paths, id), JSON.stringify({ pid: NEXT_PID, beat: new Date().toISOString(), since: new Date().toISOString(), kind: 'shell', version: NEW }));
      }
      return out;
    },
    waitOptions: { read: noRead },
  });
  assert.equal(code2, 0);
  assert.equal(taken.calls.length, 0);
  assert.equal(followerReport(sb.paths, Date.now())[0]?.pid, NEXT_PID);
});

test('handover: a shell follower on the installed version goes on reading and starts nothing', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const r = relay(sb, id);
  const code = await followLoop(sb.paths, {
    id,
    env: sb.env,
    write: () => {},
    version: OLD,
    installed: () => ({ version: OLD, root: NEW_ROOT }),
    relay: r.start,
    deliver: async () => ({ sent: 0, failed: 0, gaveUp: [], skipped: false, configError: null }),
    wait: async (_p, o) => ({ kharos: 'wait', id, changed: true, key: 'end:finished', state: 'finished', notice: null, url: null, waited_s: 0, reads: 0, reader_cost_usd: 0, report: '', ...(o.version === OLD ? {} : { error: 'no seam' }) }),
  });
  assert.equal(code, 0);
  assert.equal(r.calls.length, 0);
});

test('handover: followers of different versions never share a reader', () => {
  const sb = sandbox();
  assert.notEqual(readerGroup(sb.env, OLD), readerGroup(sb.env, NEW));
  assert.equal(readerGroup(sb.env, NEW), readerGroup({ ...sb.env }, NEW));
  assert.equal(readerGroup(sb.env), readerGroup(sb.env, RUNNING_VERSION));
});

const ACCOUNT = () => readAuthStatus(sandbox().env)?.account ?? null;
const noDeliver = async () => ({ sent: 0, failed: 0, gaveUp: [], skipped: false, configError: null });
const neverFire: Fire = async () => assert.fail('a dispatcher that hands over fires nothing');

/** One slot taken by an open session, a launch queued behind it, and the slot freed: the dispatcher has a launch to fire. */
function queuedLaunch(sb: Sandbox): string {
  const open = openOne(sb);
  writeConfig(sb, { watch: { max_open: 1 } });
  const id = prepare(sb.paths, { instruction: 'Fix the typo.', claude_session: 'person', now: T0 + MIN, env: sb.env, heads: () => HEADS_OK, queue: true }).id;
  updateRegistry(sb.paths, (reg) => {
    reg.sessions[open]!.state = 'finished';
  });
  return id;
}

test('handover: a dispatcher with work left passes its mark to the new version, with the launches it waits to retry', async () => {
  const sb = sandbox();
  const id = queuedLaunch(sb);
  const spawned: { args: string[]; root: string | undefined }[] = [];
  const lines = await dispatchQueued(sb.paths, { env: sb.env, fire: neverFire, spawner: (args, _log, _env, root) => (spawned.push({ args, root }), NEXT_PID), account: ACCOUNT, deliver: noDeliver, version: OLD, installed: newer });
  assert.deepEqual(spawned, [{ args: ['dispatch'], root: NEW_ROOT }]);
  assert.match(lines.join('\n'), /handed over to kharos 0\.7\.0/);
  const mark = readDispatch(sb.paths)!;
  assert.equal(mark.pid, NEXT_PID, 'its mark is kept, for the new one');
  assert.equal(mark.version, NEW);
  assert.equal(loadRegistry(sb.paths).sessions[id]?.step, 'queued');

  // One that waits for a retry passes it on.
  fs.rmSync(path.join(sb.paths.state, 'dispatch.json'));
  updateRegistry(sb.paths, (reg) => {
    reg.sessions[id]!.queue!.next_try_at = new Date(Date.now() + 10 * MIN).toISOString();
  });
  const again: { args: string[]; root: string | undefined }[] = [];
  await dispatchQueued(sb.paths, { env: sb.env, fire: neverFire, spawner: (args, _log, _env, root) => (again.push({ args, root }), NEXT_PID), account: ACCOUNT, deliver: noDeliver, version: OLD, installed: newer, retry: [id as string] });
  assert.deepEqual(again, [{ args: ['dispatch', '--retry', id], root: NEW_ROOT }]);
});

/** Ends a dispatcher that would wait for a retry. */
const stop = async (): Promise<void> => {
  throw new Error('stop');
};

test('handover: a dispatcher on the installed version, with nothing left, or whose successor cannot start, goes on as it was', async () => {
  const sb = sandbox();
  const id = queuedLaunch(sb);
  const spawned: string[][] = [];
  const opened: string[] = [];
  const fire: Fire = async (_p, fid) => (opened.push(fid), { ok: false, error: 'no', said: null, denied: [] });
  // Same version: it fires.
  await dispatchQueued(sb.paths, { env: sb.env, fire, spawner: (a) => (spawned.push(a), process.pid), account: ACCOUNT, deliver: noDeliver, version: OLD, installed: () => ({ version: OLD, root: NEW_ROOT }), wait: stop }).catch(() => {});
  assert.deepEqual(opened.slice(0, 1), [id]);
  assert.equal(spawned.some((a) => a[0] === 'dispatch'), false);
  // A newer install whose process cannot start: it keeps its version and fires.
  const sb2 = sandbox();
  const id2 = queuedLaunch(sb2);
  const opened2: string[] = [];
  const lines = await dispatchQueued(sb2.paths, {
    env: sb2.env,
    fire: async (_p, fid) => (opened2.push(fid), { ok: false, error: 'no', said: null, denied: [] }),
    spawner: () => null,
    account: ACCOUNT,
    deliver: noDeliver,
    version: OLD,
    installed: newer,
    wait: stop,
  }).catch(() => [] as string[]);
  assert.equal(opened2[0], id2);
  void lines;
});

const DEPS: Deps = {
  claudeVersion: () => '2.1.332 (Claude Code)',
  auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'pro', account: 'sha256:x' }),
  heads: () => HEADS_OK,
  ownerType: () => 'User',
  settings: () => ({ status: 'absent' }),
  hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
  managedPolicy: () => ({ status: 'absent', file: '/home/person/.claude/remote-settings.json' }),
  setupScript: () => ({ status: 'absent' }),
  repoRole: () => 'admin',
};

const at = (version: string) => () => ({ version, root: NEW_ROOT });

test('handover: the list and the doctor say which live process runs an older kharos than the installed one', () => {
  const sb = sandbox();
  const id = openOne(sb);
  takeLease(sb.paths, id, T0 + 30_000, process.pid, 'shell', OLD);
  const now = T0 + 40_000;
  const notes = versionNotes(sb.paths, now, at(NEW));
  assert.equal(notes.length, 1);
  assert.match(notes[0]!.detail, /^the follower of k-0001 \(process \d+\) runs kharos 0\.6\.1 and 0\.7\.0 is installed: it hands over to it by itself/);
  assert.equal(notes[0]!.fix, null);
  assert.match(followerSummary(sb.paths, now, at(NEW)).details.join('\n'), /hands over to it by itself/);
  assert.match(listModel(sb.paths, { all: false, now, installed: at(NEW) }).details.join('\n'), /runs kharos 0\.6\.1/);
  // On the installed version, nothing is said.
  assert.deepEqual(versionNotes(sb.paths, now, at(OLD)), []);
  assert.equal(listModel(sb.paths, { all: false, now, installed: () => null }).details.some((d) => /kharos 0\.6\.1/.test(d)), false);

  // A lease from 0.6.1 or older has no version: it cannot hand over, and says how to move it.
  fs.writeFileSync(leasePath(sb.paths, id), JSON.stringify({ pid: process.pid, beat: new Date(now).toISOString(), since: new Date(now).toISOString(), kind: 'shell' }));
  const old = versionNotes(sb.paths, now, at(NEW))[0]!;
  assert.match(old.detail, /runs kharos 0\.6\.1 or older, which cannot hand over: it keeps that version until it ends, and nothing is lost/);
  assert.match(old.fix ?? '', new RegExp(`kill ${process.pid}`));
  const text = formatChecks(runDoctor(sb.paths, { now, env: sb.env, installed: at(NEW) }, DEPS), { look: WIDE, verbose: true });
  assert.match(text, /^  info  kharos processes: the follower of k-0001 \(process \d+\) runs kharos 0\.6\.1 or older/m);
  assert.match(text, /kill \d+/);
  assert.doesNotMatch(formatChecks(runDoctor(sb.paths, { now, env: sb.env, installed: at(OLD) }, DEPS), { look: WIDE, verbose: true }), /kharos processes/);
});

test('handover: a process from another install is judged by that install, not by the one that lists it', () => {
  const sb = sandbox();
  const id = openOne(sb);
  const now = T0 + 40_000;
  const other = path.join(sb.dir, 'npm', 'node_modules', 'kharos');
  takeLease(sb.paths, id, T0 + 30_000, process.pid, 'shell', OLD, other);
  writeMark(sb.paths, process.pid, now, OLD, other);
  // The lister's own install has NEW; the other install still has OLD, so neither process hands over and nothing is promised.
  const lister = (root?: string) => ({ version: root === other ? OLD : NEW, root: root ?? NEW_ROOT });
  assert.deepEqual(versionNotes(sb.paths, now, lister), []);
  assert.equal(listModel(sb.paths, { all: false, now, installed: lister }).details.some((d) => /hands over/.test(d)), false);
  // Once the other install has NEW too, both hand over by themselves.
  const updated = versionNotes(sb.paths, now, () => ({ version: NEW, root: other }));
  assert.equal(updated.length, 2);
  assert.match(updated[0]!.detail, /^the follower of k-0001 .* runs kharos 0\.6\.1 and 0\.7\.0 is installed: it hands over to it by itself/);
  assert.match(updated[1]!.detail, /^the queue dispatcher .* runs kharos 0\.6\.1 and 0\.7\.0 is installed: it hands over to it by itself/);
});
