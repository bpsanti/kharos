// The classifier: code, not the model, decides what state a session is in, from the events of its log and
// what kharos recorded about it. Three things are kept apart:
//   1. the turn: a fact of the log, whether a turn is open or the last one stopped;
//   2. the work: a declaration, the session's own mark at a turn end (KHAROS-DONE, KHAROS-QUESTION,
//      KHAROS-WAIT), which a message from a person reopens;
//   3. the slot: whether the session can run without a new act of a person, a policy over the first two.
// A session ends only on a declaration: its end mark here, and outside the classifier the person's close,
// its pull requests ending, or the platform's word (archived, removed, or an environment that never started).
// No rule here ends a session at a time: times only raise notices, which never change the state.
// Reasons are fixed texts: no part of the log is ever copied into them, except the name of the tool a
// permission prompt is for, which the log format limits to a tool name, with the fixed category of why it asks.

import { DONE_MARK, QUESTION_MARK, readDoneMark, readQuestionMark, readWaitMark, WAIT_MARK, type DoneMark } from './body.ts';
import type { WatchConfig } from './config.ts';
import { reportParts, type LogEvent } from './logparse.ts';
import { categoryText, describePermission, NO_RULES, type AskRules, type PermissionRequest } from './permission-request.ts';
import type { State } from './registry.ts';
import { isEndProbe, isPersonMessage, isReportAsk, sinceLastUser } from './track.ts';

/** A condition someone should hear about. `null` means nothing to report. */
export type NoticeKind =
  | 'invisible'
  | 'failed'
  | 'finished'
  | 'ended_unmarked'
  | 'waiting_permission'
  | 'waiting_answer'
  | 'usage_limit'
  | 'looping'
  | 'provisioning_slow'
  | 'silent'
  | 'silent_severe'
  | 'quiet_unmarked'
  | 'auto_closed'
  | 'turn_error';

export interface Verdict {
  state: State;
  notice: NoticeKind | null;
  reason: string;
  /** Only with waiting_permission: what the open prompt asks for. */
  permission?: PermissionRequest;
  /**
   * A turn that stopped with no declaration, seen on two reads and not asked about yet: the key of its result,
   * so kharos asks the session once whether it finished.
   */
  ask?: string;
  /**
   * The end mark stands and the log lacks a part of the final report: kharos asks the session for it,
   * after the closed turn whose result has this key. `total` is null while no part reached the log.
   */
  askPart?: { for: string; part: number; total: number | null };
  /** The end comes with a part of the final report still missing: why kharos stopped asking for it. */
  reportGap?: string;
  /**
   * The session can run without a new act of a person: its turn is open, it declared that something will
   * wake it, or a message to it is on its way. Only then does it hold a watch.max_open slot. Absent: true.
   */
  slot?: boolean;
}

export interface ClassifyInput {
  events: readonly LogEvent[];
  /** The stored events reach the start of the session (some page had no older events). */
  seenStart: boolean;
  /** When the session started: the slow-provisioning notice counts from it. */
  startedAt: number;
  now: number;
  watch: WatchConfig;
  /** The ask rules an open permission prompt is compared with, to tell why it asks; read only when one is open. */
  rules?: () => AskRules;
  /** The question kharos last sent about a turn end: the key of that turn's result, when, and whether the send failed. */
  asked?: { for: string; at: number; failed: boolean } | null;
  /** The last turn end the newest page showed, and on how many of those reads in a row (see STOP_CONFIRM_READS). */
  stopReads?: { key: string; reads: number } | null;
  /**
   * A message the person sent that may not be in the log yet: when, and the key of the newest message from a
   * person the log had then. While the log has no newer one, the message is on its way.
   */
  sent?: { at: number; after: string | null } | null;
  /**
   * kharos may ask the session for its final report once the end mark stands. Not for one the service
   * archived, which takes no message.
   */
  collect?: boolean;
  /** The part kharos last asked for: after which closed turn (its result's key), when, how many sends, and whether the last failed. */
  reportAsked?: { for: string; at: number; part: number; tries: number; failed: boolean } | null;
}

/** The most parts of a final report kharos asks for; a longer report stays whole only on the session page. */
export const REPORT_MAX_PARTS = 100;
/** Requests beyond one per part, for an answer that came without its part. */
const REPORT_SPARE_ASKS = 2;
/** Sends of one request before kharos stops trying. */
const REPORT_SEND_TRIES = 3;

/**
 * Reads of the newest page in a row that show the same turn end before kharos asks the session about it:
 * a Stop hook can hold a turn open right after its result, so one read is no sure stop.
 */
export const STOP_CONFIRM_READS = 2;

/**
 * Reads of the newest page in a row that still show the turn end kharos sent a message about (the question
 * whether it finished, or a request for a part of the final report), after which that message counts as
 * unanswered. A count of reads, not a time: reads come every 15 to 60 seconds.
 */
export const NO_ANSWER_READS = 12;

/** States that need to be seen on two reads in a row before they count. */
export const CONFIRM_TWICE: ReadonlySet<State> = new Set(['usage_limit', 'looping']);

const MIN = 60_000;

// Observed: `permission prompt Bash: {...}`. An answer has no event of its own that is known yet, so a
// prompt counts as answered when the calls that were open at that moment all have results, or when
// the session moved on (the model spoke again, or the turn ended or restarted). A message from a person
// does not answer it: it was seen queued behind the open prompt.
export function isPermissionPrompt(e: LogEvent): boolean {
  return /permission/.test(e.kind) && !/denied|deny|response|granted|allow|answer/.test(e.kind);
}

function isPermissionAnswerKind(e: LogEvent): boolean {
  return /permission/.test(e.kind) && /denied|deny|response|granted|allow|answer/.test(e.kind);
}

/** The index of a permission prompt that has no answer yet, or -1. */
export function openPermission(events: readonly LogEvent[]): number {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i] as LogEvent;
    if (!isPermissionPrompt(e)) continue;
    const before = events.slice(0, i);
    const open = before.filter((x) => x.kind === 'tool_use').length - before.filter((x) => x.kind === 'tool_result').length;
    const after = events.slice(i + 1);
    if (after.some((x) => isPermissionAnswerKind(x) || ['assistant', 'result', 'init'].includes(x.kind))) return -1;
    if (after.filter((x) => x.kind === 'tool_result').length >= Math.max(open, 1)) return -1;
    return i;
  }
  return -1;
}

const USAGE_LIMIT_RE = /usage limit|limit reached|rate[_ ]limit[_ ]error|you(?:'|’)ve hit your|out of (?:extra )?usage|plan limit/i;
const ERROR_RESULT_RE = /\b(?:error|failed|failure|exit code [1-9]\d*|denied|blocked|not found|traceback|exception)\b/i;

/** An error result or a service line (environment, system): text the session did not write itself. */
function isServiceText(e: LogEvent): boolean {
  if (e.kind === 'result') return /is_error=true/.test(e.text);
  return /^(?:env|system)\b/.test(e.kind);
}

/** The text of an error with numbers, paths and ids taken out, so the same failure compares equal. */
export function normalizeError(text: string): string {
  return text
    .replace(/[0-9a-f]{8,}/gi, 'H')
    .replace(/(?:\/[\w.@+-]+)+/g, 'P')
    .replace(/\d+/g, 'N')
    .replace(/\s+/g, ' ')
    .slice(0, 160);
}

/** How many tool calls in a row, at the end of the log, failed with the same tool and the same error. */
export function sameErrorRun(events: readonly LogEvent[]): number {
  let run = 0;
  let key: string | null = null;
  let lastTool: string | null = null;
  for (const e of events) {
    if (e.kind === 'tool_use') {
      lastTool = e.tool;
      continue;
    }
    if (e.kind !== 'tool_result') continue;
    if (ERROR_RESULT_RE.test(e.text)) {
      const k = `${lastTool ?? '?'}|${normalizeError(e.text)}`;
      run = k === key ? run + 1 : 1;
      key = k;
    } else {
      run = 0;
      key = null;
    }
  }
  return run;
}

/**
 * Lines the platform adds that neither open nor stop a turn: the pull request it published, a hook's
 * trouble, a call the auto mode classifier refused. They do not count as the last event of a turn.
 */
const PASSIVE_KINDS: ReadonlySet<string> = new Set(['code change published', 'system', 'permission_denied']);

/** The last event that opens, continues or stops a turn, or undefined when the log has none. */
export function lastActive(events: readonly LogEvent[]): LogEvent | undefined {
  return events.findLast((e) => !PASSIVE_KINDS.has(e.kind));
}

const THINKING_RE = /^\s*\[thinking\]\s*$/;

/** What a turn end declares, from the last mark in what the session said after its last tool call. */
export interface StopDeclaration {
  done: DoneMark | null;
  question: string | null;
  wait: boolean;
}

/**
 * The declaration of a turn end: the last mark in its closing speech, which is what the session said after
 * its last tool call, the result line included when there is one. A mark said before a call, or in a turn
 * that has not closed, declares nothing.
 */
export function stopDeclaration(turn: readonly LogEvent[], result?: LogEvent): StopDeclaration {
  const lastTool = turn.findLastIndex((e) => e.kind === 'tool_use' || e.kind === 'tool_result');
  const speech = [...turn.slice(lastTool + 1).filter((e) => e.kind === 'assistant' && !THINKING_RE.test(e.text)), ...(result ? [result] : [])];
  let out: StopDeclaration = { done: null, question: null, wait: false };
  for (const e of speech) {
    // Within one text, as across texts, the last mark written wins.
    const found: { at: number; said: StopDeclaration }[] = [];
    const done = readDoneMark(e.text);
    if (done) found.push({ at: e.text.lastIndexOf(`${DONE_MARK} {`), said: { done, question: null, wait: false } });
    const question = readQuestionMark(e.text);
    if (question !== null) found.push({ at: e.text.lastIndexOf(`${QUESTION_MARK} {`), said: { done: null, question, wait: false } });
    if (readWaitMark(e.text)) found.push({ at: e.text.lastIndexOf(`${WAIT_MARK} {`), said: { done: null, question: null, wait: true } });
    for (const f of found.sort((x, y) => x.at - y.at)) out = f.said;
  }
  return out;
}

/** What stands about the work: nothing, a wait for something that will wake it, an open question, or the end. */
export type Work = 'undeclared' | 'waiting' | 'question' | 'done';

export interface WorkReading {
  work: Work;
  /** The end mark that stands, and the question that stands. */
  done: DoneMark | null;
  question: string | null;
  /** The last turn end: its result's key, whether it ended in an error, how its turn began, and whether it called a tool. */
  lastStop: { key: string; error: boolean; openedBy: 'person' | 'probe' | 'system'; worked: boolean } | null;
  /** The key of the newest message from a person. */
  lastPerson: string | null;
}

/**
 * The feedback of a repository's Stop hook that held the turn open. Claude Code runs the Stop hook only when
 * the session ends its turn, so what the session said before it is a stop's closing speech, though no result
 * line comes until the turn the hook held closes.
 */
const STOP_HOOK_RE = /^\s*Stop hook feedback:/;

/**
 * Reads the work off the log, a fold over its events in order. A message from a person reopens the work; a
 * turn end declares what its closing speech says: KHAROS-DONE ends it, KHAROS-QUESTION asks (unless it
 * ended), KHAROS-WAIT waits (unless a question stands or it ended), and a turn end with no mark leaves it as
 * it was, except a wait, which is about one stop only. A Stop hook that held the turn marks a turn end for
 * what was said before it. Messages from kharos (the question whether it finished, a request for a part of
 * the final report), task notifications and other hook feedback change nothing.
 */
export function readWork(events: readonly LogEvent[]): WorkReading {
  let work: Work = 'undeclared';
  let done: DoneMark | null = null;
  let question: string | null = null;
  let lastPerson: string | null = null;
  let lastStop: WorkReading['lastStop'] = null;
  let turn: LogEvent[] = [];
  /** The events since the last turn end, or the last Stop hook's feedback: the speech the next one closes. */
  let segment: LogEvent[] = [];
  const declare = (said: StopDeclaration) => {
    if (said.done) {
      work = 'done';
      done = said.done;
      question = null;
    } else if (work !== 'done') {
      if (said.question !== null) {
        work = 'question';
        question = said.question;
      } else if (said.wait) {
        if (work !== 'question') work = 'waiting';
      } else if (work === 'waiting') {
        // What it waited for came, and this stop says nothing: it owes a new declaration.
        work = 'undeclared';
      }
    }
  };
  for (const e of events) {
    if (isPersonMessage(e)) {
      work = 'undeclared';
      done = null;
      question = null;
      lastPerson = e.key;
    }
    // Only after the session spoke: a hook's feedback right after a turn end follows no speech of its own.
    if (e.kind === 'user' && STOP_HOOK_RE.test(e.text) && segment.some((x) => x.kind === 'assistant')) {
      declare(stopDeclaration(segment));
      segment = [];
    }
    if (e.kind !== 'result') {
      turn.push(e);
      segment.push(e);
      continue;
    }
    declare(stopDeclaration(segment, e));
    lastStop = {
      key: e.key,
      error: /is_error=true/.test(e.text),
      openedBy: turn.some(isPersonMessage) ? 'person' : turn.some(isEndProbe) ? 'probe' : 'system',
      worked: turn.some((x) => x.kind === 'tool_use'),
    };
    turn = [];
    segment = [];
  }
  return { work, done, question, lastStop, lastPerson };
}

const hhmm = (t: number) => new Date(t).toISOString().slice(11, 16);

/** On how many reads in a row the newest page showed this turn end as the last one. */
function readsOf(input: ClassifyInput, key: string): number {
  return input.stopReads?.key === key ? input.stopReads.reads : 0;
}

/**
 * The final report, once the end mark stands. The log never shows what a session thought, and a session
 * can write a part of its report while it thinks, between two calls; the last message of a turn is visible
 * text. So kharos asks for each part the log does not have in a turn of its own (`askPart`), and the end
 * event waits until the report is in: a verdict that is not terminal holds it meanwhile, a turn still open
 * is read as any open turn (running, then silent), and the end comes with the reason when kharos stops asking: a request still unanswered after NO_ANSWER_READS reads, a request
 * that could not be sent, a report of more than REPORT_MAX_PARTS parts, or requests used up with a part still
 * missing. The requests count from the last message from a person, so an answer that repeats the end mark
 * does not start the count again. Null when there is nothing to collect, so the end stands as it is.
 */
function reportCheck(input: ClassifyInput, last: LogEvent, end: Verdict): Verdict | null {
  if (!input.collect) return null;
  const turn = sinceLastUser(input.events);
  const asks = turn.flatMap((e, i) => (isReportAsk(e) ? [i] : []));
  const lastAsk = asks.at(-1);
  const answering = lastAsk !== undefined && !turn.slice(lastAsk + 1).some((e) => e.kind === 'result');
  const report = reportParts(turn);
  const next = report ? report.missing[0] : 1;
  if (next === undefined) return asks.length ? { ...end, reason: `${end.reason}; kharos collected its final report` } : null;
  const total = report?.total ?? null;
  const part = (n: number) => `part ${n}${total === null ? '' : ` of ${total}`}`;
  const incomplete = (why: string): Verdict => ({ ...end, reason: `${end.reason}; its final report is incomplete in the log: ${why}`, reportGap: why });

  // A turn still open: the one a request started, or the end mark's own before its result shows. The end waits for it.
  if (last.kind !== 'result') {
    const open = openTurn(input, last.t);
    if (open.notice !== null) return open;
    return { ...open, reason: answering ? `the session wrote its end mark; kharos asked it for ${part(next)} of its final report` : 'the session wrote its end mark; kharos asks for its final report once the turn closes' };
  }
  const sent = input.reportAsked?.for === last.key ? input.reportAsked : null;
  if (sent && !sent.failed) {
    if (readsOf(input, last.key) < NO_ANSWER_READS) return { state: 'turn_closed', notice: null, reason: `the session wrote its end mark; kharos asked it for ${part(sent.part)} of its final report`, slot: true };
    return incomplete(`kharos asked for ${part(sent.part)} at ${hhmm(sent.at)} UTC, and no turn answered it in ${NO_ANSWER_READS} reads`);
  }
  if (sent && sent.tries >= REPORT_SEND_TRIES) return incomplete(`kharos could not send its request for ${part(sent.part)}`);
  if (total !== null && total > REPORT_MAX_PARTS) return incomplete(`it has ${total} parts, and kharos asks for at most ${REPORT_MAX_PARTS}`);
  if (asks.length >= (total ?? 1) + REPORT_SPARE_ASKS) return incomplete(`kharos asked ${asks.length} times, and ${part(next)} did not come`);
  return { state: 'turn_closed', notice: null, reason: `the session wrote its end mark; kharos asks it for ${part(next)} of its final report`, askPart: { for: last.key, part: next, total }, slot: true };
}

/** An open turn: a warning for the same failure over and over, or for a long silence; working otherwise. */
function openTurn(input: ClassifyInput, since: number): Verdict {
  const { watch, now } = input;
  const run = sameErrorRun(sinceLastUser(input.events));
  if (run >= watch.loop_failures) return { state: 'looping', notice: 'looping', reason: `${run} calls in a row failed with the same tool and the same error`, slot: true };
  const quietMin = (now - since) / MIN;
  if (quietMin > watch.silence_severe_min) return { state: 'silent', notice: 'silent_severe', reason: `no new event for ${Math.round(quietMin)} min in an open turn`, slot: true };
  if (quietMin > watch.silence_min) return { state: 'silent', notice: 'silent', reason: `no new event for ${Math.round(quietMin)} min in an open turn`, slot: true };
  return { state: 'running', notice: null, reason: 'running', slot: true };
}

/**
 * A turn that stopped with nothing declared. Only the session knows whether it finished, so kharos asks it
 * once about this stop (`ask`), once two reads showed it: KHAROS-DONE ends the work, KHAROS-WAIT says it
 * waits, and work goes on. An answer with none of these, a question that could not be sent, or one no turn
 * answered leaves the session stopped, with a notice for the person; the state stays the same, and the
 * session holds no slot until a person acts. A turn that ended in an error is not asked about.
 */
function undeclaredStop(input: ClassifyInput, stop: NonNullable<WorkReading['lastStop']>): Verdict {
  const waits = { state: 'turn_closed', slot: false } as const;
  if (stop.error) return { ...waits, notice: 'turn_error', reason: 'turn ended with an error' };
  if (stop.openedBy === 'probe' && !stop.worked) return { ...waits, notice: 'quiet_unmarked', reason: 'turn closed without a declaration: kharos asked the session whether it finished, and it answered with no end mark, no wait mark and no work' };
  const sent = input.asked?.for === stop.key ? input.asked : null;
  if (sent?.failed) return { ...waits, notice: 'quiet_unmarked', reason: `turn closed without a declaration, and kharos could not ask the session whether it finished at ${hhmm(sent.at)} UTC` };
  if (sent) {
    if (readsOf(input, stop.key) >= NO_ANSWER_READS) return { ...waits, notice: 'quiet_unmarked', reason: `turn closed without a declaration: kharos asked the session whether it finished at ${hhmm(sent.at)} UTC, and no turn answered it in ${NO_ANSWER_READS} reads` };
    return { state: 'turn_closed', notice: null, reason: 'turn closed without a declaration; kharos asked the session whether it finished', slot: true };
  }
  if (readsOf(input, stop.key) >= STOP_CONFIRM_READS) return { state: 'turn_closed', notice: null, reason: 'turn closed without a declaration, on two reads; kharos asks the session whether it finished', ask: stop.key, slot: true };
  return { state: 'turn_closed', notice: null, reason: 'turn closed without a declaration', slot: true };
}

export function classify(input: ClassifyInput): Verdict {
  const { events, now, watch } = input;
  const last = lastActive(events);
  if (!last) {
    if (now - input.startedAt > watch.provision_min * MIN) return { state: 'provisioning', notice: 'provisioning_slow', reason: `no event in the log ${watch.provision_min} min after the launch`, slot: true };
    return { state: 'provisioning', notice: null, reason: 'waiting for the first events', slot: true };
  }
  const w = readWork(events);
  const sent = input.sent ?? null;
  const onItsWay = sent !== null && sent.after === w.lastPerson;

  // 1. The session's own word: its end mark at a turn end, held while kharos collects its final report.
  if (w.work === 'done' && w.done && !onItsWay) {
    const end: Verdict = w.done.status === 'ok' ? { state: 'finished', notice: 'finished', reason: 'the session wrote its end mark' } : { state: 'failed', notice: 'failed', reason: 'the session reported that it failed' };
    return reportCheck(input, last, end) ?? end;
  }

  // 2. The platform's word that the session never started: an environment error before its first init.
  const firstInit = events.findIndex((e) => e.kind === 'init');
  const turn = sinceLastUser(events);
  const turnStart = events.length - turn.length;
  if (turn.some((e, i) => /^env\[(?:error|fatal)\]$/.test(e.kind) && (firstInit < 0 || turnStart + i < firstInit))) {
    return { state: 'failed', notice: 'failed', reason: 'the environment reported an error (setup or clone)' };
  }

  // 3. A message from the person on its way: what the log shows is from before it.
  if (onItsWay) {
    const v = openTurn(input, Math.max(last.t, sent.at));
    return v.notice === null ? { ...v, reason: 'a message was sent to the session, and its log does not show it yet' } : v;
  }

  // 4. Nobody declared an end: the turn says what the session is doing.
  if (input.seenStart && firstInit < 0) {
    const since = (now - (events[0] as LogEvent).t) / MIN;
    if (since > watch.provision_min) return { state: 'provisioning', notice: 'provisioning_slow', reason: `still provisioning after ${Math.round(since)} min`, slot: true };
    return { state: 'provisioning', notice: null, reason: 'provisioning', slot: true };
  }

  const pending = openPermission(events);
  if (pending >= 0) {
    const prompt = events[pending] as LogEvent;
    const ago = Math.round((now - prompt.t) / MIN);
    const permission = describePermission(events, pending, input.rules?.() ?? NO_RULES);
    return { state: 'waiting_permission', notice: 'waiting_permission', reason: `permission request for ${permission.tool} (${categoryText(permission.category)}) with no answer for ${ago < 1 ? 'less than 1' : ago} min`, permission, slot: false };
  }
  if (last.kind === 'tool_use' && last.tool === 'AskUserQuestion') {
    return { state: 'waiting_answer', notice: 'waiting_answer', reason: 'the session asked a question and waits for the answer', slot: false };
  }

  const stopped = last.kind === 'result';
  // A usage limit: before the error rules, since a turn the limit stopped closes with an error result.
  // Only text the service writes counts, never the session's own prose.
  if (turn.slice(-5).some((e) => isServiceText(e) && USAGE_LIMIT_RE.test(e.text))) {
    return { state: 'usage_limit', notice: 'usage_limit', reason: 'the plan usage limit stopped the session', slot: !stopped };
  }
  if (!stopped) return openTurn(input, last.t);

  if (w.work === 'question') return { state: 'waiting_answer', notice: 'waiting_answer', reason: 'the session asked a question and closed its turn', slot: false };
  if (w.work === 'waiting') {
    const quietMin = (now - last.t) / MIN;
    // It holds its slot while it waits; a long wait is a warning, never an end.
    if (quietMin > watch.silence_severe_min) return { state: 'waiting_wake', notice: 'silent', reason: `the session stopped with KHAROS-WAIT, and nothing woke it for ${Math.round(quietMin)} min`, slot: true };
    return { state: 'waiting_wake', notice: null, reason: 'the session stopped with KHAROS-WAIT: something it started or follows will wake it', slot: true };
  }
  return undeclaredStop(input, w.lastStop as NonNullable<WorkReading['lastStop']>);
}
