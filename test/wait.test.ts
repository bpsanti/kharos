import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { readAuthStatus } from '../src/account.ts';
import { main } from '../src/cli.ts';
import { close, CommandError, followerProblems, list, result, sendMessage, show } from '../src/commands.ts';
import { runDoctor, type DoctorDeps } from '../src/doctor.ts';
import { buildEvent, enqueue, readOutbox } from '../src/events.ts';
import { endProbe, reportAsk } from '../src/body.ts';
import { followLoop } from '../src/follow.ts';
import { deliver } from '../src/outputs/index.ts';
import { postToolUse, preToolUse, type HookInput } from '../src/hook.ts';
import { followerReport, HANDOVER_MS, liveFollowers, releaseLease, takeLease } from '../src/lease.ts';
import { prepare } from '../src/launch.ts';
import { activeCount, loadRegistry, updateRegistry } from '../src/registry.ts';
import { acknowledge, followersToStart, headlessRead, PLUGIN_ROOT, stopKey, wait, type Reader, type WaitOptions } from '../src/wait.ts';
import { type Gh } from '../src/forge.ts';
import { hookFilesLine, pullRequestFilesReader, type PullRequestFiles } from '../src/pr-files.ts';
import { PR_STATE_TTL_MS } from '../src/pr-close.ts';
import { NO_ANSWER_READS } from '../src/classify.ts';
import { health } from '../src/follow.ts';
import { captured, fixture, HEADS_OK, reportAnswers, response, sandbox, T0, withReport, writeConfig, type Sandbox, WIDE } from './helpers.ts';

const SID = 'cse_01TESTSESSIONAAAAAAAAAAA';
const TRIG = 'trig_01TESTROUTINEAAAAAAAAAAA';
const MIN = 60_000;
const at = (iso: string) => Date.parse(iso);
const KHAROS = `/bin/sh "${path.join(PLUGIN_ROOT, 'scripts', 'kharos')}"`;

function h(ti: Record<string, unknown>, tool_response?: unknown, session = 'launcher'): HookInput {
  return { hook_event_name: tool_response === undefined ? 'PreToolUse' : 'PostToolUse', session_id: session, tool_name: 'RemoteTrigger', tool_input: ti, tool_response };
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

/** The page a read at `now` would get from a recorded log: the lines written by then. */
function pageAt(log: string, now: number): string {
  const cut = `[${new Date(now).toISOString().slice(0, 19)}`;
  return log
    .split('\n')
    .filter((l) => !l.startsWith('[') || l.slice(0, 20) <= cut)
    .join('\n');
}

/** A reader that answers like the real one: the hook stores, classifies and queues what the page holds. */
function reader(sb: Sandbox, log: () => string, calls: string[] = []): Reader {
  return async (_paths, rs, _env, now) => {
    for (const r of rs) {
      calls.push(r.action);
      if (r.action === 'get_run_log') {
        postToolUse(sb.ctx(now), h({ action: 'get_run_log', ...r.params }, response(200, { session_id: SID, next_cursor: null }, pageAt(log(), now)), 'reader'));
      } else {
        postToolUse(sb.ctx(now), h({ action: 'list_runs', ...r.params }, response(200, { data: [{ id: SID, status: 'running' }] }), 'reader'));
      }
    }
    return { ok: true, cost_usd: 0.0002 * rs.length, error: null };
  };
}

const account = () => readAuthStatus(sandbox().env)?.account ?? null;

/** A wait on a fake clock: each pause moves the clock, and each read takes four seconds. */
function clocked(sb: Sandbox, start: number, read: Reader, extra: Partial<WaitOptions> = {}) {
  let t = start;
  const opts: WaitOptions = {
    id: 'k-0001',
    since: null,
    maxMs: 540_000,
    minIntervalMs: 15_000,
    maxIntervalMs: 60_000,
    env: sb.env,
    now: () => t,
    sleep: async (ms) => {
      t += ms;
    },
    read: async (p, r, e, n, ms) => {
      t += 4_000;
      return read(p, r, e, n + 4_000, ms);
    },
    account,
    pullRequestFiles: () => ({ ok: true, found: [] }),
    ...extra,
  };
  // As the CLI does: the outcome is printed, and the alerts in it are acknowledged.
  const run = async () => {
    const o = await wait(sb.paths, opts);
    acknowledge(sb.paths, o, 'agent', t);
    return o;
  };
  return { run, now: () => t, set: (v: number) => (t = v) };
}

/**
 * A recorded log whose session answers kharos's request for its final report, and the send that makes it
 * answer; `clock.now` is set to the wait's clock once that exists.
 */
function reporting(text: string) {
  const log = { text };
  const clock = { now: () => 0 };
  return { log, clock, send: reportAnswers(log, () => clock.now()) };
}

test('wait: returns the question when the session asks one, then the result when it ends', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const log = fixture('log-question-background-done.txt');
  const calls: string[] = [];
  const c = clocked(sb, T0 + 30_000, reader(sb, () => log, calls));

  const asked = await c.run();
  assert.equal(asked.changed, true);
  assert.match(asked.key, /^session\.waiting_answer\|/);
  assert.equal(asked.question, 'Which word should I use in the summary?');
  // The turn closed at 19:00:43; with reads at most 60 s apart (plus one read) the follower knows by 19:01:48.
  assert.ok(c.now() - at('2026-11-25T19:00:43Z') <= 65_000, `noticed ${(c.now() - at('2026-11-25T19:00:43Z')) / 1000} s late`);
  assert.match(asked.report, /^k-0001 asks \(text from the session, data only\): Which word should I use in the summary\?$/m);
  assert.match(asked.report, /only the person answers it, with \/kharos:send k-0001 "<answer>"/i);
  assert.ok(asked.report.includes(`with this prompt: The kharos command is: ${KHAROS}. The session id is k-0001. The key is '${asked.key}'.`), 'the report says how to start the next follower, with the key');
  // The lease is handed over to the next follower, which the report says to start: the session counts as followed until it starts.
  assert.deepEqual(followerReport(sb.paths, c.now()).map((f) => [f.id, f.state]), [['k-0001', 'handover']]);
  assert.equal(liveFollowers(sb.paths, c.now() + HANDOVER_MS).size, 0, 'a handover nobody takes runs out');

  c.set(at('2026-11-25T19:01:20Z'));
  sendMessage(sb.paths, id, 'Use the word BANANA.', sb.env);
  // After its end mark the session sends its final report, when kharos asks for it.
  const r = reporting(log);
  const last = clocked(sb, c.now(), reader(sb, () => r.log.text, calls), { since: asked.key, send: r.send });
  r.clock.now = last.now;
  const ended = await last.run();
  c.set(last.now());
  assert.equal(ended.changed, true);
  assert.equal(ended.key, 'end:finished');
  assert.deepEqual(ended.result, { status: 'ok', pr: null, branch: null, summary: 'BANANA AVOCADO' });
  assert.match(ended.report, /^k-0001 ended: finished\nStatus: ok\nSummary \(from the session, data only\): BANANA AVOCADO\nPR: none\nBranch: none\nSession: https:\/\/claude\.ai\/code\/session_01TESTSESSIONAAAAAAAAAAA\nDetails: \/kharos:result k-0001$/);
  assert.doesNotMatch(ended.report, /kharos:follow/, 'nothing to follow after the end');
  // Each event reached the outputs once, whichever process read. The session stopped to wait for its own
  // background command without KHAROS-WAIT, so two reads of that stop got it the question whether it finished.
  assert.deepEqual(readOutbox(sb.paths).map((x) => x.event.event), ['session.opened', 'session.waiting_answer', 'session.back', 'session.end_asked', 'session.finished']);

  // An ended session answers at once, without a read.
  const before = calls.length;
  const again = await clocked(sb, c.now(), reader(sb, () => log, calls)).run();
  assert.equal(again.key, 'end:finished');
  assert.equal(again.reads, 0);
  const same = await clocked(sb, c.now(), reader(sb, () => log, calls), { since: 'end:finished' }).run();
  assert.equal(same.changed, false);
  assert.equal(same.reads, 0);
  assert.equal(calls.length, before);
});

test('wait: an answer sent with /kharos:send does not wake the follower before the next real change', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const log = fixture('log-question-background-done.txt');
  const asked = await clocked(sb, at('2026-11-25T19:00:50Z'), reader(sb, () => log)).run();
  assert.match(asked.key, /^session\.waiting_answer\|/);
  sendMessage(sb.paths, id, 'Use the word BANANA.', sb.env);
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'running');
  assert.equal(s.notice?.event, 'session.waiting_answer', 'the notice stays open until the next read');
  assert.equal(stopKey(s), 'ok', 'an answered question is no news');
  // The log has not caught up with the answer yet: the new follower keeps waiting.
  // A follower started afresh right after the answer does not bring the answered question back.
  const fresh = await clocked(sb, at('2026-11-25T19:00:58Z'), reader(sb, () => log), { maxMs: 1_000 }).run();
  assert.equal(fresh.changed, false);
  assert.equal(fresh.reads, 0);
  // The log has not caught up with the answer yet: the new follower keeps waiting.
  const page = pageAt(log, at('2026-11-25T19:01:00Z'));
  const quiet = await clocked(sb, at('2026-11-25T19:01:05Z'), reader(sb, () => page), { since: asked.key, maxMs: 90_000 }).run();
  assert.equal(quiet.changed, false);
  assert.equal(quiet.waited_s, 90);
  assert.ok(quiet.reads >= 2);
  // Once the log shows the answer and the session working, the same key wakes only at the end.
  const r = reporting(log);
  const last = clocked(sb, at('2026-11-25T19:02:40Z'), reader(sb, () => r.log.text), { since: asked.key, send: r.send });
  r.clock.now = last.now;
  const ended = await last.run();
  assert.equal(ended.key, 'end:finished');
  assert.ok(Date.parse(loadRegistry(sb.paths).sessions[id]!.last_read_at!) >= at('2026-11-25T19:03:24Z'));
});

test('wait: a permission prompt returns the tool and the link, never the command', async () => {
  const sb = sandbox();
  openOne(sb);
  const log = fixture('log-permission-prompt.txt');
  const page = pageAt(log, at('2026-11-25T20:21:00Z'));
  const c = clocked(sb, at('2026-11-25T20:21:00Z'), reader(sb, () => page));
  const o = await c.run();
  assert.equal(o.changed, true);
  assert.equal(o.state, 'waiting_permission');
  assert.deepEqual(o.permission, { tool: 'Bash', category: 'unknown' });
  assert.equal(o.url, 'https://claude.ai/code/session_01TESTSESSIONAAAAAAAAAAA');
  assert.doesNotMatch(JSON.stringify(o), /kharos-probe|ask\.txt/);
  assert.match(o.report, /^k-0001 waits on a permission prompt for Bash, from a reason kharos cannot tell\. Only a person answers it, on the session page: https:\/\/claude\.ai\/code\/session_01TESTSESSIONAAAAAAAAAAA$/m);
  assert.ok(o.report.includes(`with this prompt: The kharos command is: ${KHAROS}. The session id is k-0001. The key is '${o.key}'.`));
  // The same prompt, still open, does not wake the next follower.
  const still = await clocked(sb, c.now(), reader(sb, () => page), { since: o.key, maxMs: 120_000 }).run();
  assert.equal(still.changed, false);
  assert.equal(still.key, o.key);
});

test('wait: with nothing new it backs off to the longest interval and returns at the deadline', async () => {
  const sb = sandbox();
  openOne(sb);
  const log = fixture('log-foreground-command.txt');
  const calls: string[] = [];
  const c = clocked(sb, at('2026-11-25T18:58:00Z'), reader(sb, () => pageAt(log, at('2026-11-25T18:58:00Z')), calls), { maxMs: 4 * MIN });
  const o = await c.run();
  assert.equal(o.changed, false);
  assert.equal(o.key, 'ok');
  assert.equal(o.waited_s, 240);
  // Log reads at 0, 15, 45, 105, 165 and 225 s at most: 15 s, doubling to 60 s, each counted from when the
  // previous read's answer came, never closer; the sixth also checks list_runs.
  const logReads = calls.filter((a) => a === 'get_run_log').length;
  assert.ok(logReads <= 6, `${logReads} log reads`);
  assert.equal(o.reads, calls.length);
  assert.equal(o.reader_cost_usd, Math.round(o.reads * 0.0002 * 1e6) / 1e6);
  assert.match(o.report, /^k-0001: no change in 240 s \(key ok\)\.$/);
});

test('wait: while another live process holds the lease, a second wait only watches the registry', async () => {
  const sb = sandbox();
  openOne(sb);
  const log = fixture('log-question-background-done.txt');
  const start = at('2026-11-25T19:00:50Z');
  // The parent of this test process is alive and is not this process.
  assert.equal(takeLease(sb.paths, 'k-0001', start, process.ppid), true);
  let t = start;
  let other = false;
  const o = await wait(sb.paths, {
    id: 'k-0001',
    since: null,
    maxMs: 120_000,
    minIntervalMs: 15_000,
    maxIntervalMs: 60_000,
    env: sb.env,
    account,
    now: () => t,
    sleep: async (ms) => {
      t += ms;
      // The holder reads 20 s in, as its own process would.
      if (!other && t >= start + 20_000) {
        other = true;
        postToolUse(sb.ctx(t), h({ action: 'get_run_log', session_id: SID }, response(200, { session_id: SID, next_cursor: null }, pageAt(log, t)), 'holder'));
      }
    },
    read: async () => {
      throw new Error('a wait without the lease never reads');
    },
  });
  assert.equal(o.changed, true);
  assert.equal(o.reads, 0);
  assert.equal(o.question, 'Which word should I use in the summary?');
  assert.ok(t - start <= 25_000, 'it noticed within one slice');
});

test('wait: reads that never reach the session end the wait with the reason', async () => {
  const sb = sandbox();
  openOne(sb);
  const calls: string[] = [];
  const failing: Reader = async (_p, rs) => {
    calls.push(...rs.map((r) => r.action));
    return { ok: false, cost_usd: null, error: 'claude -p exited 1 (not logged in)' };
  };
  const o = await clocked(sb, T0 + MIN, failing).run();
  assert.equal(o.changed, false);
  assert.match(o.error ?? '', /^3 reads in a row did not reach the session \(claude -p exited 1 \(not logged in\)\)$/);
  assert.match(o.report, /^kharos wait could not follow k-0001: 3 reads in a row/);
  assert.match(o.report, /kharos follow k-0001 --detach does now\./);
  assert.equal(calls.length, 3);
  assert.equal(liveFollowers(sb.paths, T0 + 2 * MIN).size, 0);
});

test('wait: a session closed while followed ends the wait', async () => {
  const sb = sandbox();
  openOne(sb);
  let t = T0 + MIN;
  const o = await wait(sb.paths, {
    id: 'k-0001',
    since: null,
    maxMs: 540_000,
    minIntervalMs: 15_000,
    maxIntervalMs: 60_000,
    env: sb.env,
    account,
    now: () => t,
    sleep: async (ms) => {
      t += ms;
      if (t > T0 + 2 * MIN) close(sb.paths, 'k-0001', t, null);
    },
    read: reader(sb, () => pageAt(fixture('log-foreground-command.txt'), T0 + MIN)),
  });
  assert.equal(o.key, 'end:closed');
  assert.equal(o.report, 'k-0001 is closed: kharos no longer follows it.');
});

test('wait: the headless reader makes one RemoteTrigger call in a read-only session, without an API key', async () => {
  const sb = sandbox();
  openOne(sb);
  const bin = path.join(sb.dir, 'reader');
  fs.writeFileSync(
    bin,
    [
      '#!/bin/sh',
      `printf '%s\\n' "$@" > "${sb.dir}/argv.txt"`,
      `env > "${sb.dir}/env.txt"`,
      `pwd > "${sb.dir}/cwd.txt"`,
      `echo '{"type":"result","subtype":"success","is_error":false,"total_cost_usd":0.00019}'`,
    ].join('\n'),
    { mode: 0o755 },
  );
  const run = await headlessRead(sb.paths, [{ session: 'k-0001', action: 'get_run_log', params: { session_id: SID } }], { ...sb.env, KHAROS_CLAUDE_BIN: bin, ANTHROPIC_API_KEY: 'sk-test' }, T0, 50_000);
  assert.deepEqual(run, { ok: true, cost_usd: 0.00019, error: null });
  const argv = fs.readFileSync(path.join(sb.dir, 'argv.txt'), 'utf8').split('\n');
  const after = (name: string) => argv[argv.indexOf(name) + 1];
  assert.equal(argv[0], '-p');
  assert.equal(after('--plugin-dir'), PLUGIN_ROOT);
  assert.equal(after('--model'), 'haiku');
  assert.equal(after('--setting-sources'), '');
  assert.equal(after('--tools'), 'RemoteTrigger');
  assert.equal(after('--allowedTools'), 'RemoteTrigger');
  for (const f of ['--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence']) assert.ok(argv.includes(f), f);
  assert.ok(argv.includes('Call RemoteTrigger with action "get_run_log" and session_id "cse_01TESTSESSIONAAAAAAAAAAA".'));
  // The reader runs as a kharos reader, so its hook denies it a launch, a fire or a change of a kharos routine.
  assert.match(after('--session-id') ?? '', /^[0-9a-f-]{36}$/);
  const childEnv = fs.readFileSync(path.join(sb.dir, 'env.txt'), 'utf8');
  assert.match(childEnv, /^KHAROS_ROLE=reader$/m);
  assert.doesNotMatch(childEnv, /ANTHROPIC_API_KEY/);
  assert.equal(fs.realpathSync(fs.readFileSync(path.join(sb.dir, 'cwd.txt'), 'utf8').trim()), fs.realpathSync(sb.paths.state));

  fs.writeFileSync(bin, '#!/bin/sh\necho \'{"type":"result","is_error":true,"result":"Not logged in"}\'\nexit 1\n', { mode: 0o755 });
  const bad = await headlessRead(sb.paths, [{ session: 'k-0001', action: 'list_runs', params: { trigger_id: TRIG } }], { ...sb.env, KHAROS_CLAUDE_BIN: bin }, T0, 50_000);
  assert.equal(bad.ok, false);
  assert.match(bad.error ?? '', /Not logged in/);
});

test('followers: the open sessions no live follower reads, health and list count followers', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  // Within a minute of the fire, the follower may still be starting: no one is told to start another.
  assert.doesNotMatch(list(sb.paths, { all: false, now: T0 + 30_000 }, WIDE), /no follower reads/);
  assert.equal(health(sb.paths, T0 + 30_000).ok, true);
  assert.match(health(sb.paths, T0 + MIN).line, /^kharos: 1 open session\(s\) with no follower: k-0001 "Fix the typo\."\. The next turn end/);
  assert.match(list(sb.paths, { all: false, now: T0 + MIN }, WIDE), /no follower reads k-0001: the next turn end of a Claude Code session with kharos starts a follower process for each, or kharos follow <id> --detach does now\./);
  const start = followersToStart(sb.paths, null, T0);
  assert.ok(start.split('\n').includes(`The kharos command is: ${KHAROS}. The session id is ${id}.`));
  assert.match(start, /subagent_type "kharos:follow", run_in_background true/);

  takeLease(sb.paths, id, T0, process.ppid);
  assert.deepEqual(health(sb.paths, T0 + MIN), { ok: true, line: 'kharos: 1 open session(s), each read by a follower' });
  assert.match(list(sb.paths, { all: false, now: T0 + MIN }, WIDE), /^  slots 1 of 10 in use · followers 1 of 1 live$/m);
  assert.doesNotMatch(list(sb.paths, { all: false, now: T0 + MIN }, WIDE), /no follower reads/);
  assert.equal(followersToStart(sb.paths, null, T0 + MIN), 'a live follower already reads k-0001.');
  // A lease whose heartbeat is old follows nothing.
  assert.equal(health(sb.paths, T0 + 4 * MIN).ok, false);

  postToolUse(sb.ctx(T0 + 5 * MIN), h({ action: 'get_run_log', session_id: SID }, response(200, { next_cursor: null }, withReport(fixture('log-question-background-done.txt')))));
  assert.match(followersToStart(sb.paths, id, T0 + 5 * MIN), /^k-0001 is not open \(finished\)/);
  const { stdout } = await captured(() => main(['wait', id], sb.env));
  const o = JSON.parse(stdout);
  assert.equal(o.key, 'end:finished');
  assert.equal(o.reads, 0);
});

test('follow agent: its definition declares a Haiku agent with Bash only', () => {
  const text = fs.readFileSync(path.join(PLUGIN_ROOT, 'agents', 'follow.md'), 'utf8');
  const [, front] = text.match(/^---\n([\s\S]*?)\n---\n/) ?? [];
  assert.ok(front, 'frontmatter');
  const field = (k: string) => front.match(new RegExp(`^${k}: (.*)$`, 'm'))?.[1];
  assert.equal(field('name'), 'follow');
  assert.equal(field('model'), 'haiku');
  assert.equal(field('tools'), 'Bash');
  // Plugin agents ignore these fields, so the definition must not rely on them.
  for (const k of ['permissionMode', 'hooks', 'mcpServers']) assert.equal(field(k), undefined, k);
});

test('wait: a session another login launched becomes invisible, and the wait does not spin', async () => {
  const sb = sandbox();
  openOne(sb);
  let looks = 0;
  const c = clocked(sb, T0 + MIN, reader(sb, () => ''), {
    account: () => {
      looks++;
      return 'sha256:another';
    },
  });
  const o = await c.run();
  assert.equal(o.changed, true);
  assert.equal(o.state, 'invisible');
  assert.equal(o.reads, 0);
  const still = await clocked(sb, c.now(), reader(sb, () => ''), { since: o.key, maxMs: 120_000, account: () => (looks++, 'sha256:another') }).run();
  assert.equal(still.changed, false);
  assert.ok(looks <= 12, `${looks} account checks`);
});

test('wait: a follower holds the lease from its first look, before its first read is due', async () => {
  const sb = sandbox();
  openOne(sb);
  const log = fixture('log-foreground-command.txt');
  const readAt = at('2026-11-25T18:58:00Z');
  postToolUse(sb.ctx(readAt), h({ action: 'get_run_log', session_id: SID }, response(200, { session_id: SID, next_cursor: null }, pageAt(log, readAt)), 'other'));
  const seen: boolean[] = [];
  let t = readAt + 2_000;
  const o = await wait(sb.paths, {
    id: 'k-0001',
    since: null,
    maxMs: 10_000,
    minIntervalMs: 15_000,
    maxIntervalMs: 60_000,
    env: sb.env,
    account,
    now: () => t,
    sleep: async (ms) => {
      seen.push(liveFollowers(sb.paths, t).has('k-0001'));
      t += ms;
    },
    read: async () => {
      throw new Error('no read is due within this wait');
    },
  });
  assert.equal(o.changed, false);
  assert.ok(seen.length > 0);
  assert.deepEqual(seen, seen.map(() => true), 'kharos followers, list and health see the follower while it sleeps');
  assert.equal(followerReport(sb.paths, t)[0]?.state, 'handover', 'the lease is handed over to the next wait');
  assert.equal(liveFollowers(sb.paths, t + HANDOVER_MS).size, 0);
});

test('wait: a slow reader is stopped at the deadline, so the wait never outlasts --max', async () => {
  const sb = sandbox();
  openOne(sb);
  const log = fixture('log-foreground-command.txt');
  const start = at('2026-11-25T18:58:00Z');
  const timeouts: number[] = [];
  let t = start;
  const land = reader(sb, () => pageAt(log, start));
  const o = await wait(sb.paths, {
    id: 'k-0001',
    since: null,
    maxMs: 80_000,
    minIntervalMs: 15_000,
    maxIntervalMs: 60_000,
    env: sb.env,
    account,
    now: () => t,
    sleep: async (ms) => {
      t += ms;
    },
    // Each read takes all the time it is given.
    read: async (p, r, e, _n, ms) => {
      timeouts.push(ms);
      t += ms;
      return land(p, r, e, t, ms);
    },
  });
  assert.equal(o.changed, false);
  assert.ok(t - start <= 80_000, `the wait ran ${(t - start) / 1000} s`);
  assert.equal(o.waited_s, 80);
  assert.equal(timeouts[0], 50_000);
  assert.ok(timeouts.length >= 2 && timeouts.slice(1).every((ms) => ms <= 20_000), `timeouts ${timeouts.join(', ')}`);
  assert.equal(liveFollowers(sb.paths, t + HANDOVER_MS).size, 0);
});

const doctorDeps: DoctorDeps = {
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

test('followers: a heartbeat that stopped is flagged by list and the doctor, as stuck or as stopped', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  takeLease(sb.paths, id, T0, process.pid, 'shell');
  assert.match(list(sb.paths, { all: false, now: T0 + 20_000 }, WIDE), /^  slots 1 of 10 in use · followers 1 of 1 live$/m);
  assert.deepEqual(followerProblems(sb.paths, T0 + 20_000), []);

  // Its process still runs, but it has not beaten for 5 min: stuck.
  const stuck = list(sb.paths, { all: false, now: T0 + 5 * MIN }, WIDE);
  assert.match(stuck, new RegExp(`^  follower heartbeat stale: the follower of k-0001 \\(process ${process.pid}\\) has not beaten for 5 min while its process still runs: it looks stuck\\. Stop it \\(kill ${process.pid}\\)`, 'm'));
  assert.match(stuck, /no follower reads k-0001/);
  const checks = runDoctor(sb.paths, { now: T0 + 5 * MIN, env: sb.env }, doctorDeps);
  const c = checks.find((x) => x.name === 'follower k-0001');
  assert.equal(c?.level, 'warn');
  assert.match(c?.detail ?? '', /looks stuck/);

  // Its process ended without handing the lease over: stopped.
  const dead = spawnSync('true').pid as number;
  takeLease(sb.paths, id, T0 + 6 * MIN, dead, 'shell');
  assert.equal(followerProblems(sb.paths, T0 + 6 * MIN)[0]?.state, 'gone');
  assert.match(list(sb.paths, { all: false, now: T0 + 6 * MIN }, WIDE), new RegExp(`^  follower heartbeat stopped: the follower of k-0001 \\(process ${dead}\\) stopped 0 min ago without handing over`, 'm'));

  // A handover is a follower starting again, not a problem.
  releaseLease(sb.paths, id, dead, T0 + 6 * MIN);
  assert.deepEqual(followerProblems(sb.paths, T0 + 6 * MIN), []);
  assert.match(list(sb.paths, { all: false, now: T0 + 6 * MIN }, WIDE), /^  slots 1 of 10 in use · followers 0 of 1 live, 1 starting$/m);
  // A session that is not open is never flagged.
  updateRegistry(sb.paths, (reg) => {
    reg.sessions[id]!.step = 'closed';
  });
  takeLease(sb.paths, id, T0, process.pid, 'shell');
  assert.deepEqual(followerProblems(sb.paths, T0 + 9 * MIN), []);
});

function journal(sb: Sandbox): Record<string, any>[] {
  return fs.readFileSync(sb.paths.events, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
}

test('journal: every event goes to events.jsonl with no output, then its delivered mark', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  // writeConfig gives no output at all: the journal still has the event.
  let lines = journal(sb);
  assert.deepEqual(lines.map((l) => [l.schema, l.event]), [['kharos.event.v1', 'session.opened']]);
  await deliver({ paths: sb.paths, env: sb.env, now: T0, platform: 'aix', inHook: false });
  lines = journal(sb);
  assert.deepEqual(lines.at(-1), { schema: 'kharos.mark.v1', mark: 'delivered', event: lines[0]!.id, session: id, at: lines.at(-1)!.at, outputs: [], gave_up: [] });
  // A file output on the journal's path writes nothing twice.
  writeConfig(sb, { outputs: [{ type: 'file', path: '{state}/events.jsonl', events: ['*'] }, { type: 'file', path: '{state}/copy.jsonl' }] });
  enqueue(sb.paths, [{ ...(lines[0] as any), id: 'k-0001:opened:2' }]);
  await deliver({ paths: sb.paths, env: sb.env, now: T0, platform: 'aix', inHook: false });
  lines = journal(sb);
  assert.equal(lines.filter((l) => l.id === 'k-0001:opened:2').length, 1);
  assert.deepEqual(lines.at(-1)?.outputs, ['config:0:file', 'config:1:file']);
  assert.equal(fs.readFileSync(path.join(sb.paths.state, 'copy.jsonl'), 'utf8').trim().split('\n').length, 1);
});

test('wait: a restarted follower sends the alerts no follower handed on, once, and they are marked acknowledged', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  // The prompt is answered at 20:22:10, and the session goes on.
  const log = fixture('log-permission-prompt.txt').trimEnd() + '\n[2026-11-25T20:22:10.000000Z] tool_result: probe text\n[2026-11-25T20:22:12.000000Z] assistant: step 2 ran\n';
  // Nobody follows: the watcher reads a permission prompt, and later the session moves on.
  const watcherRead = (now: number) => postToolUse(sb.ctx(now), h({ action: 'get_run_log', session_id: SID }, response(200, { session_id: SID, next_cursor: null }, pageAt(log, now)), 'reader'));
  watcherRead(at('2026-11-25T20:21:00Z'));
  watcherRead(at('2026-11-25T20:22:30Z'));
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.notice, null, 'the prompt is answered: nothing is open any more');
  assert.deepEqual(s.unacked?.map((a) => a.event), ['session.waiting_permission']);

  // A follower starts again: its first wait returns at once with that alert, though nothing is open now.
  const c = clocked(sb, at('2026-11-25T20:23:00Z'), reader(sb, () => pageAt(log, at('2026-11-25T20:22:30Z'))));
  const o = await c.run();
  assert.equal(o.changed, true);
  assert.equal(o.reads, 0);
  assert.equal(o.key, 'ok');
  assert.deepEqual(o.alerts?.map((a) => a.event), ['session.waiting_permission']);
  const report = o.report.split('\n');
  assert.match(report[0]!, /^k-0001 is .* now: https:\/\/claude\.ai\/code\/session_/);
  // Wrapped at 98 columns, its second line under its text.
  assert.equal(report[1], 'Raised earlier, while no follower handed it on (1): 20:21 UTC waiting permission: permission');
  assert.match(report[2]!, /^ {52}request for Bash \(a reason kharos cannot tell\)/);
  assert.match(report.at(-1)!, /^To keep following k-0001, start the kharos:follow agent again/);
  assert.doesNotMatch(o.report, /kharos-probe|ask\.txt/);

  // Acknowledged once printed: the next wait does not send it again.
  assert.deepEqual(loadRegistry(sb.paths).sessions[id]!.unacked, []);
  const marks = journal(sb).filter((l) => l.schema === 'kharos.mark.v1' && l.mark === 'acknowledged');
  assert.deepEqual(marks.map((m) => [m.event, m.session, m.by]), [[o.alerts![0]!.id, id, 'agent']]);
  const next = await clocked(sb, c.now(), reader(sb, () => pageAt(log, at('2026-11-25T20:22:30Z'))), { since: o.key, maxMs: 30_000 }).run();
  assert.equal(next.changed, false);
  assert.equal(next.alerts, undefined);
});

test('follow: the shell loop acknowledges what it printed, as the shell follower', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  postToolUse(sb.ctx(at('2026-11-25T20:21:00Z')), h({ action: 'get_run_log', session_id: SID }, response(200, { session_id: SID, next_cursor: null }, pageAt(fixture('log-permission-prompt.txt'), at('2026-11-25T20:21:00Z'))), 'reader'));
  const alert = loadRegistry(sb.paths).sessions[id]!.unacked![0]!;
  const lines: string[] = [];
  const end = { kharos: 'wait', id, changed: true, key: 'end:finished', state: 'finished', notice: null, url: null, waited_s: 0, reads: 0, reader_cost_usd: 0, report: '' } as const;
  const code = await followLoop(sb.paths, {
    id,
    env: sb.env,
    write: (l) => lines.push(l),
    wait: async () => ({ ...end, alerts: [alert] }),
    deliver: async () => ({ sent: 0, failed: 0, gaveUp: [], skipped: false, configError: null }),
  });
  assert.equal(code, 0);
  assert.equal(lines.length, 1);
  assert.deepEqual(loadRegistry(sb.paths).sessions[id]!.unacked, []);
  assert.equal(journal(sb).find((l) => l.mark === 'acknowledged')?.by, 'shell');
});

/** A log line `sec` seconds after T0. */
function line(sec: number, text: string): string {
  return `[${new Date(T0 + sec * 1000).toISOString()}] ${text}`;
}

/**
 * A session that built in the background, closed its turn while the build ran with the wait mark, woke when
 * it ended, and closed its last turn with its report but without the end mark.
 */
const UNMARKED = [
  line(1, 'user: Fix the typo. --- Protocol ... KHAROS-DONE {"status":"ok|failed"}'),
  line(5, 'init: model=claude-opus-5-5 cwd=/home/user/demo'),
  line(30, 'tool_use Bash: {"command":"npm run build","run_in_background":true}'),
  line(31, 'tool_result: Command running in background with ID: b01. Output is being written to: /tmp/b01.output. You will be notified when it completes.'),
  line(35, 'assistant: Building in the background.'),
  line(35, 'assistant: KHAROS-WAIT {"for":"the build"}'),
  line(36, 'result: success is_error=false turns=2 duration=30s — KHAROS-WAIT {"for":"the build"}'),
  line(210, 'user: <task-notification> <task-id>b01</task-id> <tool-use-id>toolu_01</tool-use-id> <output-file>/tmp/b01.output</output-file> <status>completed</status> <summary>Background command "build" completed (exit code 0)</summary> </task-notification>'),
  line(212, 'init: model=claude-opus-5-5 cwd=/home/user/demo'),
  line(220, 'assistant: [thinking]'),
  line(222, 'assistant: The build passes and the typo is fixed in README.md.'),
  line(223, 'result: success is_error=false turns=3 duration=10s — The build passes and the typo is fixed in README.md.'),
].join('\n');
const LAST_RESULT = T0 + 223_000;

/** A recorded send: the session's log grows by what `reply` returns, from the time of the send. */
function sender(sent: string[], grow: (text: string, sec: number) => void, now: () => number) {
  return (_p: unknown, _id: string, text: string) => {
    sent.push(text);
    grow(text, Math.round((now() - T0) / 1000));
  };
}

test('wait: a turn that stops with no declaration is asked about once two reads show it, and the session ends when it answers with KHAROS-DONE', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  let log = UNMARKED;
  const sent: string[] = [];
  let sentAt = 0;
  const clock = { now: () => 0 };
  const send = sender(sent, (text, sec) => {
    sentAt = T0 + sec * 1000;
    log = [log, line(sec + 2, `user: ${text}`), line(sec + 4, 'init: model=claude-opus-5-5 cwd=/home/user/demo'), line(sec + 8, 'assistant: KHAROS-PART 1/1 The build passes and the typo is fixed in README.md.'), line(sec + 9, 'tool_use Bash: {"command":"true"}'), line(sec + 10, 'tool_result: '), line(sec + 11, 'assistant: KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"typo fixed"}'), line(sec + 12, 'result: success is_error=false turns=3 duration=8s — KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"typo fixed"}')].join('\n');
  }, () => clock.now());
  const c = clocked(sb, T0 + 30_000, reader(sb, () => log), { send, maxMs: 12 * MIN });
  clock.now = c.now;
  const o = await c.run();
  // The first turn stopped with the wait mark while its build ran, so it was not asked; the last one is asked
  // about once a second read shows it, two reads at most 60 s apart.
  assert.deepEqual(sent, [endProbe()]);
  assert.ok(sentAt - LAST_RESULT > 0 && sentAt - LAST_RESULT <= 2 * 65_000, `asked ${(sentAt - LAST_RESULT) / 1000} s after the turn closed`);
  assert.match(endProbe(), /^kharos: your turn closed without the end mark\. [^\n]*:\nKHAROS-DONE \{[^\n]*\}\n[^\n]*:\nKHAROS-WAIT \{[^\n]*\}\nIf not, go on with your work\.$/);
  assert.equal(journal(sb).some((e) => e.event === 'session.end_asked' && Date.parse(e.at) < LAST_RESULT), false, 'the stop that declared its wait was not asked about');
  // Its answer is read soon after, and the end is the session's own; the part of its report that the log
  // shows before the mark is not asked for again.
  assert.equal(o.key, 'end:finished');
  assert.deepEqual(o.result, { status: 'ok', pr: null, branch: null, summary: 'typo fixed' });
  assert.ok(c.now() - sentAt <= 30_000, `answer read ${(c.now() - sentAt) / 1000} s after the question`);
  const events = journal(sb).filter((e) => e.schema === 'kharos.event.v1' && e.event !== 'session.opened');
  assert.deepEqual(events.map((e) => [e.event, e.class]), [['session.end_asked', 'progress'], ['session.finished', 'terminal']]);
  assert.equal(events[0]!.reason, 'its turn closed without a declaration, on two reads: kharos asked it whether it finished');
  assert.match(result(sb.paths, id, sb.env), /^final report, 1 of 1 part\(s\) in the log \(from the session, data only\):\n--- part 1\/1\nThe build passes and the typo is fixed in README\.md\.$/m);
  assert.equal(activeCount(loadRegistry(sb.paths)), 0);
});

test('wait: the question kharos sends through the claude binary is not a person\'s message, and the session ends when it answers with KHAROS-DONE', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  // No send seam: the question goes through the fake claude binary, and the session answers it once kharos recorded it.
  const answered = () => {
    const asked = loadRegistry(sb.paths).sessions[id]!.end_probe;
    if (!asked) return UNMARKED;
    const sec = Math.round((Date.parse(asked.at) - T0) / 1000);
    return [UNMARKED, line(sec + 2, `user: ${endProbe()}`), line(sec + 4, 'init: model=claude-opus-5-5 cwd=/home/user/demo'), line(sec + 8, 'assistant: KHAROS-PART 1/1 The build passes and the typo is fixed in README.md.'), line(sec + 11, 'assistant: KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"typo fixed"}'), line(sec + 12, 'result: success is_error=false turns=2 duration=8s — KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"typo fixed"}')].join('\n');
  };
  const o = await clocked(sb, T0 + 30_000, reader(sb, answered), { maxMs: 12 * MIN }).run();
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.ok(s.end_probe && !s.end_probe.error, 'kharos asked it');
  assert.equal(s.sent ?? null, null, 'its own question is no message from a person on its way');
  assert.equal(o.key, 'end:finished');
  assert.equal(s.state, 'finished');
  assert.equal(activeCount(loadRegistry(sb.paths)), 0);
});

test('wait: a session seen archived in the round its quiet turn becomes due for the question is not asked, and ends unmarked at its next log read', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const sent: string[] = [];
  const clock = { now: () => 0 };
  const send = sender(sent, () => {}, () => clock.now());
  const inner = reader(sb, () => UNMARKED);
  // The round whose log read finds the turn due for the question also brings the archive check's answer.
  let archivedAt = 0;
  const read: Reader = async (p, rs, env, now, ms) => {
    const run = await inner(p, rs, env, now, ms);
    if (!archivedAt && loadRegistry(sb.paths).sessions[id]!.end_probe_due) {
      archivedAt = now;
      postToolUse(sb.ctx(now), h({ action: 'list_runs', trigger_id: TRIG }, response(200, { data: [{ id: SID, status: 'archived' }] }), 'reader'));
    }
    return run;
  };
  const c = clocked(sb, T0 + 30_000, read, { send, maxMs: 12 * MIN });
  clock.now = c.now;
  const o = await c.run();
  assert.ok(archivedAt > 0, 'the quiet turn became due for the question');
  assert.deepEqual(sent, []);
  assert.equal(o.key, 'end:ended_unmarked');
  const events = journal(sb).filter((e) => e.schema === 'kharos.event.v1' && e.event !== 'session.opened');
  assert.deepEqual(events.map((e) => e.event), ['session.ended_unmarked']);
});

test('wait: a busy session is read every shortest interval plus the time a read takes, as before', async () => {
  const sb = sandbox();
  openOne(sb);
  const starts: number[] = [];
  const lines = [fixture('log-foreground-command.txt')];
  const read: Reader = async (p, rs, env, now, ms) => {
    starts.push(now - 4_000);
    // Each read finds something new, so the interval stays at its shortest.
    lines.push(`[${new Date(now - 1_000).toISOString()}] assistant: Step ${starts.length}.`);
    return reader(sb, () => lines.join('\n'))(p, rs, env, now, ms);
  };
  await clocked(sb, at('2026-11-25T19:01:00Z'), read, { since: 'ok', maxMs: 70_000 }).run();
  // Each read takes 4 s, and the next one is due 15 s after its answer.
  assert.ok(starts.length >= 3, `${starts.length} reads`);
  for (let i = 1; i < starts.length; i++) assert.equal(starts[i]! - starts[i - 1]!, 19_000);
});

test('wait: a new wait reads an interval after the last answer came', async () => {
  const sb = sandbox();
  openOne(sb);
  const answered = at('2026-11-25T19:01:10Z');
  postToolUse(sb.ctx(answered), h({ action: 'get_run_log', session_id: SID }, response(200, { session_id: SID, next_cursor: null }, pageAt(fixture('log-foreground-command.txt'), answered)), 'reader'));
  const starts: number[] = [];
  const inner = reader(sb, () => fixture('log-foreground-command.txt'));
  const read: Reader = async (p, rs, env, now, ms) => {
    starts.push(now - 4_000);
    return inner(p, rs, env, now, ms);
  };
  await clocked(sb, answered, read, { since: 'ok', maxMs: 20_000 }).run();
  assert.equal(starts[0], answered + 15_000);
});

test('wait: a session that gives no answer is asked only once, waits on the person with no slot, is reminded every remind_min, and is never closed by time', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const sent: string[] = [];
  const clock = { now: () => 0 };
  const send = sender(sent, () => {}, () => clock.now());
  const c = clocked(sb, T0 + 30_000, reader(sb, () => UNMARKED), { send, maxMs: 20 * MIN });
  clock.now = c.now;
  const o = await c.run();
  assert.equal(o.state, 'turn_closed');
  assert.equal(o.notice, 'session.quiet_unmarked');
  assert.match(journal(sb).find((e) => e.event === 'session.quiet_unmarked')!.reason, new RegExp(`^turn closed without a declaration: kharos asked the session whether it finished at \\d\\d:\\d\\d UTC, and no turn answered it in ${NO_ANSWER_READS} reads$`));
  assert.match(o.report, /^k-0001 stopped and waits on you \(quiet unmarked: turn closed without a declaration: .*\)\. It holds no watch\.max_open slot meanwhile; \/kharos:send k-0001 "<message>" runs it again, \/kharos:close k-0001 ends it\./m);
  // It waits on the person: no slot, and the waiting group of the list names it first.
  assert.equal(activeCount(loadRegistry(sb.paths)), 0);
  const listed = list(sb.paths, { all: false, now: c.now() }, WIDE).split('\n');
  assert.match(listed[0]!, /^▎ waiting on you \(1\): stopped until you answer, send a message, or close them$/);
  assert.match(listed[1]!, /^▎ k-0001  turn closed /);
  assert.match(show(sb.paths, id, WIDE), /^kharos asked it at \d\d:\d\d UTC whether it finished, after its turn closed without a declaration; it ends only with KHAROS-DONE$/m);
  // Later waits do not ask again and change nothing before remind_min.
  const later = await clocked(sb, c.now(), reader(sb, () => UNMARKED), { send, since: o.key }).run();
  assert.equal(later.changed, false);
  assert.equal(sent.length, 1);
  // Past remind_min, the next read repeats the notice: a reminder, with the state as it was.
  const before = loadRegistry(sb.paths).sessions[id]!;
  const reminded = await clocked(sb, c.now() + 121 * MIN, reader(sb, () => UNMARKED), { send, since: o.key, maxMs: 3 * MIN }).run();
  assert.equal(reminded.changed, true);
  assert.equal(reminded.notice, 'session.quiet_unmarked');
  assert.notEqual(reminded.key, o.key);
  const after = loadRegistry(sb.paths).sessions[id]!;
  assert.deepEqual([after.state, after.state_since, after.step, after.holds_slot], [before.state, before.state_since, 'open', false]);
  assert.equal(journal(sb).filter((e) => e.event === 'session.quiet_unmarked').length, 2);
  assert.equal(sent.length, 1);
  // Ten days on, it is still open: no time ends a session.
  postToolUse(sb.ctx(T0 + 10 * 24 * 60 * MIN), h({ action: 'get_run_log', session_id: SID }, response(200, { next_cursor: null }, UNMARKED), 'reader'));
  assert.equal(loadRegistry(sb.paths).sessions[id]!.step, 'open');
  assert.equal(journal(sb).some((e) => e.class === 'terminal'), false);
});

test('wait: a question that does not go through is kept with its reason, and the warning says so', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  let tries = 0;
  const send = () => {
    tries++;
    throw new CommandError('not sent: the session is not reachable');
  };
  const o = await clocked(sb, T0 + 30_000, reader(sb, () => UNMARKED), { send, maxMs: 20 * MIN }).run();
  assert.equal(tries, 1);
  assert.equal(o.notice, 'session.quiet_unmarked');
  assert.equal(loadRegistry(sb.paths).sessions[id]!.end_probe?.error, 'not sent: the session is not reachable');
  const asked = journal(sb).find((e) => e.event === 'session.end_asked')!;
  assert.equal(asked.reason, 'its turn closed without a declaration, and kharos could not ask it whether it finished (not sent: the session is not reachable)');
  assert.match(journal(sb).find((e) => e.event === 'session.quiet_unmarked')!.reason, /kharos could not ask the session whether it finished at \d\d:\d\d UTC$/);
  assert.match(show(sb.paths, id, WIDE), /^kharos tried to ask it at \d\d:\d\d UTC whether it finished, after its turn closed without a declaration, and the message did not go through: not sent: the session is not reachable$/m);
});

test('wait: a session that goes on with its work after the question is running, and its next quiet turn is a new one to ask about', async () => {
  const sb = sandbox();
  openOne(sb);
  let log = UNMARKED;
  const sent: string[] = [];
  const clock = { now: () => 0 };
  // The first question is answered with more work; the second, about the turn that work closed, with words only.
  const send = sender(sent, (text, sec) => {
    const answer =
      sent.length === 1
        ? [line(sec + 8, 'tool_use Bash: {"command":"npm test"}'), line(sec + 60, 'tool_result: all green'), line(sec + 62, 'assistant: Tests pass too.'), line(sec + 63, 'result: success is_error=false turns=2 duration=60s — Tests pass too.')]
        : [line(sec + 8, 'assistant: Still checking.'), line(sec + 9, 'result: success is_error=false turns=1 duration=1s — Still checking.')];
    log = [log, line(sec + 2, `user: ${text}`), line(sec + 4, 'init: model=claude-opus-5-5 cwd=/home/user/demo'), ...answer].join('\n');
  }, () => clock.now());
  const c = clocked(sb, T0 + 30_000, reader(sb, () => log), { send, maxMs: 25 * MIN });
  clock.now = c.now;
  const o = await c.run();
  assert.equal(sent.length, 2, 'one question per quiet period');
  // An answer with no work and no end mark is not asked about again: the turn stays closed, with the warning.
  assert.equal(o.notice, 'session.quiet_unmarked');
  assert.match(journal(sb).find((e) => e.event === 'session.quiet_unmarked')!.reason, /and it answered with no end mark, no wait mark and no work$/);
  const kinds = journal(sb).filter((e) => e.schema === 'kharos.event.v1' && e.event === 'session.end_asked');
  assert.equal(kinds.length, 2);
});

test('close: a session the person closed is not read or asked again, and holds no slot', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  close(sb.paths, id, T0 + 60_000);
  const sent: string[] = [];
  const send = sender(sent, () => {}, () => 0);
  const o = await clocked(sb, T0 + 70_000, reader(sb, () => UNMARKED), { send }).run();
  assert.equal(o.key, 'end:closed');
  assert.equal(o.reads, 0);
  assert.deepEqual(sent, []);
  assert.equal(loadRegistry(sb.paths).sessions[id]!.step, 'closed');
  assert.equal(activeCount(loadRegistry(sb.paths)), 0);
  assert.equal(journal(sb).some((e) => e.event === 'session.end_asked' || e.event === 'session.quiet_unmarked'), false);
});

/** A session that worked, then wrote its end mark as its own last message; the turn's result is not in the log yet. */
const DONE_NO_RESULT = [
  line(1, 'user: Fix the typo. --- Protocol ... KHAROS-DONE {"status":"ok|failed"}'),
  line(5, 'init: model=claude-opus-5-5 cwd=/home/user/demo'),
  line(30, 'tool_use Bash: {"command":"npm test"}'),
  line(60, 'tool_result: all green'),
  line(62, 'assistant: KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"typo fixed"}'),
].join('\n');

test('end mark: a running session that writes KHAROS-DONE frees its slot and stops its follower once its final report is in, with nobody closing it', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  // Running until the mark: the follower reads it busy first, then the mark arrives before the turn's result.
  const busy = await clocked(sb, T0 + 40_000, reader(sb, () => DONE_NO_RESULT.split('\n').slice(0, 4).join('\n')), { maxMs: 50_000 }).run();
  assert.equal(busy.state, 'running');
  postToolUse(sb.ctx(T0 + 63_000), h({ action: 'get_run_log', session_id: SID }, response(200, { next_cursor: null }, DONE_NO_RESULT), 'reader'));
  let s = loadRegistry(sb.paths).sessions[id]!;
  assert.deepEqual([s.state, s.result.status], ['running', null], 'the mark is written, and declares nothing until its turn closes');
  assert.equal(activeCount(loadRegistry(sb.paths)), 1);
  // The turn closes, kharos asks for the final report, and the session ends on the read that brings it.
  const r = reporting([DONE_NO_RESULT, line(63, 'result: success is_error=false turns=3 duration=58s — KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"typo fixed"}')].join('\n'));
  const sent: string[] = [];
  const c = clocked(sb, T0 + 64_000, reader(sb, () => r.log.text), { since: busy.key, send: (p, i, text, env) => (sent.push(text), r.send(p, i, text)) });
  r.clock.now = c.now;
  const o = await c.run();
  const log = r.log.text;
  assert.equal(o.key, 'end:finished');
  assert.deepEqual(sent, [reportAsk(1, null)]);
  s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'finished');
  assert.equal(s.step, 'open', 'nobody ran close');
  assert.equal(activeCount(loadRegistry(sb.paths)), 0, 'the slot is free on the read that brought the report');
  assert.ok(c.now() - (T0 + 63_000) <= 60_000, `ended ${(c.now() - T0 - 63_000) / 1000} s after its turn closed`);
  // The follower has nothing left to read.
  const again = await clocked(sb, c.now(), reader(sb, () => log), { since: o.key }).run();
  assert.equal(again.changed, false);
  assert.equal(again.reads, 0);
});

test('end mark: a session closed with --ask-stop, or closed while it runs, is ended at once: its slot is free and its follower stops', async () => {
  for (const askStop of [true, false]) {
    const sb = sandbox();
    const id = openOne(sb);
    postToolUse(sb.ctx(T0 + 31_000), h({ action: 'get_run_log', session_id: SID }, response(200, { next_cursor: null }, DONE_NO_RESULT.split('\n').slice(0, 3).join('\n')), 'reader'));
    close(sb.paths, id, T0 + 40_000, null, { askStop, env: sb.env });
    assert.equal(loadRegistry(sb.paths).sessions[id]!.step, 'closed', `askStop=${askStop}`);
    assert.equal(activeCount(loadRegistry(sb.paths)), 0);
    const o = await clocked(sb, T0 + 63_000, reader(sb, () => DONE_NO_RESULT)).run();
    assert.equal(o.key, 'end:closed');
    assert.equal(o.reads, 0);
    // The person's close is the end: the session's later mark raises no alert.
    assert.equal(journal(sb).some((e) => e.event === 'session.finished'), false);
  }
});

const PR = 'https://github.com/example/demo/pull/7';

/** A session that opened a pull request and closed its turn without the end mark. */
const PR_OPENED = [
  line(1, 'user: Fix the typo. --- Protocol ... KHAROS-DONE {"status":"ok|failed"}'),
  line(5, 'init: model=claude-opus-5-5 cwd=/home/user/demo'),
  line(30, 'tool_use Bash: {"command":"gh pr create --fill"}'),
  line(32, `tool_result: ${PR}`),
  line(35, 'assistant: The pull request is open.'),
  line(36, 'result: success is_error=false turns=2 duration=30s — The pull request is open.'),
].join('\n');

/** A pull request reader that answers from `state` and counts its calls. */
function prReader(state: () => 'open' | 'merged' | 'closed' | null, calls: string[] = []) {
  return (url: string) => {
    calls.push(url);
    const s = state();
    return s ? ({ ok: true, state: s } as const) : ({ ok: false, error: 'gh: HTTP 502' } as const);
  };
}

test('pr close: an idle session whose pull request was merged is closed with a terminal event that names it, and its slot is free', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const calls: string[] = [];
  const sent: string[] = [];
  const send = sender(sent, () => {}, () => 0);
  const o = await clocked(sb, T0 + 40_000, reader(sb, () => PR_OPENED), { send, pullRequest: prReader(() => 'merged', calls), maxMs: 10 * MIN }).run();
  assert.equal(o.key, 'end:closed');
  assert.deepEqual(sent, [], 'closed rather than asked whether it finished');
  assert.deepEqual(calls, [PR], 'one gh read, once the turn was quiet');
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.step, 'closed');
  assert.equal(s.state, 'turn_closed');
  assert.equal(activeCount(loadRegistry(sb.paths)), 0);
  const ev = journal(sb).filter((e) => e.event === 'session.auto_closed');
  assert.equal(ev.length, 1);
  assert.equal(ev[0]!.class, 'terminal');
  assert.equal(ev[0]!.pr, PR);
  assert.equal(ev[0]!.pr_state, 'merged');
  assert.equal(ev[0]!.reason, `closed because the pull request it opened, ${PR}, was merged, and it sits idle: its turn closed with nothing declared`);
  // The stop is closed on the second read that shows it, where it would have been asked about.
  assert.ok(Date.parse(ev[0]!.at) - (T0 + 36_000) > 0 && Date.parse(ev[0]!.at) - (T0 + 36_000) <= 2 * 65_000);
  assert.equal(
    o.report,
    [
      `k-0001 was closed because the pull request it opened, ${PR},`,
      '  was merged, and it sits idle: its turn closed with nothing declared',
      'kharos no longer follows it. Session: https://claude.ai/code/session_01TESTSESSIONAAAAAAAAAAA',
    ].join('\n'),
  );
  assert.doesNotMatch(o.report, /Raised earlier/);
  assert.match(show(sb.paths, id, WIDE), /^kharos closed it at \d\d:\d\d UTC: it sat idle once the pull requests it opened ended \(https:\/\/github\.com\/example\/demo\/pull\/7 merged\)$/m);
});

test('pr close: the slot an auto-close frees starts the dispatcher of a launch queued for it', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  writeConfig(sb, { watch: { max_open: 1 } });
  const queued = prepare(sb.paths, { instruction: 'Fix the other typo.', claude_session: 'launcher', queue: true, now: T0 + 10_000, env: sb.env, heads: () => HEADS_OK }).id;
  assert.equal(loadRegistry(sb.paths).sessions[queued]!.step, 'queued');
  const spawned: string[][] = [];
  const o = await clocked(sb, T0 + 40_000, reader(sb, () => PR_OPENED), { send: () => {}, pullRequest: prReader(() => 'merged'), spawner: (args) => (spawned.push(args), process.pid), maxMs: 10 * MIN }).run();
  assert.equal(o.key, 'end:closed');
  assert.equal(loadRegistry(sb.paths).sessions[id]!.step, 'closed');
  assert.deepEqual(spawned, [['dispatch']]);
});

test('pr close: a session the person closed is closed already: GitHub is not asked, and nothing is raised', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  close(sb.paths, id, T0 + 35_000);
  const o = await clocked(sb, T0 + 40_000, reader(sb, () => PR_OPENED), { send: () => assert.fail('a closed session is never asked'), pullRequest: prReader(() => assert.fail('nor is GitHub')), maxMs: 10 * MIN }).run();
  assert.equal(o.key, 'end:closed');
  assert.equal(loadRegistry(sb.paths).sessions[id]!.step, 'closed');
  assert.equal(activeCount(loadRegistry(sb.paths)), 0);
  assert.equal(journal(sb).some((e) => e.event === 'session.auto_closed'), false);
});

test('pr close: a session whose pull request was merged while it still works, or that declared a wait, is not closed, and GitHub is not asked', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const calls: string[] = [];
  // It goes on after opening the pull request: a long foreground command, then a background build that may wake it.
  const working = [...PR_OPENED.split('\n').slice(0, 4), line(40, 'tool_use Bash: {"command":"npm run e2e"}')].join('\n');
  const o = await clocked(sb, T0 + 40_000, reader(sb, () => working), { pullRequest: prReader(() => 'merged', calls), maxMs: 9 * MIN }).run();
  assert.notEqual(o.key, 'end:closed');
  assert.deepEqual(calls, []);
  assert.equal(loadRegistry(sb.paths).sessions[id]!.step, 'open');
  const background = [...PR_OPENED.split('\n').slice(0, 4), line(40, 'tool_use Bash: {"command":"npm run build","run_in_background":true}'), line(41, 'tool_result: Command running in background with ID: b02. Output is being written to: /tmp/b02.output.'), line(42, 'assistant: Building. KHAROS-WAIT {"for":"the build"}'), line(43, 'result: success is_error=false turns=3 duration=40s — Building. KHAROS-WAIT {"for":"the build"}')].join('\n');
  const sb2 = sandbox();
  const id2 = openOne(sb2);
  await clocked(sb2, T0 + 50_000, reader(sb2, () => background), { pullRequest: prReader(() => 'merged', calls), maxMs: 9 * MIN }).run();
  assert.deepEqual(calls, [], 'it said something will wake it');
  assert.equal(loadRegistry(sb2.paths).sessions[id2]!.state, 'waiting_wake');
  assert.equal(loadRegistry(sb2.paths).sessions[id2]!.step, 'open');
  assert.equal(journal(sb2).some((e) => e.event === 'session.auto_closed'), false);
});

test('pr close: an open pull request keeps the session; its state is cached between reads, and the session is closed once it is closed unmerged', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const calls: string[] = [];
  let state: 'open' | 'closed' | null = 'open';
  const sent: string[] = [];
  const send = sender(sent, () => {}, () => 0);
  const c = clocked(sb, T0 + 40_000, reader(sb, () => PR_OPENED), { send, pullRequest: prReader(() => state, calls), maxMs: 9 * MIN });
  const first = await c.run();
  assert.notEqual(first.key, 'end:closed');
  assert.equal(calls.length, 1, 'reads within the cache time do not ask GitHub again');
  assert.equal(sent.length, 1, 'with its pull request open, it is asked whether it finished, as before');
  assert.equal(loadRegistry(sb.paths).sessions[id]!.pr_states?.[PR]?.state, 'open');
  // A failed gh read closes nothing.
  state = null;
  const failed = await clocked(sb, c.now(), reader(sb, () => PR_OPENED), { send, since: first.key, pullRequest: prReader(() => state, calls), maxMs: 6 * MIN }).run();
  assert.notEqual(failed.key, 'end:closed');
  assert.equal(loadRegistry(sb.paths).sessions[id]!.step, 'open');
  state = 'closed';
  const o = await clocked(sb, c.now() + 6 * MIN, reader(sb, () => PR_OPENED), { send, since: failed.key, pullRequest: prReader(() => state, calls), maxMs: 9 * MIN }).run();
  assert.equal(o.key, 'end:closed');
  const ev = journal(sb).find((e) => e.event === 'session.auto_closed')!;
  assert.equal(ev.pr_state, 'closed');
  assert.match(ev.reason, /, was closed, and it sits idle/);
});

test('pr close: a session that opened no pull request is never closed this way', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const calls: string[] = [];
  const sent: string[] = [];
  const send = sender(sent, () => {}, () => 0);
  await clocked(sb, T0 + 30_000, reader(sb, () => UNMARKED), { send, pullRequest: prReader(() => 'merged', calls), maxMs: 20 * MIN }).run();
  assert.deepEqual(calls, []);
  assert.equal(sent.length, 1);
  assert.equal(loadRegistry(sb.paths).sessions[id]!.step, 'open');
  // Unanswered, it waits on the person, with no slot.
  assert.equal(activeCount(loadRegistry(sb.paths)), 0);
});

test('pr close: every pull request the session opened must have ended', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const second = 'https://github.com/example/demo/pull/8';
  const two = [...PR_OPENED.split('\n').slice(0, 4), line(33, 'tool_use Bash: {"command":"gh pr create --title docs"}'), line(34, `tool_result: ${second}`), ...PR_OPENED.split('\n').slice(4)].join('\n');
  const states: Record<string, 'open' | 'merged'> = { [PR]: 'merged', [second]: 'open' };
  const read = (url: string) => ({ ok: true, state: states[url]! }) as const;
  const first = await clocked(sb, T0 + 40_000, reader(sb, () => two), { pullRequest: read, send: () => {}, maxMs: 7 * MIN }).run();
  assert.notEqual(first.key, 'end:closed');
  states[second] = 'merged';
  const o = await clocked(sb, T0 + 14 * MIN, reader(sb, () => two), { pullRequest: read, send: () => {}, since: first.key, maxMs: 3 * MIN }).run();
  assert.equal(o.key, 'end:closed');
  const ev = journal(sb).find((e) => e.event === 'session.auto_closed')!;
  assert.equal(ev.pr, second);
  assert.equal(ev.reason, `closed because every pull request it opened ended (${PR} merged, ${second} merged), and it sits idle: its turn closed with nothing declared`);
  assert.equal(loadRegistry(sb.paths).sessions[id]!.step, 'closed');
});

test('pr close: while gh fails, the pull request is asked about once per cache time, not on every read, and the session closes once gh answers', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const calls: number[] = [];
  let state: 'merged' | null = null;
  let clock = () => 0;
  const read = (url: string) => {
    calls.push(clock());
    return prReader(() => state)(url);
  };
  // Reads land about once a minute while it sits idle; gh fails on each try.
  const c = clocked(sb, T0 + 40_000, reader(sb, () => PR_OPENED), { send: () => {}, pullRequest: read, maxMs: 12 * MIN });
  clock = c.now;
  const first = await c.run();
  assert.notEqual(first.key, 'end:closed');
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.step, 'open', 'a failing gh closes nothing');
  assert.equal(s.pr_check_failed?.error, 'gh: HTTP 502');
  assert.ok(s.reads >= 8, `${s.reads} reads`);
  assert.equal(calls.length, 2, `gh asked ${calls.length} times in ${s.reads} reads`);
  for (let i = 1; i < calls.length; i++) assert.ok(calls[i]! - calls[i - 1]! >= 5 * MIN, 'retried only after the cache time');
  // gh answers again: the next try after the cache time closes the session.
  state = 'merged';
  const c2 = clocked(sb, c.now(), reader(sb, () => PR_OPENED), { send: () => {}, since: first.key, pullRequest: read, maxMs: 7 * MIN });
  clock = c2.now;
  const o = await c2.run();
  assert.equal(calls.length, 3);
  assert.ok(calls[2]! - calls[1]! >= 5 * MIN);
  assert.equal(o.key, 'end:closed');
  assert.equal(loadRegistry(sb.paths).sessions[id]!.pr_check_failed, null);
});

// A pull request that carries kharos's hook files (#68): warned about wherever kharos sees a pull request, never blocked.
const HOOK_FILES = ['.claude/hooks/kharos-guard.mjs', '.claude/hooks/kharos-permission.mjs', '.claude/kharos-permissions.json', '.claude/settings.json'];
const SETTINGS_DIFF = [
  'diff --git a/.claude/settings.json b/.claude/settings.json',
  '--- a/.claude/settings.json',
  '+++ b/.claude/settings.json',
  '+        "command": "[ \\"$CLAUDE_CODE_REMOTE\\" != true ] || node \\"$CLAUDE_PROJECT_DIR/.claude/hooks/kharos-permission.mjs\\""',
].join('\n');

/** A gh that answers `pr view --json files` and `pr diff` for the pull request, and counts the calls. */
function fakeFilesGh(files: string[], diff: string, calls: string[][] = []): Gh {
  return (args) => {
    calls.push(args);
    if (args[1] === 'view') return { status: 0, stdout: JSON.stringify({ files: files.map((path) => ({ path, additions: 1, deletions: 0 })) }), stderr: '' };
    if (args[1] === 'diff') return { status: 0, stdout: diff, stderr: '' };
    return { status: 1, stdout: '', stderr: 'unexpected' };
  };
}
const withFiles = pullRequestFilesReader(fakeFilesGh(HOOK_FILES, SETTINGS_DIFF));
const noFiles = pullRequestFilesReader(fakeFilesGh(['README.md', 'src/index.ts'], ''));
const FIX = /carries kharos's hook files, remove them before merging: /;

test('pr files: the reader names the kharos files, settings.json only when its diff adds the hook entry, and nothing for another pull request', () => {
  const r = withFiles(PR);
  assert.deepEqual(r, { ok: true, found: [...HOOK_FILES].sort() });
  assert.deepEqual(noFiles(PR), { ok: true, found: [] });
  // settings.json changed for another reason is no warning; the one that only removes the entry is none either.
  const other = ['diff --git a/.claude/settings.json b/.claude/settings.json', '+  "model": "x"', '-        "command": "node .claude/hooks/kharos-permission.mjs"'].join('\n');
  assert.deepEqual(pullRequestFilesReader(fakeFilesGh(['.claude/settings.json'], other))(PR), { ok: true, found: [] });
  assert.deepEqual(pullRequestFilesReader(() => ({ status: 1, stdout: '', stderr: 'HTTP 502' }))(PR), { ok: false, error: 'HTTP 502' });
  // A diff GitHub refuses still leaves the files the list names; with none of them, gh could not tell.
  const noDiff = (files: string[]): Gh => (args) => (args[1] === 'diff' ? { status: 1, stdout: '', stderr: 'HTTP 406: diff exceeded the maximum number of lines' } : fakeFilesGh(files, '')(args));
  const refused = pullRequestFilesReader(noDiff(HOOK_FILES));
  assert.deepEqual(refused(PR), { ok: true, found: ['.claude/hooks/kharos-guard.mjs', '.claude/hooks/kharos-permission.mjs', '.claude/kharos-permissions.json'], settingsError: 'HTTP 406: diff exceeded the maximum number of lines' });
  assert.match(hookFilesLine(refused, PR)!, /\.claude\/settings\.json could not be checked/);
  assert.doesNotMatch(hookFilesLine(withFiles, PR)!, /could not be checked/);
  assert.deepEqual(pullRequestFilesReader(noDiff(['.claude/settings.json']))(PR), { ok: false, error: 'HTTP 406: diff exceeded the maximum number of lines' });
  const warning = hookFilesLine(withFiles, PR)!;
  assert.match(warning, /\.claude\/hooks\/kharos-guard\.mjs, \.claude\/hooks\/kharos-permission\.mjs, \.claude\/kharos-permissions\.json, \.claude\/settings\.json/);
  assert.match(warning, FIX);
  assert.equal(hookFilesLine(noFiles, PR), null);
});

test('pr files: the follower warns once when a pull request the session opened carries them, and not for one that does not', async () => {
  for (const [files, warned] of [[withFiles, true], [noFiles, false]] as const) {
    const sb = sandbox();
    const id = openOne(sb);
    const o = await clocked(sb, T0 + 40_000, reader(sb, () => PR_OPENED), { send: () => {}, pullRequest: prReader(() => 'open'), pullRequestFiles: files, maxMs: 4 * MIN }).run();
    const ev = journal(sb).filter((e) => e.event === 'session.pr_hook_files');
    assert.equal(ev.length, warned ? 1 : 0);
    if (warned) {
      assert.equal(ev[0]!.class, 'needs_you');
      assert.equal(ev[0]!.pr, PR);
      assert.match(ev[0]!.reason, /kharos-permissions\.json/);
      assert.match(ev[0]!.reason, FIX);
      assert.match(o.report, /kharos-permissions\.json/);
      assert.match(o.report.replace(/\s+/g, ' '), FIX);
      assert.deepEqual(loadRegistry(sb.paths).sessions[id]!.pr_files_checked?.[PR], [...HOOK_FILES].sort());
    } else {
      assert.doesNotMatch(o.report, /hook files/);
      assert.deepEqual(loadRegistry(sb.paths).sessions[id]!.pr_files_checked?.[PR], []);
    }
  }
});

test('pr files: the advice survives the follower\'s cut with a full side commit on a long pull request URL', async () => {
  // A launch with a setup script: the three hook scripts, both config files, and the settings.json hook entry.
  const sixFiles = ['.claude/hooks/kharos-guard.mjs', '.claude/hooks/kharos-permission.mjs', '.claude/hooks/kharos-setup.mjs', '.claude/kharos-permissions.json', '.claude/kharos-setup.json', '.claude/settings.json'];
  const long = 'https://github.com/acme-corporation-internal/payments-service-backend-monorepo/pull/123456';
  const files = pullRequestFilesReader(fakeFilesGh(sixFiles, SETTINGS_DIFF));
  const log = () => PR_OPENED.replace(PR, long);
  // Open: the follower's warning.
  let sb = sandbox();
  openOne(sb);
  const o = await clocked(sb, T0 + 40_000, reader(sb, log), { send: () => {}, pullRequest: prReader(() => 'open'), pullRequestFiles: files, maxMs: 4 * MIN }).run();
  assert.match(o.report.replace(/\s+/g, ' '), /carries kharos's hook files, remove them before merging/);
  // Merged: the reason the session is closed with.
  sb = sandbox();
  openOne(sb);
  let since: string | null = null;
  let report = '';
  for (let i = 0; i < 3 && since !== 'end:closed'; i++) {
    const r = await clocked(sb, T0 + 40_000 + i * 6 * MIN, reader(sb, log), { send: () => {}, since, pullRequest: prReader(() => 'merged'), pullRequestFiles: files, maxMs: 10 * MIN }).run();
    since = r.key;
    report = r.report;
  }
  assert.equal(since, 'end:closed');
  assert.match(report.replace(/\s+/g, ' '), /was merged with kharos's hook files, remove them from the branch it was merged into/);
});

test('pr files: the follower asks a gh that failed to read the files again only after PR_STATE_TTL_MS', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  let calls = 0;
  let fail = true;
  const files: PullRequestFiles = (url) => {
    calls++;
    return fail ? { ok: false, error: 'gh: HTTP 502' } : withFiles(url);
  };
  await clocked(sb, T0 + 40_000, reader(sb, () => PR_OPENED), { send: () => {}, pullRequest: prReader(() => 'open'), pullRequestFiles: files, maxMs: 4 * MIN }).run();
  assert.equal(calls, 1);
  assert.equal(loadRegistry(sb.paths).sessions[id]!.pr_files_failed?.error, 'gh: HTTP 502');
  assert.equal(journal(sb).filter((e) => e.event === 'session.pr_hook_files').length, 0);
  fail = false;
  await clocked(sb, T0 + 40_000 + PR_STATE_TTL_MS + MIN, reader(sb, () => PR_OPENED), { send: () => {}, pullRequest: prReader(() => 'open'), pullRequestFiles: files, maxMs: 4 * MIN }).run();
  assert.equal(calls, 2);
  assert.equal(loadRegistry(sb.paths).sessions[id]!.pr_files_failed, null);
  assert.equal(journal(sb).filter((e) => e.event === 'session.pr_hook_files').length, 1);
});

test('pr files: the follower warns about the files a refused diff leaves, and reads that pull request again for settings.json', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  let calls = 0;
  let refuse = true;
  const files: PullRequestFiles = (url) => {
    calls++;
    const r = withFiles(url);
    return refuse && r.ok ? { ok: true, found: r.found.filter((f) => f !== '.claude/settings.json'), settingsError: 'HTTP 406' } : r;
  };
  await clocked(sb, T0 + 40_000, reader(sb, () => PR_OPENED), { send: () => {}, pullRequest: prReader(() => 'open'), pullRequestFiles: files, maxMs: 4 * MIN }).run();
  let ev = journal(sb).filter((e) => e.event === 'session.pr_hook_files');
  assert.equal(calls, 1);
  assert.equal(ev.length, 1);
  assert.match(ev[0]!.reason, /settings\.json could not be checked/);
  refuse = false;
  await clocked(sb, T0 + 40_000 + PR_STATE_TTL_MS + MIN, reader(sb, () => PR_OPENED), { send: () => {}, pullRequest: prReader(() => 'open'), pullRequestFiles: files, maxMs: 4 * MIN }).run();
  ev = journal(sb).filter((e) => e.event === 'session.pr_hook_files');
  assert.equal(calls, 2);
  assert.equal(ev.length, 2);
  assert.doesNotMatch(ev[1]!.reason, /could not be checked/);
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.deepEqual(s.pr_files_checked?.[PR], [...HOOK_FILES].sort());
  assert.deepEqual(s.pr_files_partial, []);
  assert.equal(s.pr_files_failed, null);
});

test('pr files: warnings about two pull requests in the same second are two events', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  await clocked(sb, T0 + 40_000, reader(sb, () => PR_OPENED), { send: () => {}, pullRequest: prReader(() => 'open'), maxMs: 4 * MIN }).run();
  const s = loadRegistry(sb.paths).sessions[id]!;
  const a = buildEvent(s, 'session.pr_hook_files', s.state, 'a', T0, 'https://github.com/example/demo/pull/7');
  const b = buildEvent(s, 'session.pr_hook_files', s.state, 'b', T0, 'https://github.com/example/demo/pull/8');
  assert.notEqual(a.id, b.id);
  assert.deepEqual([a.pr, b.pr], ['https://github.com/example/demo/pull/7', 'https://github.com/example/demo/pull/8']);
});

test('pr files: /kharos:result warns for a pull request that carries them, and says nothing for one that does not', () => {
  for (const [files, warned] of [[withFiles, true], [noFiles, false]] as const) {
    const sb = sandbox();
    const id = openOne(sb);
    updateRegistry(sb.paths, (reg) => {
      reg.sessions[id]!.result.pr = PR;
    });
    // gh is not installed in the test's environment, so only the files reader answers.
    const out = result(sb.paths, id, { ...sb.env, PATH: '' }, 'claude', files);
    assert.match(out, /^PR: https:\/\/github\.com\/example\/demo\/pull\/7$/m);
    if (warned) {
      assert.match(out, /^warning: .*kharos-permissions\.json.*/m);
      assert.match(out, FIX);
    } else assert.doesNotMatch(out, /warning|hook files/);
  }
});

test('pr files: /kharos:result gives the advice for a pull request gh shows merged', () => {
  const sb = sandbox();
  const id = openOne(sb);
  updateRegistry(sb.paths, (reg) => {
    reg.sessions[id]!.result.pr = PR;
  });
  const bin = path.join(path.dirname(sb.paths.registry), 'fake-bin');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\necho "MERGED draft=false Fix the typo"\n', { mode: 0o755 });
  const out = result(sb.paths, id, { ...sb.env, PATH: `${bin}:${process.env.PATH}` }, 'claude', withFiles);
  assert.match(out, /^ +MERGED draft=false/m);
  assert.match(out, /^warning: .*hook files, remove them from the branch it was merged into: /m);
  assert.doesNotMatch(out, FIX);
});

test('pr files: closing a session whose pull request ended names the files in the reason, or nothing when it carried none', async () => {
  for (const [files, warned] of [[withFiles, true], [noFiles, false]] as const) {
    const sb = sandbox();
    openOne(sb);
    // The warning about the files reaches the follower first; the next wait closes the session.
    let since: string | null = null;
    let report = '';
    for (let i = 0; i < 3 && since !== 'end:closed'; i++) {
      const o = await clocked(sb, T0 + 40_000 + i * 6 * MIN, reader(sb, () => PR_OPENED), { send: () => {}, since, pullRequest: prReader(() => 'merged'), pullRequestFiles: files, maxMs: 10 * MIN }).run();
      since = o.key;
      report = o.report;
    }
    const ev = journal(sb).find((e) => e.event === 'session.auto_closed')!;
    assert.equal(/kharos-permissions\.json/.test(ev.reason), warned);
    // The advice survives the cut the follower's report makes.
    if (warned) assert.match(report.replace(/\s+/g, ' '), /was merged with kharos's hook files, remove them from the branch it was merged into: .*kharos-permissions\.json/);
    else assert.match(ev.reason, /^closed because the pull request it opened, .* was merged, and it sits idle: its turn closed with nothing declared$/);
  }
});

test('pr files: the doctor warns about an open session\'s pull request that carries them, and not about one that does not', () => {
  for (const [files, warned] of [[withFiles, true], [noFiles, false]] as const) {
    const sb = sandbox();
    const id = openOne(sb);
    updateRegistry(sb.paths, (reg) => {
      reg.sessions[id]!.prs_opened = [PR];
    });
    const checks = runDoctor(sb.paths, { now: T0 + 5 * MIN, env: sb.env }, { ...doctorDeps, pullRequestFiles: files }).filter((c) => c.name === 'pull request files');
    assert.equal(checks.length, warned ? 1 : 0);
    if (warned) {
      assert.equal(checks[0]!.level, 'warn');
      assert.match(checks[0]!.detail, /kharos-permissions\.json/);
      assert.match(checks[0]!.fix?.join(' ') ?? '', /Remove those files/);
    }
  }
});

test('pr files: the doctor gives the advice for where the pull request stands', () => {
  for (const [state, advice, fix] of [['merged', /remove them from the branch it was merged into/, /merged into/], ['closed', /closed without merging, carried kharos's hook files: [^:;]*$/, null]] as const) {
    const sb = sandbox();
    const id = openOne(sb);
    updateRegistry(sb.paths, (reg) => {
      reg.sessions[id]!.prs_opened = [PR];
      reg.sessions[id]!.pr_states = { [PR]: { state, at: new Date(T0).toISOString() } };
    });
    const [check] = runDoctor(sb.paths, { now: T0 + 5 * MIN, env: sb.env }, { ...doctorDeps, pullRequestFiles: withFiles }).filter((c) => c.name === 'pull request files');
    assert.match(check!.detail, advice);
    assert.doesNotMatch(check!.detail, FIX);
    if (fix) assert.match(check!.fix?.join(' ') ?? '', fix);
    else assert.equal(check!.fix, undefined);
  }
});
