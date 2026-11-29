import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endProbe } from '../src/body.ts';
import { classify, NO_ANSWER_READS, normalizeError, readWork, sameErrorRun, type Verdict } from '../src/classify.ts';
import { DEFAULT_WATCH } from '../src/config.ts';
import { transition } from '../src/events.ts';
import { parseLog, type LogEvent } from '../src/logparse.ts';
import type { Session } from '../src/registry.ts';
import { sinceLastUser } from '../src/track.ts';
import { fixture } from './helpers.ts';

const BASE = Date.parse('2026-11-25T17:51:00Z');

/** A synthetic log: [seconds after BASE, kind, tool or null, text]. */
function log(rows: [number, string, string | null, string][]): LogEvent[] {
  return rows.map(([sec, kind, tool, text], seq) => {
    const ts = new Date(BASE + sec * 1000).toISOString();
    return { t: BASE + sec * 1000, ts, kind, tool, text, truncated: false, key: `${seq}`, seq };
  });
}

function at(events: LogEvent[], nowSec: number, over: Partial<Parameters<typeof classify>[0]> = {}): Verdict {
  return classify({ events, seenStart: true, startedAt: BASE, now: BASE + nowSec * 1000, watch: DEFAULT_WATCH, ...over });
}

const START: [number, string, string | null, string][] = [
  [0, 'user', null, 'Fix the typo. --- Protocol ... KHAROS-DONE {"status":"ok|failed","pr":"<url or null>"}'],
  [1, 'env[info]', null, 'Allocating sandbox'],
  [120, 'init', null, 'model=claude-sonnet-5-5 cwd=/home/user/repo'],
];

/** Replays a real log minute by minute, with the reads it had, and returns the states it went through. */
function replay(events: LogEvent[], stepSec: number, extraSec: number, over: Partial<Parameters<typeof classify>[0]> = {}): string[] {
  const t0 = events[0]!.t;
  const t1 = events[events.length - 1]!.t + extraSec * 1000;
  const seen: string[] = [];
  for (let now = t0; now <= t1; now += stepSec * 1000) {
    const v = classify({ events: events.filter((e) => e.t <= now), seenStart: true, startedAt: t0, now, watch: DEFAULT_WATCH, ...over });
    const label = v.notice ? `${v.state}/${v.notice}` : v.state;
    if (seen[seen.length - 1] !== label) seen.push(label);
  }
  return seen;
}

test('classify: a question, an answer, a background command and the end, read every 15 s', () => {
  const page = parseLog(fixture('log-question-background-done.txt'));
  assert.deepEqual(replay(page.events, 15, 120), ['provisioning', 'running', 'waiting_answer/waiting_answer', 'turn_closed', 'finished/finished']);
});

test('classify: the end mark inside the prompt is not an end', () => {
  const page = parseLog(fixture('log-question-background-done.txt'));
  const firstTurn = page.events.filter((e) => e.t <= Date.parse('2026-11-25T18:58:00Z'));
  assert.equal(at(firstTurn, 0, { now: Date.parse('2026-11-25T18:58:00Z'), startedAt: firstTurn[0]!.t }).state, 'running');
});

test('classify: a short session ends finished', () => {
  const page = parseLog(fixture('log-write-done.txt'));
  const now = page.events[page.events.length - 1]!.t + 5000;
  assert.equal(classify({ events: page.events, seenStart: true, startedAt: page.events[0]!.t, now, watch: DEFAULT_WATCH }).state, 'finished');
});

test('classify: a ten-minute foreground command is quiet, not silent', () => {
  const events = log([...START, [130, 'tool_use', 'Bash', '{"command":"cargo test","timeout":600000}'], [721, 'tool_result', null, 'test result: ok']]);
  assert.equal(at(events.slice(0, 4), 720).state, 'running'); // 591 s with no event
  assert.deepEqual(at(events.slice(0, 4), 130 + 16 * 60), { state: 'silent', notice: 'silent', reason: 'no new event for 16 min in an open turn', slot: true });
  assert.equal(at(events.slice(0, 4), 130 + 46 * 60).notice, 'silent_severe');
});

test('classify: a turn that stops with no declaration is asked about once, after two reads show it, and ends only with KHAROS-DONE', () => {
  const rows: [number, string, string | null, string][] = [...START, [200, 'assistant', null, 'all done'], [201, 'result', null, 'success is_error=false turns=9 — all done']];
  const events = log(rows);
  const closedKey = events.at(-1)!.key;
  const reads = (n: number) => ({ stopReads: { key: closedKey, reads: n } });
  // One read: a Stop hook may still hold the turn, so nothing is asked; the time since does not matter.
  assert.deepEqual(at(events, 202, reads(1)), { state: 'turn_closed', notice: null, reason: 'turn closed without a declaration', slot: true });
  assert.deepEqual(at(events, 201 + 600 * 60, reads(1)), at(events, 202, reads(1)));
  assert.deepEqual(at(events, 230, reads(2)), {
    state: 'turn_closed',
    notice: null,
    reason: 'turn closed without a declaration, on two reads; kharos asks the session whether it finished',
    ask: closedKey,
    slot: true,
  });
  // Asked: no second question about the same turn; the session holds its slot while the answer may come.
  const sent = { for: closedKey, at: BASE + 230 * 1000, failed: false };
  assert.deepEqual(at(events, 260, { asked: sent, ...reads(3) }), { state: 'turn_closed', notice: null, reason: 'turn closed without a declaration; kharos asked the session whether it finished', slot: true });
  // No turn answered it in NO_ANSWER_READS reads: a notice for the person, never an end, and no slot.
  assert.deepEqual(at(events, 900, { asked: sent, ...reads(NO_ANSWER_READS) }), {
    state: 'turn_closed',
    notice: 'quiet_unmarked',
    slot: false,
    reason: `turn closed without a declaration: kharos asked the session whether it finished at 17:54 UTC, and no turn answered it in ${NO_ANSWER_READS} reads`,
  });
  assert.match(at(events, 260, { asked: { ...sent, failed: true }, ...reads(3) }).reason, /kharos could not ask the session whether it finished at 17:54 UTC$/);
  // It answers with the end mark: finished.
  const probe: [number, string, string | null, string] = [570, 'user', null, `${endProbe()}`];
  const done = log([...rows, probe, [572, 'init', null, 'model=x'], [580, 'assistant', null, 'KHAROS-PART 1/1 All done.'], [582, 'assistant', null, 'KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"typo fixed"}'], [583, 'result', null, 'success is_error=false']]);
  assert.equal(at(done, 600, { asked: sent }).state, 'finished');
  // It answers with the wait mark: it waits, and holds its slot.
  const waits = log([...rows, probe, [572, 'init', null, 'model=x'], [582, 'assistant', null, 'KHAROS-WAIT {"for":"CI"}'], [583, 'result', null, 'success is_error=false']]);
  assert.deepEqual(at(waits, 600, { asked: sent }), { state: 'waiting_wake', notice: null, reason: 'the session stopped with KHAROS-WAIT: something it started or follows will wake it', slot: true });
  // So does the bare mark as its whole message: a session whose footer never showed the line answers so.
  const bare = log([...rows, probe, [572, 'init', null, 'model=x'], [582, 'assistant', null, 'KHAROS-WAIT'], [583, 'result', null, 'success is_error=false turns=1 duration=1s — KHAROS-WAIT']]);
  assert.deepEqual(at(bare, 600, { asked: sent }), at(waits, 600, { asked: sent }));
  // It answers with words only: the turn stays closed, with the notice, and it is not asked again.
  const words = log([...rows, probe, [572, 'init', null, 'model=x'], [580, 'assistant', null, 'I have not finished yet.'], [581, 'result', null, 'success is_error=false']]);
  assert.deepEqual(at(words, 590, { asked: sent, stopReads: { key: words.at(-1)!.key, reads: 5 } }), {
    state: 'turn_closed',
    notice: 'quiet_unmarked',
    slot: false,
    reason: 'turn closed without a declaration: kharos asked the session whether it finished, and it answered with no end mark, no wait mark and no work',
  });
  // It goes on with its work: running; when that turn stops, it is asked about again.
  const work = [...rows, probe, [572, 'init', null, 'model=x'], [580, 'tool_use', 'Bash', '{"command":"npm test"}'], [590, 'tool_result', null, 'ok']] as [number, string, string | null, string][];
  assert.equal(at(log(work), 600, { asked: sent }).state, 'running');
  const again = log([...work, [600, 'assistant', null, 'Tests pass.'], [601, 'result', null, 'success is_error=false']]);
  assert.equal(at(again, 610, { asked: sent, stopReads: { key: again.at(-1)!.key, reads: 2 } }).ask, again.at(-1)!.key);
  // Anything new after the closed turn reads as running again.
  const woke = log([...START, [200, 'assistant', null, 'waiting'], [201, 'result', null, 'success is_error=false'], [828, 'init', null, 'model=x']]);
  assert.equal(at(woke, 830).state, 'running');
  // A closed turn that asked a question or ended with an error is not asked about.
  const asked = log([...START, [200, 'assistant', null, 'KHAROS-QUESTION {"question":"Which one?"}'], [201, 'result', null, 'success is_error=false']]);
  assert.equal(at(asked, 201 + 30 * 60, { stopReads: { key: asked.at(-1)!.key, reads: 9 } }).state, 'waiting_answer');
  const error = log([...START, [201, 'result', null, 'error_during_execution is_error=true']]);
  assert.equal(at(error, 201 + 30 * 60, { stopReads: { key: error.at(-1)!.key, reads: 9 } }).notice, 'turn_error');
  assert.equal(at(error, 201 + 30 * 60, { stopReads: { key: error.at(-1)!.key, reads: 9 } }).ask, undefined);
});

test('classify: KHAROS-WAIT holds for one stop: what wakes the session owes a new declaration', () => {
  const rows: [number, string, string | null, string][] = [
    ...START,
    [149, 'tool_use', 'Bash', '{"command":"cargo build","run_in_background":true}'],
    [150, 'tool_result', null, 'Command running in background with ID: b01.'],
    [200, 'assistant', null, 'The build runs in the background. KHAROS-WAIT {"for":"the build"}'],
    [201, 'result', null, 'success is_error=false'],
  ];
  assert.equal(at(log(rows), 210).state, 'waiting_wake');
  // A long wait is a warning, never an end, and the session keeps its slot.
  const long = at(log(rows), 201 + 60 * 60);
  assert.deepEqual([long.state, long.notice, long.slot], ['waiting_wake', 'silent', true]);
  // The build's end wakes it, and the turn that follows stops with no mark: it owes a declaration again.
  const woken = log([...rows, [400, 'user', null, '<task-notification> <task-id>b01</task-id> <status>completed</status> </task-notification>'], [401, 'init', null, 'model=x'], [410, 'assistant', null, 'Build passed.'], [411, 'result', null, 'success is_error=false']]);
  assert.equal(at(woken, 420, { stopReads: { key: woken.at(-1)!.key, reads: 2 } }).ask, woken.at(-1)!.key);
  // A question stands over a later wait.
  const asked = log([...START, [200, 'assistant', null, 'KHAROS-QUESTION {"question":"Which one?"}'], [201, 'result', null, 'success'], [300, 'init', null, 'x'], [301, 'assistant', null, 'KHAROS-WAIT {"for":"x"}'], [302, 'result', null, 'success']]);
  assert.equal(at(asked, 310).state, 'waiting_answer');
});

test('classify: no time decides how a stopped session stands, only its declarations and the reads that saw it', () => {
  const rows: [number, string, string | null, string][] = [...START, [200, 'assistant', null, 'all done'], [201, 'result', null, 'success is_error=false']];
  const events = log(rows);
  const key = events.at(-1)!.key;
  for (const nowSec of [202, 201 + 60, 201 + 24 * 3600, 201 + 30 * 24 * 3600]) {
    const v = at(events, nowSec, { stopReads: { key, reads: 1 } });
    assert.deepEqual([v.state, v.notice, v.ask, v.slot], ['turn_closed', null, undefined, true], String(nowSec));
  }
});

test('classify: repeated calls that succeed, or a hook that blocks one, are not a loop', () => {
  const events = log([
    ...START,
    [130, 'tool_use', 'Bash', '{"command":"tools/wait-ci.sh 3"}'],
    [131, 'tool_result', null, 'Error: blocked by hook: use the background form'],
    [140, 'tool_use', 'Bash', '{"command":"tools/wait-ci.sh 3"}'],
    [400, 'tool_result', null, 'checks: 5 pending'],
    [410, 'tool_use', 'Bash', '{"command":"tools/wait-ci.sh 3"}'],
    [700, 'tool_result', null, 'checks: 2 pending'],
    [710, 'tool_use', 'Bash', '{"command":"tools/wait-ci.sh 3"}'],
    [900, 'tool_result', null, 'checks: all green'],
  ]);
  assert.equal(at(events, 901).state, 'running');
});

test('classify: the same error four times in a row is a loop; other errors are not', () => {
  const rows: [number, string, string | null, string][] = [...START];
  for (let i = 0; i < 4; i++) {
    rows.push([200 + i * 10, 'tool_use', 'Bash', '{"command":"npm test"}']);
    rows.push([205 + i * 10, 'tool_result', null, `Error: exit code 1 at /home/user/repo/src/a${i}.ts:${10 + i}`]);
  }
  assert.equal(sameErrorRun(log(rows)), 4);
  assert.equal(at(log(rows), 250).state, 'looping');
  const different = rows.slice(0, 3 + 4).concat([[300, 'tool_use', 'Bash', '{}'], [301, 'tool_result', null, 'Error: module not found']]);
  assert.notEqual(at(log(different), 310).state, 'looping');
  assert.equal(normalizeError('exit code 2 at /a/b.ts:12 id 0123456789abcdef'), normalizeError('exit code 7 at /c/d.ts:99 id fedcba9876543210'));
});

test('classify: failure, permission, deadline, usage limit and provisioning', () => {
  assert.equal(at(log([[0, 'user', null, 'x'], [5, 'env[error]', null, 'Clone failed']]), 10).state, 'failed');
  assert.equal(at(log([...START, [300, 'assistant', null, 'KHAROS-DONE {"status":"failed","pr":null,"branch":null,"summary":"tests do not pass"}'], [301, 'result', null, 'success is_error=false']]), 302).state, 'failed');
  const perm = log([...START, [130, 'tool_use', 'Bash', '{"command":"git push"}'], [131, 'permission_request', 'Bash', 'git push']]);
  assert.equal(at(perm, 400).state, 'waiting_permission');
  assert.equal(at(log([...START, [130, 'tool_use', 'Bash', '{}'], [131, 'permission_request', 'Bash', 'x'], [200, 'tool_result', null, 'ok']]), 210).state, 'running');
  // Running for days is not an end, and no deadline notice exists.
  assert.equal(at(log([...START, [130, 'tool_use', 'Bash', '{}'], [131, 'tool_result', null, 'ok']]), 132 + 3 * 24 * 3600).notice, 'silent_severe');
  assert.equal(at(log([...START, [130, 'result', null, 'error is_error=true — You\'ve hit your usage limit']]), 140).state, 'usage_limit');
  assert.equal(at(log([...START, [130, 'system[api_error]', null, 'rate_limit_error: usage limit reached']]), 140).state, 'usage_limit');
  assert.deepEqual(at(log(START.slice(0, 2)), 60), { state: 'provisioning', notice: null, reason: 'provisioning', slot: true });
  assert.equal(at(log(START.slice(0, 2)), 16 * 60).notice, 'provisioning_slow');
  // A page that starts in the middle of a session has no init line, and that does not mean provisioning.
  assert.equal(at(log([[0, 'tool_result', null, 'ok']]), 30, { seenStart: false }).state, 'running');
  assert.equal(at(log([...START, [130, 'tool_use', 'AskUserQuestion', '{"questions":[]}']]), 140).state, 'waiting_answer');
});

test('classify: a turn that ended with an error is a warning, and the usage limit wins over it', () => {
  assert.deepEqual(at(log([...START, [300, 'result', null, 'error_during_execution is_error=true']]), 301), { state: 'turn_closed', notice: 'turn_error', reason: 'turn ended with an error', slot: false });
  const limited = log([...START, [300, 'assistant', null, 'working'], [301, 'result', null, "error_during_execution is_error=true — You've hit your usage limit"]]);
  assert.equal(at(limited, 310).state, 'usage_limit');
});

test('classify: a usage limit the session writes about is its own text, not the plan limit', () => {
  const done = log([...START, [300, 'assistant', null, 'KHAROS-DONE {"status":"ok","pr":null,"branch":"limits","summary":"Add a per-user usage limit to the API"}'], [301, 'result', null, 'success is_error=false — KHAROS-DONE {"status":"ok","pr":null,"branch":"limits","summary":"Add a per-user usage limit to the API"}']]);
  assert.equal(at(done, 310).state, 'finished');
  const question = log([...START, [300, 'result', null, 'success is_error=false — KHAROS-QUESTION {"question":"Should the plan limit be per org? The usage limit reached today was per user."}']]);
  assert.equal(at(question, 310).state, 'waiting_answer');
  const prose = log([...START, [300, 'result', null, 'success is_error=false — documented what happens when the usage limit is reached']]);
  assert.equal(at(prose, 310).state, 'turn_closed');
});

test('classify: a message after an error wakes the session; it reads as running and can finish', () => {
  const errored: [number, string, string | null, string][] = [...START, [300, 'result', null, 'error_during_execution is_error=true']];
  const woken: [number, string, string | null, string][] = [...errored, [900, 'user', null, 'Try again with the other branch.'], [905, 'tool_use', 'Bash', '{"command":"git switch other"}']];
  assert.equal(at(log(woken), 910).state, 'running');
  const done: [number, string, string | null, string][] = [...woken, [950, 'tool_result', null, 'Switched'], [960, 'assistant', null, 'KHAROS-DONE {"status":"ok","pr":null,"branch":"other","summary":"done"}'], [961, 'result', null, 'success is_error=false']];
  assert.equal(at(log(done), 970).state, 'finished');
});

test('classify: an environment error counts only in the current turn and before the first init', () => {
  const late = log([...START, [200, 'env[error]', null, 'Lost connection to the runner'], [210, 'tool_use', 'Bash', '{}']]);
  assert.notEqual(at(late, 220).state, 'failed');
  const old = log([[0, 'user', null, 'x'], [5, 'env[error]', null, 'Clone failed'], [600, 'user', null, 'Try again.'], [610, 'init', null, 'model=x'], [620, 'tool_use', 'Bash', '{}']]);
  assert.equal(at(old, 630).state, 'running');
});

function session(over: Partial<Session> = {}): Session {
  return {
    id: 'k-0001', title: 't', profile: 'p', account: 'a', repo: 'https://github.com/example/demo', revision: 'main', model: 'm', environment: 'env_1',
    instruction_sha256: '', launched_by: null, trigger_id: 'trig_1', session_id: 'cse_1', url: 'https://claude.ai/code/session_1', created_at: new Date(BASE).toISOString(),
    fired_at: null, step: 'open', state: 'running', state_since: new Date(BASE).toISOString(), pending_state: null, last_event_at: null, last_read_at: null, reads: 0,
    read_failures: 0, closed_turns: 0, notice: null, last_notice: null, result: { status: null, pr: null, branch: null, summary: null, question: null },
    extra_outputs: [], pending_cursor: null, cursor_reads: 0, seen_start: true, runs_seen_empty_at: null, closed_at: null, error: null, ...over,
  };
}

test('events: one event per change, a reminder after renotify_min, and back when it clears', () => {
  const s = session();
  const silent: Verdict = { state: 'silent', notice: 'silent', reason: 'no new event for 16 min in an open turn' };
  const first = transition(s, silent, BASE + 60_000, 60, false);
  assert.deepEqual(first.map((e) => [e.event, e.class, e.previous_state]), [['session.silent', 'needs_you', 'running']]);
  assert.match(first[0]!.id, /^k-0001:silent:\d+$/);
  assert.equal(transition(s, silent, BASE + 120_000, 60, false).length, 0);
  assert.equal(transition(s, silent, BASE + 62 * 60_000, 60, false).length, 1);
  const severe = transition(s, { state: 'silent', notice: 'silent_severe', reason: 'r' }, BASE + 63 * 60_000, 60, false);
  assert.equal(severe[0]?.event, 'session.silent_severe');
  const back = transition(s, { state: 'running', notice: null, reason: 'running' }, BASE + 64 * 60_000, 60, false);
  assert.deepEqual(back.map((e) => [e.event, e.class, e.open_notice]), [['session.back', 'progress', 'session.silent_severe']]);
  assert.equal(transition(s, { state: 'running', notice: null, reason: 'running' }, BASE + 65 * 60_000, 60, false).length, 0);
});

test('events: a finish is said once, carries the summary, and tells whether a notice was open', () => {
  const s = session({ result: { status: 'ok', pr: 'https://github.com/example/demo/pull/3', branch: 'fix', summary: 'done\u0007 well', question: null } });
  transition(s, { state: 'waiting_answer', notice: 'waiting_answer', reason: 'q' }, BASE, 60, false);
  const fin = transition(s, { state: 'finished', notice: 'finished', reason: 'the session wrote its end mark' }, BASE + 1000, 60, false);
  assert.equal(fin[0]?.class, 'terminal');
  assert.equal(fin[0]?.summary, 'done well');
  assert.equal(fin[0]?.open_notice, 'session.waiting_answer');
  assert.equal(fin[0]?.pr, 'https://github.com/example/demo/pull/3');
  assert.equal(transition(s, { state: 'finished', notice: 'finished', reason: 'x' }, BASE + 99 * 60_000, 60, false).length, 0);
});

test('events: looping and usage limit count only when two reads agree', () => {
  const s = session();
  const loop: Verdict = { state: 'looping', notice: 'looping', reason: 'r' };
  assert.equal(transition(s, loop, BASE, 60, true).length, 0);
  assert.equal(s.state, 'running');
  assert.equal(transition(s, loop, BASE + 600_000, 60, true).length, 1);
  assert.equal(s.state, 'looping');
});

test('classify: a real permission prompt, with a parallel call answered, waits for the person', () => {
  const page = parseLog(fixture('log-permission-prompt.txt'));
  const prompt = page.events.find((e) => e.kind === 'permission prompt');
  assert.equal(prompt?.tool, 'Bash');
  const now = page.events[page.events.length - 1]!.t + 60_000;
  const v = classify({ events: page.events, seenStart: true, startedAt: page.events[0]!.t, now, watch: DEFAULT_WATCH });
  assert.equal(v.state, 'waiting_permission');
  // A message from a person queues behind the prompt; it does not answer it.
  const queued = log([[0, 'user', null, 'Skip that step.']]).map((e) => ({ ...e, t: now, ts: new Date(now).toISOString() }));
  assert.equal(classify({ events: [...page.events, ...queued], seenStart: true, startedAt: page.events[0]!.t, now, watch: DEFAULT_WATCH }).state, 'waiting_permission');
  // The model speaking again means the prompt was answered.
  const moved = [...page.events, { ...queued[0]!, kind: 'assistant', text: 'Skipped.' }];
  assert.notEqual(classify({ events: moved, seenStart: true, startedAt: page.events[0]!.t, now, watch: DEFAULT_WATCH }).state, 'waiting_permission');
});

test('log: kinds of several words, and MCP tool names', () => {
  const page = parseLog('[2026-11-25T20:20:35.572270Z] permission prompt Bash: {"command":"x"}\n[2026-11-25T20:20:36.000000Z] tool_use mcp__github__create_pull_request: {}\n[2026-11-25T20:20:37.000000Z] user: Mid: run');
  assert.deepEqual(page.events.map((e) => [e.kind, e.tool]), [['permission prompt', 'Bash'], ['tool_use', 'mcp__github__create_pull_request'], ['user', null]]);
  assert.equal(page.events[2]?.text, 'Mid: run');
});

test('classify: an end mark stands when pull request events wake the session, while that turn runs and once it closes', () => {
  const done: [number, string, string | null, string][] = [
    ...START,
    [200, 'assistant', null, 'Opened the PR. KHAROS-DONE {"status":"ok","pr":"https://github.com/example/demo/pull/4","branch":"fix","summary":"fixed"}'],
    [201, 'result', null, 'success is_error=false'],
    [202, 'init', null, 'model=x'],
    [203, 'tool_use', 'mcp__github__pull_request_read', '{"method":"get_check_runs"}'],
  ];
  assert.equal(at(log(done), 210).state, 'finished');
  const closed = log([...done, [205, 'tool_result', null, '{"total_count":3}'], [206, 'assistant', null, 'CI still running.'], [207, 'result', null, 'success is_error=false']]);
  assert.equal(at(closed, 300).state, 'finished');
  // The mark counts at its turn end: written, with the result not in the log yet, it declares nothing.
  assert.equal(at(log(done.slice(0, 4)), 200).state, 'running');
});

test('classify: a tool call in the same turn after the end mark keeps the session running', () => {
  const rows: [number, string, string | null, string][] = [
    ...START,
    [200, 'assistant', null, 'KHAROS-DONE {"status":"ok","pr":null,"branch":"fix","summary":"fixed"}'],
    [201, 'tool_use', 'Bash', '{"command":"git push"}'],
  ];
  assert.equal(at(log(rows), 210).state, 'running');
  const closed = log([...rows, [205, 'tool_result', null, 'pushed'], [206, 'assistant', null, 'Pushed.'], [207, 'result', null, 'success is_error=false']]);
  assert.notEqual(at(closed, 300).state, 'finished');
});

test('classify: a question in a turn that events woke after the end mark does not reopen the work; only a person does', () => {
  const rows: [number, string, string | null, string][] = [
    ...START,
    [200, 'assistant', null, 'KHAROS-DONE {"status":"ok","pr":"https://github.com/example/demo/pull/4","branch":"fix","summary":"fixed"}'],
    [201, 'result', null, 'success is_error=false'],
    [202, 'init', null, 'model=x'],
    [203, 'assistant', null, 'KHAROS-QUESTION {"question":"CI fails on lint, should I fix it?"}'],
    [204, 'result', null, 'success is_error=false'],
  ];
  assert.equal(at(log(rows), 300).state, 'finished');
  assert.equal(at(log([...rows, [400, 'user', null, 'Yes, fix the lint.'], [401, 'init', null, 'model=x'], [402, 'tool_use', 'Bash', '{}']]), 410).state, 'running');
});

test('classify: a question stands when a Stop hook of the repository answers right after it', () => {
  const page = parseLog(fixture('log-stop-hook-question.txt'));
  const v = at(page.events, 0, { now: page.events[page.events.length - 1]!.t + 30_000, startedAt: page.events[0]!.t });
  assert.equal(v.state, 'waiting_answer');
  assert.match(readWork(page.events).question ?? '', /pre-push check refused it/);
});

test('classify: an end mark stands when a Stop hook makes the session push before its turn closes', () => {
  const page = parseLog(fixture('log-stop-hook-done.txt'));
  const events = page.events;
  assert.equal(at(events, 0, { now: events[events.length - 1]!.t + 30_000, startedAt: events[0]!.t }).state, 'finished');
  // The Stop hook ran because the session ended its turn: the mark before it is that stop's declaration. While
  // the push the hook asked for still runs, the end waits for that turn to close before kharos collects the report.
  const pushing = events.slice(0, 7);
  assert.equal(pushing[pushing.length - 1]!.kind, 'tool_use');
  assert.equal(at(pushing, 0, { now: events[6]!.t + 5000, startedAt: events[0]!.t }).state, 'finished');
  assert.equal(at(pushing, 0, { now: events[6]!.t + 5000, startedAt: events[0]!.t, collect: true }).state, 'running');
  // Before the Stop hook's feedback, the mark is in a turn that has not stopped: no declaration yet.
  assert.equal(at(events.slice(0, 5), 0, { now: events[4]!.t + 5000, startedAt: events[0]!.t }).state, 'running');
});

test('sinceLastUser: hook feedback and task notifications are not a message from a person', () => {
  const events = log([
    [0, 'user', null, 'Do the work.'],
    [5, 'assistant', null, 'KHAROS-QUESTION {"question":"Which one?"}'],
    [5, 'result', null, 'success is_error=false'],
    [6, 'user', null, 'Stop hook feedback: [command hook]: push first'],
    [7, 'user', null, '<task-notification> <task-id>b1</task-id> completed'],
    [8, 'user', null, 'SubagentStop hook feedback: [command hook]: more'],
    [9, 'user', null, endProbe()],
  ]);
  assert.equal(sinceLastUser(events).length, 6);
  assert.equal(readWork(events).question, 'Which one?');
  const person = log([
    [0, 'assistant', null, 'KHAROS-QUESTION {"question":"Which one?"}'],
    [1, 'result', null, 'success'],
    [5, 'user', null, 'The second one. Stop hook feedback: is a phrase too'],
  ]);
  assert.equal(readWork(person).question, null);
});
