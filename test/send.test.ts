import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { readAuthStatus } from '../src/account.ts';
import { close, sendMessage } from '../src/commands.ts';
import { readOutbox } from '../src/events.ts';
import { followLoop, health, sendAndFollow, type Spawner } from '../src/follow.ts';
import { postToolUse, preToolUse, type HookInput } from '../src/hook.ts';
import { prepare } from '../src/launch.ts';
import { followerReport, liveFollowers, takeLease } from '../src/lease.ts';
import { activeCount, loadRegistry } from '../src/registry.ts';
import { acknowledge, type Reader, type WaitOutcome } from '../src/wait.ts';
import { fixture, HEADS_OK, response, sandbox, T0, withReport, writeConfig, type Sandbox } from './helpers.ts';

const SID = 'cse_01TESTSESSIONAAAAAAAAAAA';
const TRIG = 'trig_01TESTROUTINEAAAAAAAAAAA';
const MIN = 60_000;
const at = (iso: string) => Date.parse(iso);

function h(ti: Record<string, unknown>, tool_response?: unknown, session = 'launcher'): HookInput {
  return { hook_event_name: tool_response === undefined ? 'PreToolUse' : 'PostToolUse', session_id: session, tool_name: 'RemoteTrigger', tool_input: ti, tool_response };
}

/** The fixture's log: a session that ends with KHAROS-DONE at 19:03:24, then the final report kharos asked for. */
const ENDED = `${withReport(fixture('log-question-background-done.txt'))}\n`;

/** A session whose run started, with its session id known. */
function launched(sb: Sandbox): string {
  writeConfig(sb);
  const id = prepare(sb.paths, { instruction: 'Fix the typo.', claude_session: 'launcher', now: T0, env: sb.env, heads: () => HEADS_OK }).id;
  const pre = preToolUse(sb.ctx(T0), h({ action: 'create', body: { kharos_launch: id } }));
  postToolUse(sb.ctx(T0), h((pre?.hookSpecificOutput as any).updatedInput, response(200, { trigger: { id: TRIG } })));
  preToolUse(sb.ctx(T0), h({ action: 'run', trigger_id: TRIG }));
  postToolUse(sb.ctx(T0), h({ action: 'run', trigger_id: TRIG }, response(200, { session_id: SID })));
  return id;
}

/** A session that ended, as its follower left it: the end read, and its alert handed on. */
function endedOne(sb: Sandbox): string {
  const id = launched(sb);
  read(sb, at('2026-11-25T19:05:00Z'), ENDED);
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'finished');
  acknowledge(sb.paths, { id, alerts: s.unacked } as WaitOutcome, 'shell', at('2026-11-25T19:05:00Z'));
  assert.equal(activeCount(loadRegistry(sb.paths)), 0);
  return id;
}

function read(sb: Sandbox, now: number, page: string): void {
  postToolUse(sb.ctx(now), h({ action: 'get_run_log', session_id: SID }, response(200, { session_id: SID, next_cursor: null }, page), 'reader'));
}

/** A reader that serves the page `log` gives at the time of the read. */
function reader(sb: Sandbox, log: (now: number) => string): Reader {
  return async (_paths, rs, _env, now) => {
    for (const r of rs) {
      if (r.action === 'get_run_log') read(sb, now, log(now));
      else postToolUse(sb.ctx(now), h({ action: 'list_runs', ...r.params }, response(200, { data: [{ id: SID, status: 'running' }] }), 'reader'));
    }
    return { ok: true, cost_usd: 0.0002 * rs.length, error: null };
  };
}

const account = () => readAuthStatus(sandbox().env)?.account ?? null;

// The person asks for the report again at 19:10:00; the log shows the message only from 19:10:40 on.
const ASKED = '[2026-11-25T19:10:00.100000Z] user: Send part 1 of your final report again.\n[2026-11-25T19:10:00.300000Z] init: model=claude-sonnet-5-5 cwd=/home/user\n';
const REPLY =
  '[2026-11-25T19:10:05.200000Z] assistant: KHAROS-PART 1/1 BANANA AVOCADO, the whole report.\n' +
  '[2026-11-25T19:10:06.400000Z] assistant: KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"report sent again"}\n' +
  '[2026-11-25T19:10:06.500000Z] result: success is_error=false turns=1 duration=6s — KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"report sent again"}\n';

test('send: a message to an ended session starts a follower, which reads the reply and the next end, and the slot frees again', async () => {
  const sb = sandbox();
  const id = endedOne(sb);
  const calls: string[][] = [];
  // The spawned process gets the lease under its pid: this test's own process, so it counts as live.
  const spawner: Spawner = (args) => (calls.push(args), process.pid);
  const sentAt = at('2026-11-25T19:10:00Z');

  const out = sendAndFollow(sb.paths, id, 'Send part 1 of your final report again.', sb.env, spawner, () => sentAt);
  assert.equal(fs.readFileSync(`${sb.dir}/sent.txt`, 'utf8'), 'Send part 1 of your final report again.');
  assert.match(out, /^sent to k-0001; its reply shows on the next read\.$/m);
  assert.match(out, /^It had finished, and runs again: it holds a watch\.max_open slot while it runs \(1 of 10 in use\)\.$/m);
  assert.match(out, /^No follower read k-0001, so a follower process reads it now \(pid \d+\) until it ends, and writes each change to .*k-0001\.follower\.log\.$/m);
  assert.deepEqual(calls, [['follow', id]]);
  assert.deepEqual(followerReport(sb.paths, sentAt).map((f) => [f.id, f.kind]), [[id, 'shell']]);
  assert.equal(health(sb.paths, sentAt).ok, true, 'the reopened session counts as followed');
  assert.equal(loadRegistry(sb.paths).sessions[id]!.state, 'running');

  // The follower's loop, on a fake clock, with reads that see the message only 40 s after it was sent.
  let t = sentAt + 1_000;
  const log = (now: number) => (now < at('2026-11-25T19:10:40Z') ? ENDED : ENDED + ASKED + REPLY);
  const lines: WaitOutcome[] = [];
  const code = await followLoop(sb.paths, {
    id,
    env: sb.env,
    write: (line) => lines.push(JSON.parse(line) as WaitOutcome),
    waitOptions: {
      now: () => t,
      sleep: async (ms) => {
        t += ms;
      },
      read: async (p, r, e, n, ms) => {
        t += 4_000;
        return reader(sb, log)(p, r, e, n + 4_000, ms);
      },
      account,
    },
    sleep: async () => {},
    deliver: async () => ({ sent: 0, failed: 0, gaveUp: [], skipped: false, configError: null }),
  });
  assert.equal(code, 0);
  const end = lines.at(-1)!;
  assert.equal(end.key, 'end:finished');
  assert.deepEqual(end.result, { status: 'ok', pr: null, branch: null, summary: 'report sent again' });
  assert.equal(lines.length, 1, 'the reads before the message showed changed nothing');
  assert.ok(t >= at('2026-11-25T19:10:40Z'), 'the follower read on until the log showed the reply');

  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'finished');
  assert.equal(s.sent, null);
  assert.equal(activeCount(loadRegistry(sb.paths)), 0, 'the next end frees the slot again');
  assert.equal(liveFollowers(sb.paths, t).size, 0, 'the follower gave the lease back at the end');
  // One end for each turn that ended, none for a read that still showed the old end.
  assert.deepEqual(readOutbox(sb.paths).map((x) => x.event.event), ['session.opened', 'session.finished', 'session.finished']);
});

test('send: a read that still finds the old end keeps the session running until its log shows the message, however long that takes', () => {
  const sb = sandbox();
  const id = endedOne(sb);
  const sentAt = at('2026-11-25T19:10:00Z');
  sendMessage(sb.paths, id, 'Send part 1 of your final report again.', sb.env, sentAt);
  assert.equal(loadRegistry(sb.paths).sessions[id]!.sent?.at, new Date(sentAt).toISOString());

  read(sb, sentAt + MIN, ENDED);
  let s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'running');
  assert.ok(s.sent, 'still waiting for the message');
  assert.equal(activeCount(loadRegistry(sb.paths)), 1);

  // The message never shows: no time restores the old end. The silence is a warning, and the slot stays held.
  read(sb, sentAt + 6 * 60 * MIN, ENDED);
  s = loadRegistry(sb.paths).sessions[id]!;
  assert.deepEqual([s.state, s.notice?.event], ['silent', 'session.silent_severe']);
  assert.ok(s.sent);
  assert.equal(activeCount(loadRegistry(sb.paths)), 1);
  assert.deepEqual(readOutbox(sb.paths).map((x) => x.event.event), ['session.opened', 'session.finished', 'session.silent_severe']);

  // It shows at last, with the reply: the session ends again.
  read(sb, sentAt + 6 * 60 * MIN + MIN, ENDED + ASKED + REPLY);
  s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.sent, null);
  assert.equal(s.state, 'finished');
  assert.equal(activeCount(loadRegistry(sb.paths)), 0);
});

test('send: a reopened session that list_runs saw archived runs on until its log shows the message', () => {
  const sb = sandbox();
  const id = endedOne(sb);
  postToolUse(sb.ctx(at('2026-11-25T19:08:00Z')), h({ action: 'list_runs', trigger_id: TRIG }, response(200, { data: [{ id: SID, status: 'archived' }] }), 'reader'));
  assert.ok(loadRegistry(sb.paths).sessions[id]!.archived_at, 'list_runs saw it archived');
  const sentAt = at('2026-11-25T19:10:00Z');
  sendMessage(sb.paths, id, 'Send part 1 of your final report again.', sb.env, sentAt);
  read(sb, sentAt + MIN, ENDED);
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'running', 'an archive seen before the message does not end the reopened session');
  assert.deepEqual(readOutbox(sb.paths).map((x) => x.event.event), ['session.opened', 'session.finished']);
});

test('send: list_runs still showing a reopened session archived does not end it before the message shows', () => {
  const sb = sandbox();
  const id = endedOne(sb);
  const sentAt = at('2026-11-25T19:10:00Z');
  sendMessage(sb.paths, id, 'Send part 1 of your final report again.', sb.env, sentAt);
  postToolUse(sb.ctx(sentAt + 30_000), h({ action: 'list_runs', trigger_id: TRIG }, response(200, { data: [{ id: SID, status: 'archived' }] }), 'reader'));
  read(sb, sentAt + MIN, ENDED);
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'running');
  assert.deepEqual(readOutbox(sb.paths).map((x) => x.event.event), ['session.opened', 'session.finished']);
});

test('send: a session archived without an end mark, reopened, is not asked about or closed for its old turn before the message shows', () => {
  const sb = sandbox();
  const id = launched(sb);
  const unmarked =
    '[2026-11-25T18:57:37.000000Z] user: Fix the typo.\n' +
    '[2026-11-25T18:57:40.000000Z] init: model=claude-sonnet-5-5 cwd=/home/user\n' +
    '[2026-11-25T18:58:00.000000Z] assistant: Fixed the typo.\n' +
    '[2026-11-25T18:58:00.100000Z] result: success is_error=false turns=1 duration=20s — Fixed the typo.\n';
  postToolUse(sb.ctx(at('2026-11-25T18:59:00Z')), h({ action: 'list_runs', trigger_id: TRIG }, response(200, { data: [{ id: SID, status: 'archived' }] }), 'reader'));
  read(sb, at('2026-11-25T18:59:01Z'), unmarked);
  const ended = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(ended.state, 'ended_unmarked');
  acknowledge(sb.paths, { id, alerts: ended.unacked } as WaitOutcome, 'shell', at('2026-11-25T18:59:01Z'));
  const before = readOutbox(sb.paths).length;

  const sentAt = at('2026-11-25T19:10:00Z');
  sendMessage(sb.paths, id, 'Fix the second typo too.', sb.env, sentAt);
  read(sb, sentAt + MIN, unmarked);
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'running');
  assert.equal(s.step, 'open');
  assert.equal(s.end_probe_due, null, 'no question about the turn before the message');
  assert.equal(readOutbox(sb.paths).length, before, 'no alert for the turn before the message');
});

test('send: the message showing in the log ends the reopening, even before the reply', () => {
  const sb = sandbox();
  const id = endedOne(sb);
  const sentAt = at('2026-11-25T19:10:00Z');
  sendMessage(sb.paths, id, 'Send part 1 of your final report again.', sb.env, sentAt);
  read(sb, sentAt + 30_000, ENDED + ASKED);
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.sent, null);
  assert.notEqual(s.state, 'finished', 'the old end mark is before the message, so it no longer counts');
});

test('send: an open session that a follower reads, or a closed one, gets no second follower', () => {
  const sb = sandbox();
  const id = endedOne(sb);
  const calls: string[][] = [];
  const spawner: Spawner = (args) => (calls.push(args), process.pid);
  const t = at('2026-11-25T19:10:00Z');
  // A follower agent reads it already.
  takeLease(sb.paths, id, t, process.pid, 'agent');
  const out = sendAndFollow(sb.paths, id, 'Send part 1 of your final report again.', sb.env, spawner, () => t);
  assert.doesNotMatch(out, /follower/);
  assert.equal(calls.length, 0);

  const other = sandbox();
  const closed = endedOne(other);
  close(other.paths, closed, t, null);
  const said = sendAndFollow(other.paths, closed, 'Hello again.', other.env, spawner, () => t);
  assert.equal(said, 'sent to k-0001; its reply shows on the next read.');
  assert.equal(calls.length, 0);
  assert.equal(loadRegistry(other.paths).sessions[closed]!.step, 'closed');
});

test('send: a message to a session waiting on a permission prompt leaves it waiting on the person, without a slot', () => {
  const sb = sandbox();
  const id = launched(sb);
  const log = fixture('log-permission-prompt.txt').split('\n').filter((l) => !l.includes('20:22:04')).join('\n');
  read(sb, at('2026-11-25T20:21:00Z'), log);
  assert.equal(loadRegistry(sb.paths).sessions[id]!.state, 'waiting_permission');
  const out = sendMessage(sb.paths, id, 'Skip step 2.', sb.env, at('2026-11-25T20:22:00Z'));
  assert.match(out, /waiting on a permission request, which a message does not answer/);
  // The message queues behind the prompt in the log; the prompt is still the person's to answer.
  for (const [now, page] of [[at('2026-11-25T20:22:30Z'), log], [at('2026-11-25T20:23:00Z'), fixture('log-permission-prompt.txt')]] as const) {
    read(sb, now, page);
    const s = loadRegistry(sb.paths).sessions[id]!;
    assert.deepEqual([s.state, s.notice?.event, s.sent ?? null], ['waiting_permission', 'session.waiting_permission', null]);
    assert.equal(activeCount(loadRegistry(sb.paths)), 0);
  }
});
