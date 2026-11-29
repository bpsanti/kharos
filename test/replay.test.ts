// The end model replayed on sessions. The committed part replays synthetic logs, one per kind of ending that
// recorded sessions showed, with what the classifier must make of each. The local part, off unless
// KHAROS_REPLAY names kharos state folders (separated by the path delimiter), replays every stored log of
// those folders read-only and compares the classifier's verdict with what kharos recorded; it never writes
// there, and its numbers stay on the machine that ran it.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { classify, lastActive, readWork } from '../src/classify.ts';
import { DEFAULT_WATCH } from '../src/config.ts';
import { parseLog, readStoredEvents, type LogEvent } from '../src/logparse.ts';
import { openedPullRequests } from '../src/track.ts';
import type { Registry, Session } from '../src/registry.ts';

const T = Date.parse('2026-11-20T10:00:00Z');

/** A synthetic log: one line per [seconds after T, line without its timestamp]. */
function log(rows: [number, string][]): LogEvent[] {
  return parseLog(rows.map(([sec, text]) => `[${new Date(T + sec * 1000).toISOString()}] ${text}`).join('\n')).events;
}

const OPEN: [number, string][] = [
  [0, 'user: Fix the flaky test. --- Protocol ... KHAROS-DONE {"status":"ok|failed","pr":"<url or null>"}'],
  [3, 'init: model=claude-opus-5-5 cwd=/home/user/repo'],
  [10, 'tool_use Bash: {"command":"npm test"}'],
  [40, 'tool_result: 1 failing'],
];
const DONE = 'KHAROS-DONE {"status":"ok","pr":"https://github.com/example/demo/pull/9","branch":"fix","summary":"test fixed"}';
const MARKED: [number, string][] = [...OPEN, [60, `assistant: ${DONE}`], [61, `result: success is_error=false turns=4 duration=58s — ${DONE}`]];
const PART = (sec: number): [number, string][] => [
  [sec, 'user: kharos: send part 1 of your final report now.'],
  [sec + 1, 'init: model=claude-opus-5-5 cwd=/home/user/repo'],
  [sec + 4, 'assistant: KHAROS-PART 1/1 Fixed the race in the test.'],
  [sec + 5, 'result: success is_error=false turns=1 duration=4s — KHAROS-PART 1/1 Fixed the race in the test.'],
];
const WOKEN = (sec: number, said: string): [number, string][] => [
  [sec, 'init: model=claude-opus-5-5 cwd=/home/user/repo'],
  [sec + 2, 'tool_use mcp__github__pull_request_read: {"method":"get_check_runs"}'],
  [sec + 3, 'tool_result: {"total_count":3}'],
  [sec + 5, `assistant: ${said}`],
  [sec + 6, `result: success is_error=false turns=2 duration=6s — ${said}`],
];

interface Case {
  kind: string;
  rows: [number, string][];
  /** The state a read gives, the second read of a turn end, and whether a question is due. */
  state: string;
  ask?: boolean;
}

const CASES: Case[] = [
  { kind: 'end mark in the last result line', rows: MARKED, state: 'finished' },
  { kind: 'end mark, then only requests from kharos for the final report', rows: [...MARKED, ...PART(120)], state: 'finished' },
  { kind: 'end mark, then only turns that events woke', rows: [...MARKED, ...WOKEN(600, 'CI is green.'), ...WOKEN(900, 'Merged.')], state: 'finished' },
  { kind: 'end mark, then a message from a person and no new mark', rows: [...MARKED, [300, 'user: Rename the helper too.'], ...WOKEN(301, 'Renamed.').slice(1)], state: 'turn_closed', ask: true },
  { kind: 'end mark with failed', rows: [...OPEN, [60, 'assistant: KHAROS-DONE {"status":"failed","pr":null,"branch":null,"summary":"cannot reproduce"}'], [61, 'result: success is_error=false turns=4 duration=58s']], state: 'failed' },
  { kind: 'open question', rows: [...OPEN, [60, 'assistant: KHAROS-QUESTION {"question":"Skip the test or fix the race?"}'], [61, 'result: success is_error=false turns=4 duration=58s']], state: 'waiting_answer' },
  { kind: 'open permission prompt', rows: [...OPEN, [50, 'tool_use Bash: {"command":"psql -c select"}'], [51, 'permission prompt Bash: {"command":"psql -c select"}']], state: 'waiting_permission' },
  { kind: 'end mark written, its result not in the log yet', rows: MARKED.slice(0, -1), state: 'running' },
  { kind: 'stopped to wait, in prose, with no mark', rows: [...OPEN, [60, 'assistant: CI is still running; the wait in the background will wake me.'], [61, 'result: success is_error=false turns=4 duration=58s']], state: 'turn_closed', ask: true },
  { kind: 'stopped to wait, with the wait mark', rows: [...OPEN, [60, 'assistant: KHAROS-WAIT {"for":"CI"}'], [61, 'result: success is_error=false turns=4 duration=58s']], state: 'waiting_wake' },
  {
    kind: 'no mark; the platform published a pull request',
    rows: [...OPEN, [55, 'code change published: https://github.com/example/demo/pull/9'], [60, 'assistant: Opened the pull request.'], [61, 'result: success is_error=false turns=4 duration=58s']],
    state: 'turn_closed',
    ask: true,
  },
  { kind: 'a Stop hook held the turn after the end mark', rows: [...OPEN, [60, `assistant: ${DONE}`], [61, 'user: Stop hook feedback: [command hook]: push your work'], [62, 'tool_use Bash: {"command":"git push"}'], [63, 'tool_result: pushed'], [64, 'assistant: Pushed.'], [65, 'result: success is_error=false turns=6 duration=60s — Pushed.']], state: 'finished' },
];

test('replay: each kind of ending recorded sessions showed gives the state of the end model', () => {
  for (const c of CASES) {
    const events = log(c.rows);
    const last = lastActive(events)!;
    const v = classify({ events, seenStart: true, startedAt: T, now: last.t + 1000, watch: DEFAULT_WATCH, stopReads: last.kind === 'result' ? { key: last.key, reads: 2 } : null });
    assert.equal(v.state, c.state, c.kind);
    assert.equal(v.ask !== undefined, c.ask === true, c.kind);
  }
  // The pull request the platform published, and the one the end mark names, are known to kharos.
  const published = log(CASES.find((c) => c.kind.startsWith('no mark; the platform'))!.rows);
  assert.deepEqual(openedPullRequests(published, published), ['https://github.com/example/demo/pull/9']);
  assert.equal(readWork(log(MARKED)).done?.pr, 'https://github.com/example/demo/pull/9');
});

// --- The replay of local state folders --------------------------------------------------------------------

/** What kharos recorded for a session, in the words of the end model. */
function recorded(s: Session): string {
  if (s.state === 'finished' || s.state === 'failed' || s.state === 'ended_unmarked') return s.state;
  if (s.step === 'closed') return s.last_notice?.event === 'session.auto_closed' ? 'settled' : 'released';
  return s.state;
}

/** What the end model makes of the stored log and the declarations kharos recorded. */
function replayed(s: Session, events: readonly LogEvent[]): string {
  const last = lastActive(events);
  const v = classify({
    events,
    seenStart: s.seen_start === true,
    startedAt: Date.parse(s.opened_at ?? s.fired_at ?? s.created_at),
    now: (last?.t ?? Date.parse(s.created_at)) + 1000,
    watch: DEFAULT_WATCH,
    stopReads: last?.kind === 'result' ? { key: last.key, reads: 2 } : null,
    asked: s.end_probe ? { for: s.end_probe.for, at: Date.parse(s.end_probe.at), failed: Boolean(s.end_probe.error) } : null,
  });
  if (v.state === 'finished' || v.state === 'failed') return v.state;
  if (s.step === 'closed') return s.last_notice?.event === 'session.auto_closed' ? 'settled' : 'released';
  if (s.archived_at) return 'ended_unmarked';
  return v.state;
}

const folders = (process.env.KHAROS_REPLAY ?? '').split(path.delimiter).filter((d) => d !== '');

test('replay: the stored logs of local state folders (KHAROS_REPLAY)', { skip: folders.length === 0 ? 'set KHAROS_REPLAY to replay local state folders' : false }, (t) => {
  const pairs = new Map<string, number>();
  const differ: string[] = [];
  let sessions = 0;
  for (const dir of folders) {
    const reg = JSON.parse(fs.readFileSync(path.join(dir, 'sessions.json'), 'utf8')) as Registry;
    for (const s of Object.values(reg.sessions)) {
      const file = path.join(dir, 'logs', `${s.id}.jsonl`);
      if (!fs.existsSync(file)) continue;
      sessions++;
      const before = recorded(s);
      const after = replayed(s, readStoredEvents(file));
      const pair = `${before} -> ${after}`;
      pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
      if (before !== after) differ.push(`${path.basename(dir)}/${s.id}: ${pair}`);
    }
  }
  for (const [pair, n] of [...pairs].sort((a, b) => b[1] - a[1])) t.diagnostic(`${n} ${pair}`);
  for (const d of differ) t.diagnostic(`differs: ${d}`);
  t.diagnostic(`${sessions} sessions, ${sessions - differ.length} agree`);
  // Two differences are expected, and no other: an end mark whose turn end the stored log does not have yet,
  // which counts on the read that brings it, and a session an earlier version left in its deadline state,
  // which the end model reads from its log and never ends.
  const ENDS = /^(finished|failed|ended_unmarked|released|settled)$/;
  for (const d of differ) {
    const [before, after] = d.slice(d.indexOf(': ') + 2).split(' -> ') as [string, string];
    assert.ok((before === 'finished' && after === 'running') || (before === 'overdue' && !ENDS.test(after)), d);
  }
});
