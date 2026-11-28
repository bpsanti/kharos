// The final report: kharos collects it after the end mark, one part per turn, and the end waits for it.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { readAuthStatus } from '../src/account.ts';
import { footer, reportAsk } from '../src/body.ts';
import { classify, REPORT_MAX_PARTS, type Verdict } from '../src/classify.ts';
import { close, CommandError, list, result, sendMessage, show } from '../src/commands.ts';
import { DEFAULT_WATCH } from '../src/config.ts';
import { postToolUse, preToolUse, type HookInput } from '../src/hook.ts';
import { prepare } from '../src/launch.ts';
import { parseLog } from '../src/logparse.ts';
import { activeCount, loadRegistry, updateRegistry } from '../src/registry.ts';
import { acknowledge, wait, type Reader, type WaitOptions } from '../src/wait.ts';
import { HEADS_OK, partTurn, reportAnswers, response, sandbox, T0, withReport, writeConfig, type Sandbox } from './helpers.ts';

const SID = 'cse_01TESTSESSIONAAAAAAAAAAA';
const TRIG = 'trig_01TESTROUTINEAAAAAAAAAAA';
const MIN = 60_000;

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

/** A log line `sec` seconds after T0. */
function line(sec: number, text: string): string {
  return `[${new Date(T0 + sec * 1000).toISOString()}] ${text}`;
}

/** The page a read at `now` would get from a log: the lines written by then. */
function pageAt(log: string, now: number): string {
  const cut = `[${new Date(now).toISOString().slice(0, 19)}`;
  return log
    .split('\n')
    .filter((l) => !l.startsWith('[') || l.slice(0, 20) <= cut)
    .join('\n');
}

/** A reader that answers like the real one: the hook stores, classifies and queues what the page holds. */
function reader(sb: Sandbox, log: () => string): Reader {
  return async (_paths, rs, _env, now) => {
    for (const r of rs) {
      if (r.action === 'get_run_log') postToolUse(sb.ctx(now), h({ action: 'get_run_log', ...r.params }, response(200, { session_id: SID, next_cursor: null }, pageAt(log(), now)), 'reader'));
      else postToolUse(sb.ctx(now), h({ action: 'list_runs', ...r.params }, response(200, { data: [{ id: SID, status: 'running' }] }), 'reader'));
    }
    return { ok: true, cost_usd: 0.0002 * rs.length, error: null };
  };
}

const account = () => readAuthStatus(sandbox().env)?.account ?? null;

/** A follower on a fake clock: each pause moves the clock, each read takes four seconds, and `send` gets the clock. */
function follower(sb: Sandbox, start: number, log: () => string, send: (now: () => number) => NonNullable<WaitOptions['send']>, extra: Partial<WaitOptions> = {}, beforeRead: () => void = () => {}) {
  let t = start;
  const now = () => t;
  const read = reader(sb, log);
  const opts: WaitOptions = {
    id: 'k-0001',
    since: null,
    maxMs: 15 * MIN,
    minIntervalMs: 15_000,
    maxIntervalMs: 60_000,
    env: sb.env,
    now,
    sleep: async (ms) => {
      t += ms;
    },
    read: async (p, r, e, n, ms) => {
      beforeRead();
      t += 4_000;
      return read(p, r, e, n + 4_000, ms);
    },
    account,
    send: send(now),
    ...extra,
  };
  // As the CLI does: the outcome is printed, and the alerts in it are acknowledged.
  const run = async () => {
    const o = await wait(sb.paths, opts);
    acknowledge(sb.paths, o, 'agent', t);
    return o;
  };
  return { run, now };
}

function journal(sb: Sandbox): Record<string, any>[] {
  return fs.readFileSync(sb.paths.events, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
}

const ends = (sb: Sandbox) => journal(sb).filter((e) => e.schema === 'kharos.event.v1' && e.class === 'terminal');

const DONE = 'KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"typo fixed"}';
const WORK = [
  line(1, 'user: Fix the typo. --- Protocol ... KHAROS-DONE {"status":"ok|failed"}'),
  line(5, 'init: model=claude-opus-5-5 cwd=/home/user/demo'),
  line(30, 'tool_use Bash: {"command":"npm test"}'),
  line(60, 'tool_result: all green'),
];
const END = [line(83, `assistant: ${DONE}`), line(84, `result: success is_error=false turns=9 duration=80s — ${DONE}`)];
const ENDED_AT = T0 + 84_000;

/**
 * What the log of a real session showed where its final report should be: the session wrote each part
 * while it thought, before a call that does nothing, so the log has `[thinking]` in place of every part,
 * then the end mark.
 */
const THOUGHT_PARTS = [
  ...WORK,
  ...[0, 1, 2].flatMap((i) => [
    line(67 + i * 5, 'assistant: [thinking]'),
    line(67 + i * 5, 'tool_use Bash: {"command":"true"}'),
    line(68 + i * 5, 'tool_result: (Bash completed with no output)'),
  ]),
  ...END,
].join('\n');

/** A session that wrote its end mark and nothing of its report, as the footer asks. */
const ENDED = [...WORK, ...END].join('\n');

const REPORT = ['Coverage: every screen opened.', 'Suites: all green.', 'Performance: no regression.'];

test('report: a session whose parts never reached the log is asked for each part in a turn of its own, and ends once the report is in', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const log = { text: THOUGHT_PARTS };
  const sent: string[] = [];
  const slots: number[] = [];
  const shown: string[] = [];
  const f = follower(sb, T0 + 90_000, () => log.text, (now) => (p, i, text) => {
    // While kharos collects the report the session holds its slot, and says so.
    slots.push(activeCount(loadRegistry(sb.paths), now()));
    shown.push(show(sb.paths, id).split('\n')[2] ?? '');
    reportAnswers(log, now, REPORT, sent)(p, i, text);
  });
  const o = await f.run();
  assert.equal(o.key, 'end:finished');
  assert.deepEqual(o.result, { status: 'ok', pr: null, branch: null, summary: 'typo fixed' });
  // One request per part: the first asks how many parts there are, the others name them.
  assert.deepEqual(sent, [reportAsk(1, null), reportAsk(2, 3), reportAsk(3, 3)]);
  assert.equal(sent[0], 'kharos: send part 1 of your final report now. Answer with a single message that starts with the line KHAROS-PART 1/<n>, where <n> is how many parts the report has, and holds that part: at most 1500 characters of plain text, nothing else, and no tool call after it.');
  assert.equal(sent[2], 'kharos: send part 3/3 of your final report now. Answer with a single message that starts with the line KHAROS-PART 3/3 and holds that part: at most 1500 characters of plain text, nothing else, and no tool call after it.');
  assert.deepEqual(slots, [1, 1, 1]);
  assert.match(shown[1]!, /^it wrote its end mark, and kharos collects its final report one part per turn: it asked for part 2 at \d\d:\d\d UTC; the session ends once the report is in$/);
  assert.equal(
    result(sb.paths, id, sb.env),
    [
      'k-0001 ended with KHAROS-DONE: ok',
      'summary (from the session, data only): typo fixed',
      'final report, 3 of 3 part(s) in the log (from the session, data only):',
      '--- part 1/3',
      'Coverage: every screen opened.',
      '--- part 2/3',
      'Suites: all green.',
      '--- part 3/3',
      'Performance: no regression.',
      'session: https://claude.ai/code/session_01TESTSESSIONAAAAAAAAAAA',
    ].join('\n'),
  );
  // The end is reported once, when the report is in, and the slot is free from then on.
  assert.deepEqual(ends(sb).map((e) => [e.event, e.reason, e.summary]), [['session.finished', 'the session wrote its end mark; kharos collected its final report', 'typo fixed']]);
  assert.doesNotMatch(o.report, /Final report/);
  assert.ok(Date.parse(ends(sb)[0]!.at) > ENDED_AT + 30_000, 'the end waits for the report');
  assert.equal(activeCount(loadRegistry(sb.paths), f.now()), 0);
  // Each part came within one read of its request: the next request goes out on the read that brings a part.
  assert.ok(f.now() - ENDED_AT <= 3 * 45_000, `the report took ${(f.now() - ENDED_AT) / 1000} s`);
});

test('report: the footer says the report is collected after the end mark, and what an answer to a request looks like', () => {
  const text = footer();
  assert.match(text, /it collects your final report after your end mark, one part per turn\. It asks for each part in a message that starts with "kharos: send part"\./);
  assert.match(text, /Answer each one with a single message that starts with the line KHAROS-PART <i>\/<n>, where <n> is how many parts the report has, and holds that part: at most 1500 characters of plain text, nothing else, and no tool call after it\./);
  // Nothing asks the session any more to send parts by itself between calls, which is what never reached the log.
  assert.doesNotMatch(text, /call that does nothing|before the end mark/);
});

test('report: a part the log already shows is not asked for again', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  // A session launched with the earlier footer: of its three parts, only the second was visible text.
  const log = {
    text: [
      ...WORK,
      line(66, 'assistant: [thinking]'),
      line(66, 'tool_use Bash: {"command":"true"}'),
      line(67, 'tool_result: (Bash completed with no output)'),
      line(72, `assistant: KHAROS-PART 2/3 ${REPORT[1]}`),
      line(72, 'tool_use Bash: {"command":"true"}'),
      line(73, 'tool_result: (Bash completed with no output)'),
      line(78, 'assistant: [thinking]'),
      line(78, 'tool_use Bash: {"command":"true"}'),
      line(79, 'tool_result: (Bash completed with no output)'),
      ...END,
    ].join('\n'),
  };
  const sent: string[] = [];
  const o = await follower(sb, T0 + 90_000, () => log.text, (now) => reportAnswers(log, now, REPORT, sent)).run();
  assert.equal(o.key, 'end:finished');
  assert.deepEqual(sent, [reportAsk(1, 3), reportAsk(3, 3)]);
  assert.match(result(sb.paths, id, sb.env), /^final report, 3 of 3 part\(s\) in the log \(from the session, data only\):\n--- part 1\/3\nCoverage: every screen opened\.\n--- part 2\/3\nSuites: all green\.\n--- part 3\/3\nPerformance: no regression\.$/m);
});

test('report: a session that does not answer is asked once, held for unmarked_end_min, and then ends with the reason', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const sent: string[] = [];
  let sentAt = 0;
  const f = follower(sb, T0 + 90_000, () => ENDED, (now) => (_p, _i, text) => {
    sent.push(text);
    sentAt = now();
  });
  const o = await f.run();
  assert.equal(o.key, 'end:finished');
  assert.deepEqual(sent, [reportAsk(1, null)]);
  const [end] = ends(sb);
  assert.match(end!.reason, /^the session wrote its end mark; its final report is incomplete in the log: kharos asked for part 1 at \d\d:\d\d UTC, and no answer came$/);
  assert.ok(Date.parse(end!.at) - sentAt > 5 * MIN && Date.parse(end!.at) - sentAt <= 5 * MIN + 65_000, `ended ${(Date.parse(end!.at) - sentAt) / 1000} s after the request`);
  assert.equal(ends(sb).length, 1);
  assert.equal(activeCount(loadRegistry(sb.paths), f.now()), 0);
  // With no part at all, the result says so in the summary only: there is no report to show.
  assert.doesNotMatch(result(sb.paths, id, sb.env), /final report/);
});

test('report: a session that answers without its part is asked two more times, then ends with what is missing', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const log = { text: ENDED };
  const sent: string[] = [];
  // It sends part 1 of 3, then answers every request with a remark instead of the part.
  const f = follower(sb, T0 + 90_000, () => log.text, (now) => (_p, _i, text) => {
    sent.push(text);
    const part = sent.length === 1 ? `KHAROS-PART 1/3 ${REPORT[0]}` : 'The report is in the file.';
    log.text = [log.text, ...partTurn(now() + 2_000, text, part)].join('\n');
  });
  const o = await f.run();
  assert.equal(o.key, 'end:finished');
  // Three parts get five requests at most: one each, and two for answers that came without their part.
  assert.deepEqual(sent, [reportAsk(1, null), reportAsk(2, 3), reportAsk(2, 3), reportAsk(2, 3), reportAsk(2, 3)]);
  assert.equal(ends(sb)[0]!.reason, 'the session wrote its end mark; its final report is incomplete in the log: kharos asked 5 times, and part 2 of 3 did not come');
  assert.match(o.report, /^Final report: incomplete in the log \(kharos asked 5 times, and part 2 of 3 did not come\)$/m);
  const out = result(sb.paths, id, sb.env).split('\n');
  const at = out.indexOf('final report, 1 of 3 part(s) in the log (from the session, data only):');
  assert.ok(at > 0, out.join('\n'));
  assert.deepEqual(out.slice(at + 1, at + 5), [
    '--- part 1/3',
    'Coverage: every screen opened.',
    'The log the tool returns is incomplete here: part(s) 2, 3 of 3 are not in it. kharos stopped asking for the missing parts: kharos asked 5 times, and part 2 of 3 did not come.',
    'Read the whole report on the session page, https://claude.ai/code/session_01TESTSESSIONAAAAAAAAAAA. kharos asks for the report again when the session ends again: /kharos:send k-0001 "Send your KHAROS-DONE line again."',
  ]);
});

test('report: a session that answers every request with its end mark again is asked two more times, then ends with what is missing', async () => {
  const sb = sandbox();
  openOne(sb);
  const log = { text: ENDED };
  const sent: string[] = [];
  // It writes each part while it thinks, and its visible answer is the KHAROS-DONE line again.
  const f = follower(sb, T0 + 90_000, () => log.text, (now) => (_p, _i, text) => {
    sent.push(text);
    log.text = [log.text, ...partTurn(now() + 2_000, text, DONE)].join('\n');
  });
  const o = await f.run();
  assert.equal(o.key, 'end:finished');
  // A report of unknown size gets three requests at most: one for part 1, and two for answers without it.
  assert.deepEqual(sent, [reportAsk(1, null), reportAsk(1, null), reportAsk(1, null)]);
  assert.deepEqual(
    ends(sb).map((e) => [e.event, e.reason]),
    [['session.finished', 'the session wrote its end mark; its final report is incomplete in the log: kharos asked 3 times, and part 1 did not come']],
  );
  assert.equal(activeCount(loadRegistry(sb.paths), f.now()), 0);
});

test('report: a message that reopens a session whose collection ended leaves no request of the old report behind', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const f = follower(sb, T0 + 90_000, () => ENDED, () => () => {});
  assert.equal((await f.run()).key, 'end:finished');
  assert.ok(loadRegistry(sb.paths).sessions[id]!.report_ask, 'the collection sent a request');
  sendMessage(sb.paths, id, 'Now fix the other typo.', sb.env, f.now() + MIN);
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'running');
  assert.deepEqual([s.report_due, s.report_gap], [null, null]);
  assert.match(list(sb.paths, { all: false, now: f.now() + MIN }), /^k-0001  running /m);
  assert.doesNotMatch(show(sb.paths, id), /collects its final report/);
});

test('report: a reopened session whose message never shows ends again with its old report gap, and is not asked for a part', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  // The collection asked for part 1, and no answer came within unmarked_end_min.
  const f = follower(sb, T0 + 90_000, () => ENDED, () => () => {});
  assert.equal((await f.run()).key, 'end:finished');
  const t = f.now() + MIN;
  sendMessage(sb.paths, id, 'Now fix the other typo.', sb.env, t);
  assert.match(list(sb.paths, { all: false, now: t }), /^k-0001  running /m);
  // The message never shows in the log: past the reopen window, the old end stands again.
  const later = t + 5 * MIN + 1_000;
  postToolUse(sb.ctx(later), h({ action: 'get_run_log', session_id: SID }, response(200, { next_cursor: null }, ENDED), 'reader'));
  const s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'finished');
  assert.equal(s.report_due, null);
  assert.equal(activeCount(loadRegistry(sb.paths), later), 0);
  assert.match(ends(sb).at(-1)!.reason, /^the session wrote its end mark; its final report is incomplete in the log: kharos asked for part 1 at \d\d:\d\d UTC, and no answer came; the message sent at \d\d:\d\d UTC did not show in its log within 5 min$/);
});

test('report: a request that cannot be sent is sent again, three times at most', async () => {
  // The first send fails and the second goes through: the report is collected.
  const sb = sandbox();
  openOne(sb);
  const log = { text: ENDED };
  const sent: string[] = [];
  let failures = 1;
  const flaky = (now: () => number) => (p: unknown, i: string, text: string) => {
    if (failures-- > 0) {
      sent.push(`failed: ${text}`);
      throw new CommandError('not sent: network error');
    }
    reportAnswers(log, now, ['Done.'], sent)(p, i, text);
  };
  const o = await follower(sb, T0 + 90_000, () => log.text, flaky).run();
  assert.equal(o.key, 'end:finished');
  assert.deepEqual(sent, [`failed: ${reportAsk(1, null)}`, reportAsk(1, null)]);
  assert.equal(ends(sb)[0]!.reason, 'the session wrote its end mark; kharos collected its final report');

  // Every send fails: after three, the session ends with the reason.
  const down = sandbox();
  const id = openOne(down);
  const tried: string[] = [];
  const shown: string[] = [];
  const f = follower(
    down,
    T0 + 90_000,
    () => ENDED,
    () => (_p, _i, text) => {
      tried.push(text);
      throw new CommandError('not sent: network error');
    },
    {},
    () => shown.push(show(down.paths, id).split('\n')[2] ?? ''),
  );
  assert.equal((await f.run()).key, 'end:finished');
  assert.deepEqual(tried, [reportAsk(1, null), reportAsk(1, null), reportAsk(1, null)]);
  // Between a send that failed and the read that sends it again, the session says so.
  assert.match(shown[1]!, /^it wrote its end mark, and kharos collects its final report one part per turn: its request for part 1, at \d\d:\d\d UTC, did not go through \(not sent: network error\), and its follower sends it again$/);
  assert.equal(ends(down)[0]!.reason, 'the session wrote its end mark; its final report is incomplete in the log: kharos could not send its request for part 1');
  assert.ok(f.now() - ENDED_AT < 5 * MIN, 'three failed sends do not wait for an answer');
});

test('report: a session past its deadline is still asked for its report, and raises no overdue notice', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  updateRegistry(sb.paths, (reg) => {
    reg.sessions[id]!.deadline_min = 1;
  });
  const log = { text: ENDED };
  const sent: string[] = [];
  const o = await follower(sb, T0 + 90_000, () => log.text, (now) => reportAnswers(log, now, REPORT, sent)).run();
  assert.equal(o.key, 'end:finished');
  assert.equal(sent.length, 3);
  assert.deepEqual(journal(sb).filter((e) => e.schema === 'kharos.event.v1').map((e) => e.event), ['session.opened', 'session.finished']);
});

test('report: a session the person closed is not asked for its report, and ends on the read that sees the mark', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  postToolUse(sb.ctx(T0 + 40_000), h({ action: 'get_run_log', session_id: SID }, response(200, { next_cursor: null }, WORK.join('\n')), 'reader'));
  close(sb.paths, id, T0 + 50_000);
  const sent: string[] = [];
  const o = await follower(sb, T0 + 90_000, () => ENDED, () => (_p, _i, text) => void sent.push(text)).run();
  assert.equal(o.key, 'end:closed');
  assert.deepEqual(sent, []);
  assert.equal(loadRegistry(sb.paths).sessions[id]!.state, 'finished');
});

test('report: a session whose pull request was merged is asked for its report, not closed as idle', async () => {
  const sb = sandbox();
  const id = openOne(sb);
  const pr = 'https://github.com/example/demo/pull/7';
  const done = `KHAROS-DONE {"status":"ok","pr":"${pr}","branch":"fix","summary":"typo fixed"}`;
  const log = {
    text: [...WORK, line(70, 'tool_use Bash: {"command":"gh pr create --fill"}'), line(72, `tool_result: ${pr}`), line(83, `assistant: ${done}`), line(84, `result: success is_error=false turns=9 duration=80s — ${done}`)].join('\n'),
  };
  const sent: string[] = [];
  const asked: string[] = [];
  // The session takes its time: each answer comes after the quiet time that would close an idle session.
  const slow = (now: () => number) => (_p: unknown, _i: string, text: string) => {
    sent.push(text);
    log.text = [log.text, ...partTurn(now() + 4 * MIN + 50_000, text, 'KHAROS-PART 1/1 Done.')].join('\n');
  };
  const pullRequest = (url: string) => {
    asked.push(url);
    return { ok: true, state: 'merged' } as const;
  };
  const o = await follower(sb, T0 + 90_000, () => log.text, slow, { pullRequest }).run();
  assert.equal(o.key, 'end:finished');
  assert.deepEqual(sent, [reportAsk(1, null)]);
  assert.deepEqual(asked, [], 'GitHub is not asked about a session whose end is its own mark');
  assert.deepEqual(ends(sb).map((e) => e.event), ['session.finished']);
  assert.equal(loadRegistry(sb.paths).sessions[id]!.step, 'open');
});

test('report: a read without a follower holds the end and leaves the request to the next follower', () => {
  const sb = sandbox();
  const id = openOne(sb);
  const read = (now: number, text: string) => postToolUse(sb.ctx(now), h({ action: 'get_run_log', session_id: SID }, response(200, { next_cursor: null }, text), 'reader'));
  read(T0 + 90_000, ENDED);
  let s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'turn_closed');
  assert.equal(s.result.status, 'ok');
  assert.deepEqual([s.report_due?.part, s.report_due?.total], [1, null]);
  assert.equal(ends(sb).length, 0);
  assert.equal(activeCount(loadRegistry(sb.paths), T0 + 90_000), 1);
  assert.match(list(sb.paths, { all: false, now: T0 + 90_000 }), /^k-0001  collecting report /m);
  assert.match(result(sb.paths, id, sb.env), /^it wrote its end mark, and kharos collects its final report one part per turn: its follower asks for part 1 next; the session ends once the report is in$/m);
  // However long nobody follows it, the end is not given up: the request has not gone out yet.
  read(T0 + 60 * MIN, ENDED);
  s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'turn_closed');
  assert.equal(s.report_due?.part, 1);
  // Once the log shows the report, the session ends.
  read(T0 + 61 * MIN, withReport(ENDED));
  s = loadRegistry(sb.paths).sessions[id]!;
  assert.equal(s.state, 'finished');
  assert.equal(s.report_due, null);
  assert.deepEqual(ends(sb).map((e) => e.event), ['session.finished']);
});

/** The verdict on a log read `afterSec` seconds after its last event, for a session kharos may ask for its report. */
function verdict(lines: string[], afterSec = 5, over: Partial<Parameters<typeof classify>[0]> = {}): Verdict {
  const { events } = parseLog(lines.join('\n'));
  return classify({ events, seenStart: true, startedAt: T0, deadlineMin: 180, now: events.at(-1)!.t + afterSec * 1000, watch: DEFAULT_WATCH, collect: true, ...over });
}

test('report: the end mark alone is the end where kharos may not ask: an archived session, or one the person closed', () => {
  assert.deepEqual(verdict([...WORK, ...END], 5, { collect: false }), { state: 'finished', notice: 'finished', reason: 'the session wrote its end mark' });
  assert.equal(verdict([...WORK, ...END]).state, 'turn_closed');
});

test('report: the request waits for the turn of the end mark to close', () => {
  // A read can land between the mark and the result of its turn: a message sent then would join that turn.
  const open = [...WORK, END[0]!];
  assert.deepEqual(verdict(open, 1), { state: 'running', notice: null, reason: 'the session wrote its end mark; kharos asks for its final report once the turn closes' });
  assert.deepEqual(verdict([...WORK, ...END], 1).askPart, { for: parseLog(END[1]!).events[0]!.key, part: 1, total: null });
  // A turn that never closes does not hold the end for ever.
  assert.deepEqual(verdict(open, 5 * 60 + 1), {
    state: 'finished',
    notice: 'finished',
    reason: 'the session wrote its end mark; its final report is incomplete in the log: the turn that would bring part 1 did not close for 5 min',
    reportGap: 'the turn that would bring part 1 did not close for 5 min',
  });
});

test('report: a session that failed is asked for its report too', () => {
  const failed = 'KHAROS-DONE {"status":"failed","pr":null,"branch":null,"summary":"tests do not pass"}';
  const end = [line(83, `assistant: ${failed}`), line(84, `result: success is_error=false turns=9 duration=80s — ${failed}`)];
  const asked = verdict([...WORK, ...end]);
  assert.deepEqual([asked.state, asked.askPart?.part], ['turn_closed', 1]);
  const answered = verdict([...WORK, ...end, ...partTurn(T0 + 90_000, reportAsk(1, null), 'KHAROS-PART 1/1 The suite fails on main too.')]);
  assert.deepEqual(answered, { state: 'failed', notice: 'failed', reason: 'the session reported that it failed; kharos collected its final report' });
});

test('report: while the session answers a request it is running, and a quiet open turn gives the request up', () => {
  const answering = [...WORK, ...END, ...partTurn(T0 + 90_000, reportAsk(2, 3), 'KHAROS-PART 2/3 Suites: all green.').slice(0, 3)];
  assert.deepEqual(verdict(answering), { state: 'running', notice: null, reason: 'the session wrote its end mark; kharos asked it for part 1 of its final report' });
  // The turn stays open with no new event: the rules below read it, and the end waits for the turn to close.
  const stuck = verdict(answering, 5 * 60 + 1);
  assert.deepEqual([stuck.state, stuck.notice, stuck.askPart], ['running', null, undefined]);
});

test('report: a report of more parts than kharos asks for ends the session with the reason', () => {
  const big = [...WORK, ...END, ...partTurn(T0 + 90_000, reportAsk(1, null), `KHAROS-PART 1/${REPORT_MAX_PARTS + 1} Coverage.`)];
  const v = verdict(big);
  assert.equal(v.state, 'finished');
  assert.equal(v.reportGap, `it has ${REPORT_MAX_PARTS + 1} parts, and kharos asks for at most ${REPORT_MAX_PARTS}`);
  assert.equal(verdict([...WORK, ...END, ...partTurn(T0 + 90_000, reportAsk(1, null), `KHAROS-PART 1/${REPORT_MAX_PARTS} Coverage.`)]).askPart?.part, 2);
});

test('report: a message from a person after the end starts new work, whose end has a report of its own', () => {
  const first = [...WORK, ...END, ...partTurn(T0 + 90_000, reportAsk(1, null), 'KHAROS-PART 1/1 The typo is fixed.')];
  assert.equal(verdict(first).state, 'finished');
  const second = 'KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"test added"}';
  const again = [
    ...first,
    line(300, 'user: Also add a test.'),
    line(302, 'init: model=claude-opus-5-5 cwd=/home/user/demo'),
    line(310, 'tool_use Bash: {"command":"npm test"}'),
    line(330, 'tool_result: all green'),
    line(335, `assistant: ${second}`),
    line(336, `result: success is_error=false turns=4 duration=34s — ${second}`),
  ];
  // The part of the first end is not the report of the second.
  assert.deepEqual([verdict(again).state, verdict(again).askPart?.part, verdict(again).askPart?.total], ['turn_closed', 1, null]);
});

test('report: a session that asks a question after its end mark, or works on, is not asked for a report', () => {
  const question = [...WORK, ...END, line(90, 'init: model=claude-opus-5-5 cwd=/home/user/demo'), line(95, 'assistant: KHAROS-QUESTION {"question":"Should I also fix the other typo?"}'), line(96, 'result: success is_error=false turns=1 duration=5s — KHAROS-QUESTION {"question":"Should I also fix the other typo?"}')];
  assert.deepEqual([verdict(question).state, verdict(question).askPart], ['waiting_answer', undefined]);
  const working = [...WORK, END[0]!, line(85, 'tool_use Bash: {"command":"npm run build"}')];
  assert.deepEqual([verdict(working).state, verdict(working).askPart], ['running', undefined]);
});
