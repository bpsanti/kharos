// Property tests of how a session's state is decided (fast-check). Logs are generated as text lines in the
// format RemoteTrigger get_run_log returns and parsed by kharos's own parser, so the events and their keys
// are the ones a real read would give, with repeated timestamps. FAST_CHECK_RUNS sets the cases per property.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import fc from 'fast-check';
import { classify, lastActive, readWork, type Verdict } from '../src/classify.ts';
import { DEFAULT_WATCH } from '../src/config.ts';
import { mergePage, parseLog, type LogEvent } from '../src/logparse.ts';
import { idleForPrClose } from '../src/pr-close.ts';
import { holdsSlot, TERMINAL_STATES, WAITS_ON_YOU, type Session } from '../src/registry.ts';

const RUNS = Number(process.env.FAST_CHECK_RUNS ?? 300);

// --- A generated session ------------------------------------------------------------------------------

type Opener = 'person' | 'probe' | 'report_ask' | 'task_notification' | 'hook_feedback' | 'event' | 'continued';
type Mark = 'none' | 'done_ok' | 'done_failed' | 'question' | 'wait';
interface TurnSpec {
  opener: Opener;
  tools: number;
  /** The mark in the closing speech, and one said earlier in the turn, before any tool call. */
  mark: Mark;
  early: Mark;
  /** Milliseconds added before each line: zero gives two events the same timestamp. */
  gaps: number[];
}
interface SessionSpec {
  turns: TurnSpec[];
  /** The last turn has no result line yet. */
  open: boolean;
}

const MARK_TEXT: Record<Mark, string> = {
  none: 'Still going.',
  done_ok: 'KHAROS-DONE {"status":"ok","pr":null,"branch":null,"summary":"all done"}',
  done_failed: 'KHAROS-DONE {"status":"failed","pr":null,"branch":null,"summary":"could not"}',
  question: 'KHAROS-QUESTION {"question":"which one?"}',
  wait: 'KHAROS-WAIT {"for":"ci"}',
};
const OPENER_TEXT: Record<Exclude<Opener, 'event' | 'continued'>, string> = {
  person: 'Please also do this.',
  probe: 'kharos: your turn closed without the end mark. If you have finished, send the KHAROS-DONE line as your last message. If not, go on with your work.',
  report_ask: 'kharos: send part 1 of your final report now.',
  task_notification: '<task-notification> <task-id>bt1</task-id> <status>completed</status>',
  hook_feedback: 'Stop hook feedback: [command hook]: push your work',
};

const opener = fc.constantFrom<Opener>('person', 'probe', 'report_ask', 'task_notification', 'hook_feedback', 'event', 'continued');
const systemOpener = fc.constantFrom<Opener>('probe', 'report_ask', 'task_notification', 'hook_feedback', 'event', 'continued');
const mark = fc.constantFrom<Mark>('none', 'none', 'none', 'done_ok', 'done_failed', 'question', 'wait');
const turnSpec = (o: fc.Arbitrary<Opener>): fc.Arbitrary<TurnSpec> =>
  fc.record({ opener: o, tools: fc.integer({ min: 0, max: 3 }), mark, early: mark, gaps: fc.array(fc.constantFrom(0, 0, 1, 7, 900), { minLength: 14, maxLength: 14 }) });
const sessionSpec: fc.Arbitrary<SessionSpec> = fc.record({ turns: fc.array(turnSpec(opener), { minLength: 1, maxLength: 7 }), open: fc.boolean() }).map((s) => {
  // the first turn is the launch's own prompt
  s.turns[0] = { ...(s.turns[0] as TurnSpec), opener: 'person' };
  return s;
});

const START = Date.parse('2026-11-01T00:00:00Z');

/** The lines of a session, as the service writes them. `scale` stretches every gap. */
function lines(spec: SessionSpec, scale = 1, startMs = START, from = 0): { lines: string[]; endMs: number; n: number } {
  let t = startMs;
  let n = from;
  const out: string[] = [];
  const stamp = (gap: number) => {
    t += gap * scale;
    return new Date(t).toISOString().replace('Z', '000Z');
  };
  spec.turns.forEach((turn, ti) => {
    let g = 0;
    const gap = () => turn.gaps[g++ % turn.gaps.length] as number;
    const line = (kind: string, text: string) => out.push(`[${stamp(gap())}] ${kind}: ${text} #${n++}`);
    if (turn.opener !== 'event' && turn.opener !== 'continued') out.push(`[${stamp(gap() + 1)}] user: ${OPENER_TEXT[turn.opener]} #${n++}`);
    if (turn.opener !== 'continued' || ti === 0) line('init', 'model=claude-opus-5-5 cwd=/home/user/repo');
    if (turn.early !== 'none') line('assistant', MARK_TEXT[turn.early]);
    for (let i = 0; i < turn.tools; i++) {
      out.push(`[${stamp(gap())}] tool_use Bash: {"command":"step ${n++}"}`);
      line('tool_result', 'ok');
    }
    line('assistant', MARK_TEXT[turn.mark]);
    const last = ti === spec.turns.length - 1;
    if (!(last && spec.open)) out.push(`[${stamp(gap())}] result: success is_error=false turns=${turn.tools + 1} duration=3s — ${MARK_TEXT[turn.mark]} #${n++}`);
  });
  return { lines: out, endMs: t, n };
}

const parse = (ls: readonly string[]): LogEvent[] => parseLog(ls.join('\n')).events;

/** What the generator knows, without the code under test: did a turn end declare the end since the last person message. */
function oracle(spec: SessionSpec): boolean {
  let ended = false;
  spec.turns.forEach((turn, ti) => {
    if (turn.opener === 'person') ended = false;
    const stopped = !(ti === spec.turns.length - 1 && spec.open);
    // The closing speech is what the turn said after its last tool call: with no tool call, a mark said early
    // is in it, and the last mark said stands. A question or a wait said last is no end.
    const said = turn.mark !== 'none' ? turn.mark : turn.tools === 0 ? turn.early : 'none';
    if (stopped && (said === 'done_ok' || said === 'done_failed')) ended = true;
  });
  return ended;
}

/** The verdict a read gives at `now`, with the newest page seen `reads` times in a row. */
function verdictOf(events: readonly LogEvent[], now?: number, reads = 1): Verdict {
  const last = lastActive(events);
  const at = now ?? (last ? last.t + 1 : START);
  return classify({ events, seenStart: true, startedAt: START, now: at, watch: DEFAULT_WATCH, stopReads: last?.kind === 'result' ? { key: last.key, reads } : null });
}

/** A session record as a read leaves it, with only what the slot and the pull request close read. */
function recordOf(events: readonly LogEvent[], v: Verdict, reads = 2): Session {
  const last = lastActive(events);
  const work = readWork(events);
  return {
    step: 'open',
    state: v.state,
    holds_slot: v.slot !== false,
    notice: v.notice ? { event: `session.${v.notice}`, at: '' } : null,
    result: { status: work.work === 'done' ? (work.done?.status ?? null) : null, pr: null, branch: null, summary: null, question: null },
    stop_reads: last?.kind === 'result' ? { key: last.key, reads } : null,
    prs_opened: ['https://github.com/example/demo/pull/1'],
  } as unknown as Session;
}

const ended = (v: Verdict) => TERMINAL_STATES.has(v.state);
/** The state with its time-only warnings taken off: a silent open turn is a working one. */
const core = (v: Verdict) => (v.state === 'silent' ? 'running' : v.state);

// --- Properties ------------------------------------------------------------------------------------------

test('a session ends only on its own end mark at a turn end after the last message from a person', () => {
  fc.assert(
    fc.property(sessionSpec, (spec) => {
      const v = verdictOf(parse(lines(spec).lines));
      assert.equal(ended(v), oracle(spec), `${v.state}: ${v.reason}`);
    }),
    { numRuns: RUNS },
  );
});

test('no time decides: stretching every gap between events a million times, or reading days later, gives the same state, question and slot', () => {
  fc.assert(
    fc.property(sessionSpec, fc.integer({ min: 1, max: 3 }), (spec, reads) => {
      const a = parse(lines(spec, 1).lines);
      const b = parse(lines(spec, 1_000_000).lines);
      const va = verdictOf(a, undefined, reads);
      const vb = verdictOf(b, undefined, reads);
      assert.deepEqual([va.state, va.ask !== undefined, va.slot], [vb.state, vb.ask !== undefined, vb.slot]);
      // Read thirty days after its last event: only warnings may differ.
      const late = verdictOf(a, lastActive(a)!.t + 30 * 24 * 3600_000, reads);
      assert.deepEqual([core(late), late.ask !== undefined, late.slot], [core(va), va.ask !== undefined, va.slot]);
    }),
    { numRuns: RUNS },
  );
});

test('an ended session never runs again or takes a slot, whatever the log brings, until a person speaks', () => {
  const extension = fc.record({ turns: fc.array(turnSpec(systemOpener), { minLength: 1, maxLength: 5 }), open: fc.boolean() });
  fc.assert(
    fc.property(sessionSpec, extension, (spec, more) => {
      const first = lines({ ...spec, open: false });
      const before = verdictOf(parse(first.lines));
      fc.pre(ended(before));
      const grown = [...first.lines, ...lines(more, 1, first.endMs + 1, first.n).lines];
      const after = verdictOf(parse(grown));
      assert.ok(ended(after), `${before.state} -> ${after.state}`);
      assert.equal(holdsSlot(recordOf(parse(grown), after)), false);
      const spoken = [...grown, `[${new Date(first.endMs + 10 ** 9).toISOString().replace('Z', '000Z')}] user: One more thing. #x`];
      assert.equal(ended(verdictOf(parse(spoken))), false);
    }),
    { numRuns: RUNS },
  );
});

test('a session holds a slot exactly while it can run without a person, and one that waits on a person has the notice that says so', () => {
  fc.assert(
    fc.property(sessionSpec, fc.integer({ min: 1, max: 14 }), fc.boolean(), (spec, reads, asked) => {
      const events = parse(lines(spec).lines);
      const last = lastActive(events)!;
      const probe = asked && last.kind === 'result' ? { for: last.key, at: last.t, failed: false } : null;
      const v = classify({ events, seenStart: true, startedAt: START, now: last.t + 1, watch: DEFAULT_WATCH, stopReads: last.kind === 'result' ? { key: last.key, reads } : null, asked: probe });
      const free = !holdsSlot(recordOf(events, v, reads));
      const work = readWork(events).work;
      if (ended(v)) return assert.ok(free);
      // A turn that is open, a declared wait, or a stop kharos still asks about holds one; anything else waits on a person.
      const runs = last.kind !== 'result' || work === 'waiting' || (v.state === 'turn_closed' && v.notice === null);
      assert.equal(free, !runs, `${v.state} ${v.notice} ${work}`);
      if (free) assert.ok(v.notice !== null && WAITS_ON_YOU.has(`session.${v.notice}`), `${v.state} waits with no notice`);
    }),
    { numRuns: RUNS },
  );
});

test("the forge's word is taken only from a session that stopped with nothing declared", () => {
  fc.assert(
    fc.property(sessionSpec, (spec) => {
      const events = parse(lines(spec).lines);
      const v = verdictOf(events, undefined, 2);
      if (!idleForPrClose(recordOf(events, v), events)) return;
      assert.equal(readWork(events).work, 'undeclared');
      assert.equal(lastActive(events)?.kind, 'result');
      assert.equal(v.state, 'turn_closed');
    }),
    { numRuns: RUNS },
  );
});

// --- Reading a log in pages -------------------------------------------------------------------------------

/** A page of a log as get_run_log returns it: `size` lines ending at `end`, with the notice when older ones exist. */
function page(all: readonly string[], end: number, size: number): string {
  const start = Math.max(0, end - size);
  return [...(start > 0 ? ['(older events exist: pass next_cursor as cursor)'] : []), ...all.slice(start, end)].join('\n');
}

/**
 * Reads a log as kharos does while it grows: the newest page at each read, then, while the stored events
 * have a gap before that page, the older pages a cursor gives, one after another.
 */
function readAsKharos(all: readonly string[], reads: readonly number[], size: number): LogEvent[] {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-pages-'));
  const file = path.join(dir, 'log.jsonl');
  try {
    let stored: LogEvent[] = [];
    for (const end of [...reads, all.length]) {
      let m = mergePage(file, parseLog(page(all, end, size)));
      stored = m.all;
      for (let at = end - size; m.gap && at > 0; at -= size) {
        m = mergePage(file, parseLog(page(all, at, size)), { before: m.oldest });
        stored = m.all;
      }
    }
    return stored;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('pages read as kharos reads them, newest first and older ones by cursor, give the state of the whole log', () => {
  fc.assert(
    fc.property(
      sessionSpec.chain((spec) => {
        const all = lines(spec).lines;
        // A follower reads a session from its launch, so its first read finds no more than a page; later reads
        // may find more than a page of new events, and fill the gap from older pages.
        return fc.integer({ min: 2, max: 9 }).chain((size) =>
          fc.tuple(
            fc.constant(all),
            fc.tuple(fc.integer({ min: 1, max: Math.min(size, all.length) }), fc.uniqueArray(fc.integer({ min: 1, max: all.length }), { maxLength: 6 })).map(([first, rest]) => [first, ...rest.filter((r) => r > first).sort((x, y) => x - y)]),
            fc.constant(size),
          ),
        );
      }),
      ([all, reads, size]) => {
        const whole = parse(all);
        const read = readAsKharos(all, reads, size);
        assert.deepEqual(
          read.map((e) => e.key),
          whole.map((e) => e.key),
        );
        const a = verdictOf(read);
        const b = verdictOf(whole);
        assert.deepEqual([a.state, a.notice, a.ask, a.slot], [b.state, b.notice, b.ask, b.slot]);
      },
    ),
    { numRuns: RUNS },
  );
});
