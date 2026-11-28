// The classifier: code, not the model, decides what state a session is in, from the events of its log.
// Rules are evaluated in order and the first match wins. Times come from the log events; `now` is the
// clock of the machine that reads. Reasons are fixed texts: no part of the log is ever copied into them,
// except the name of the tool a permission prompt is for, which the log format limits to a tool name,
// with the fixed category of why it asks.

import type { WatchConfig } from './config.ts';
import { lastMessage, lastMessageText, reportParts, type LogEvent } from './logparse.ts';
import { categoryText, describePermission, NO_RULES, type AskRules, type PermissionRequest } from './permission-request.ts';
import type { State } from './registry.ts';
import { END_PROBE_MARK } from './body.ts';
import { isReportAsk, isSystemUser, latestMarks, sinceLastUser } from './track.ts';

/** A condition someone should hear about. `null` means nothing to report. */
export type NoticeKind =
  | 'invisible'
  | 'failed'
  | 'finished'
  | 'ended_unmarked'
  | 'waiting_permission'
  | 'waiting_answer'
  | 'usage_limit'
  | 'overdue'
  | 'looping'
  | 'provisioning_slow'
  | 'silent'
  | 'silent_severe'
  | 'quiet_unmarked'
  | 'deadline_closed'
  | 'auto_closed'
  | 'turn_error';

export interface Verdict {
  state: State;
  notice: NoticeKind | null;
  reason: string;
  /** Only with waiting_permission: what the open prompt asks for. */
  permission?: PermissionRequest;
  /**
   * A turn that closed without the end mark, quiet, with nothing left to wake it, and not asked about yet:
   * the key of its result, so kharos asks the session once whether it finished.
   */
  ask?: string;
  /**
   * kharos asked about the closed turn (or may not, past the deadline) and no end mark came: closed at
   * the deadline, with the last message the session wrote.
   */
  unanswered?: { said: string | null };
  /**
   * The end mark stands and the log lacks a part of the final report: kharos asks the session for it,
   * after the closed turn whose result has this key. `total` is null while no part reached the log.
   */
  askPart?: { for: string; part: number; total: number | null };
  /** The end comes with a part of the final report still missing: why kharos stopped asking for it. */
  reportGap?: string;
}

export interface ClassifyInput {
  events: readonly LogEvent[];
  /** The stored events reach the start of the session (some page had no older events). */
  seenStart: boolean;
  /** When the session started: the deadline and the slow-provisioning notice count from it. */
  startedAt: number;
  deadlineMin: number;
  /** The deadline notice was raised already: the deadline passes once, so later checks apply. */
  overdueRaised?: boolean;
  /** That notice is still open: it stays (and is repeated) while no later check has a notice to raise. */
  overdueOpen?: boolean;
  now: number;
  watch: WatchConfig;
  /** The ask rules an open permission prompt is compared with, to tell why it asks; read only when one is open. */
  rules?: () => AskRules;
  /** The question kharos last sent about a closed turn: the key of that turn's result, when, and whether it failed. */
  asked?: { for: string; at: number; failed: boolean } | null;
  /**
   * kharos may ask the session for its final report once the end mark stands. Not for a session the
   * person closed, which is read only to free its slot, nor for one the service archived.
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

/** States that need to be seen on two reads in a row before they count. */
export const CONFIRM_TWICE: ReadonlySet<State> = new Set(['usage_limit', 'looping']);

const MIN = 60_000;
const WORK = new Set(['tool_use', 'tool_result', 'init', 'user']);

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

// A task that goes on after the turn closes and can wake the session: a command run or moved to the
// background, a Monitor, or an agent launched in the background. A foreground agent returns its report
// inside the turn, so it wakes nothing. Observed: the call's result names the task, and the task's end
// comes back as a `user` event `<task-notification> <task-id>ID</task-id> ... <status>completed</status>`
// (or failed, or killed); a Monitor's last notice says it expired, and its start says when it would.
// A session can also learn the end itself: a wait on the task's output returns
// `<task_id>ID</task_id> ... <status>completed</status>` (or failed, or killed), and a stop that worked says
// `Successfully stopped task: ID` (or `Successfully killed shell: ID`).
const TASK_START_RE = /^(?:Command (?:is )?running in (?:the )?background|Command (?:was )?moved to (?:the )?background|Async agent launched)/i;
const TASK_ID_RE = /^Command (?:is )?running in (?:the )?background with ID: ([\w-]+)|^Command (?:was )?moved to (?:the )?background with ID: ([\w-]+)|^Async agent launched[^]*?agentId: ([\w-]+)/i;
const MONITOR_RE = /^Monitor started \(task ([\w-]+)(?:, expires in (\d+) ?m)?/i;
const TASK_END_RE = /<task-id>([\w-]+)<\/task-id>[^]*?(?:<status>\w+<\/status>|Monitor expired)/;
const TASK_OUTPUT_END_RE = /<task_id>([\w-]+)<\/task_id>[^]*?<status>(?:completed|failed|killed)<\/status>/;
const TASK_STOPPED_RE = /Successfully (?:stopped task|killed shell): ([\w-]+)/;

/**
 * How many background tasks may still wake the session: started, by the results the log shows, with no
 * notice of their end yet (a notification, a wait that saw it end, or a stop that worked), and for a
 * Monitor not past the time it expires. A start whose result names no task cannot be matched with its
 * end, so one in the current turn counts while that turn lasts.
 */
export function openBackgroundTasks(events: readonly LogEvent[], now: number): number {
  const open = new Map<string, number>();
  for (const e of events) {
    if (e.kind === 'tool_result') {
      const monitor = MONITOR_RE.exec(e.text);
      if (monitor) {
        open.set(monitor[1] as string, monitor[2] ? e.t + Number(monitor[2]) * MIN : Infinity);
        continue;
      }
      const id = TASK_ID_RE.exec(e.text);
      const task = id?.[1] ?? id?.[2] ?? id?.[3];
      if (task) {
        open.set(task, Infinity);
        continue;
      }
      const end = TASK_OUTPUT_END_RE.exec(e.text) ?? TASK_STOPPED_RE.exec(e.text);
      if (end) open.delete(end[1] as string);
    } else if (e.kind === 'user') {
      const end = TASK_END_RE.exec(e.text);
      if (end) open.delete(end[1] as string);
    }
  }
  const unnamed = sinceLastUser(events).filter((e) => e.kind === 'tool_result' && TASK_START_RE.test(e.text) && !MONITOR_RE.test(e.text) && !TASK_ID_RE.test(e.text)).length;
  return [...open.values()].filter((expires) => expires > now).length + unnamed;
}

/** The message kharos sent to ask whether the session finished, as the log shows it. */
export function isEndProbe(e: LogEvent): boolean {
  return e.kind === 'user' && e.text.trimStart().startsWith(END_PROBE_MARK);
}

const hhmm = (t: number) => new Date(t).toISOString().slice(11, 16);

/**
 * A turn that closed with no end mark, no question and no error, and stayed quiet with nothing left that
 * could wake it. Only the session can say whether it finished, so kharos asks it once (`ask`): it ends
 * only with KHAROS-DONE, works on, or gives no end mark, which leaves the turn closed with a warning.
 * One question per quiet period: a turn the question started is asked about again only when the session
 * worked in it. Past the deadline nothing is sent, since that would wake a session whose time is up.
 */
function endCheck(input: ClassifyInput, last: LogEvent, idleMin: number): Verdict | null {
  const { events, now, watch } = input;
  if (last.kind !== 'result' || idleMin <= watch.unmarked_end_min) return null;
  if (openBackgroundTasks(events, now) > 0) return null;
  const said = lastMessage(events);
  const closed = { state: 'turn_closed', notice: 'quiet_unmarked', unanswered: { said: said ? lastMessageText(said) : null } } as const;
  const person = events.findLastIndex((e) => e.kind === 'user' && !isSystemUser(e));
  if (person >= 0 && isEndProbe(events[person] as LogEvent) && !events.slice(person + 1).some((e) => e.kind === 'tool_use')) {
    return { ...closed, reason: 'turn closed without the end mark: kharos asked the session whether it finished, and it answered with no end mark and no work' };
  }
  const sent = input.asked?.for === last.key ? input.asked : null;
  if (sent) {
    if ((now - sent.at) / MIN <= watch.unmarked_end_min) return { state: 'turn_closed', notice: null, reason: 'turn closed without the end mark; kharos asked the session whether it finished' };
    const why = sent.failed ? `kharos could not send it the question whether it finished at ${hhmm(sent.at)} UTC` : `kharos asked the session whether it finished at ${hhmm(sent.at)} UTC, and no answer came`;
    return { ...closed, reason: `turn closed without the end mark: ${why}` };
  }
  if (now >= input.startedAt + input.deadlineMin * MIN) return { ...closed, reason: `turn closed without the end mark, quiet for ${Math.round(idleMin)} min, past the deadline: kharos does not ask a session whose time is up` };
  return { state: 'turn_closed', notice: null, reason: `turn closed without the end mark, quiet for ${Math.round(idleMin)} min, with no background task left that could wake it; kharos asks the session whether it finished`, ask: last.key };
}

type Marks = ReturnType<typeof latestMarks>;

/** The end the session's own mark gives, or null while the mark does not stand. */
function markedEnd(marks: Marks, turn: readonly LogEvent[], last: LogEvent): Verdict | null {
  // failed: the session said so
  if (marks.done?.status === 'failed') return { state: 'failed', notice: 'failed', reason: 'the session reported that it failed' };

  // finished: the end mark after the last message from a person, no work in its own turn after it,
  // and no question after it. Events (pull request activity, CI) can wake a finished session with no
  // message from a person (an `init` with no `user`), and so can a hook that holds the turn open (a
  // repository's Stop hook asking to push) or kharos asking for a part of the final report; once those
  // turns close again, the end mark stands.
  if (marks.done?.status === 'ok' && marks.questionAt < marks.doneAt) {
    const after = turn.slice(marks.doneAt + 1);
    const woke = after.findIndex((e) => e.kind === 'init' || isSystemUser(e));
    const sameTurn = woke < 0 ? after : after.slice(0, woke);
    if (!sameTurn.some((e) => WORK.has(e.kind))) {
      if (woke < 0) return { state: 'finished', notice: 'finished', reason: 'the session wrote its end mark' };
      if (last.kind === 'result') return { state: 'finished', notice: 'finished', reason: 'the session wrote its end mark; the turns events woke later closed again' };
    }
  }
  return null;
}

/**
 * The final report, once the end mark stands. The log never shows what a session thought, and a session
 * can write a part of its report while it thinks, between two calls; the last message of a turn is visible
 * text. So kharos asks for each part the log does not have in a turn of its own (`askPart`), and the end
 * waits until the report is in. A verdict that is not terminal holds the end
 * meanwhile; the end comes with the reason when kharos stops asking: a request that no turn answered within
 * unmarked_end_min, a turn of the end mark that did not close for unmarked_end_min, a request that could not
 * be sent, a report of more than REPORT_MAX_PARTS parts, or requests used up with a part still missing.
 * The requests count from the last message from a person, so an answer that repeats the end mark does not
 * start the count again. A turn a request opened that stays open is read by the rules below, and the end
 * waits for it to close. Null when there is nothing to collect, so the end stands as it is. The deadline
 * does not stop it: the work is over, and the report is what it was for.
 */
function reportCheck(input: ClassifyInput, turn: readonly LogEvent[], last: LogEvent, end: Verdict | null): Verdict | null {
  if (!input.collect) return null;
  const { now, watch } = input;
  const asks = turn.flatMap((e, i) => (isReportAsk(e) ? [i] : []));
  const lastAsk = asks.at(-1);
  const answering = lastAsk !== undefined && !turn.slice(lastAsk + 1).some((e) => e.kind === 'result');
  // The session went on by itself after its mark: the rules below read it.
  if (!end && !answering) return null;
  const report = reportParts(turn);
  const next = report ? report.missing[0] : 1;
  // The end as kharos's requests leave it: they woke the session, which says nothing about its end.
  const own = end && asks.length ? { ...end, reason: end.state === 'failed' ? end.reason : 'the session wrote its end mark' } : end;
  if (next === undefined) return own && asks.length ? { ...own, reason: `${own.reason}; kharos collected its final report` } : null;
  const total = report?.total ?? null;
  const part = (n: number) => `part ${n}${total === null ? '' : ` of ${total}`}`;
  const incomplete = (why: string): Verdict | null => (own ? { ...own, reason: `${own.reason}; its final report is incomplete in the log: ${why}`, reportGap: why } : null);

  // A turn still open: the one a request started (once quiet, the rules below read it), or the end mark's own before its result shows.
  if (last.kind !== 'result') {
    if ((now - last.t) / MIN > watch.unmarked_end_min) return incomplete(`the turn that would bring ${part(next)} did not close for ${watch.unmarked_end_min} min`);
    return { state: 'running', notice: null, reason: answering ? `the session wrote its end mark; kharos asked it for ${part(next)} of its final report` : 'the session wrote its end mark; kharos asks for its final report once the turn closes' };
  }
  const sent = input.reportAsked?.for === last.key ? input.reportAsked : null;
  if (sent && !sent.failed) {
    if ((now - sent.at) / MIN <= watch.unmarked_end_min) return { state: 'turn_closed', notice: null, reason: `the session wrote its end mark; kharos asked it for ${part(sent.part)} of its final report` };
    return incomplete(`kharos asked for ${part(sent.part)} at ${hhmm(sent.at)} UTC, and no answer came`);
  }
  if (sent && sent.tries >= REPORT_SEND_TRIES) return incomplete(`kharos could not send its request for ${part(sent.part)}`);
  if (total !== null && total > REPORT_MAX_PARTS) return incomplete(`it has ${total} parts, and kharos asks for at most ${REPORT_MAX_PARTS}`);
  if (asks.length >= (total ?? 1) + REPORT_SPARE_ASKS) return incomplete(`kharos asked ${asks.length} times, and ${part(next)} did not come`);
  return { state: 'turn_closed', notice: null, reason: `the session wrote its end mark; kharos asks it for ${part(next)} of its final report`, askPart: { for: last.key, part: next, total } };
}

export function classify(input: ClassifyInput): Verdict {
  const { events, now, watch } = input;
  const last = events[events.length - 1];
  if (!last) {
    if (now - input.startedAt > watch.provision_min * MIN) return { state: 'provisioning', notice: 'provisioning_slow', reason: `no event in the log ${watch.provision_min} min after the launch` };
    return { state: 'provisioning', notice: null, reason: 'waiting for the first events' };
  }
  const idleMin = (now - last.t) / MIN;
  const turn = sinceLastUser(events);
  const marks = latestMarks(events);

  // the end the session marked, held while kharos collects its final report
  const end = markedEnd(marks, turn, last);
  if (marks.done) {
    const collecting = reportCheck(input, turn, last, end);
    if (collecting) return collecting;
  }
  if (end) return end;

  // waiting for a permission answer
  const pending = openPermission(events);
  if (pending >= 0) {
    const prompt = events[pending] as LogEvent;
    const ago = Math.round((now - prompt.t) / MIN);
    const permission = describePermission(events, pending, input.rules?.() ?? NO_RULES);
    return { state: 'waiting_permission', notice: 'waiting_permission', reason: `permission request for ${permission.tool} (${categoryText(permission.category)}) with no answer for ${ago} min`, permission };
  }

  // waiting for an answer
  if (marks.question !== null && last.kind === 'result' && marks.questionAt >= 0) {
    return { state: 'waiting_answer', notice: 'waiting_answer', reason: 'the session asked a question and closed its turn' };
  }
  if (last.kind === 'tool_use' && last.tool === 'AskUserQuestion') {
    return { state: 'waiting_answer', notice: 'waiting_answer', reason: 'the session asked a question and waits for the answer' };
  }

  // usage limit: before the error rules, since a turn the limit stopped closes with an error result.
  // Only text the service writes counts, never the session's own prose.
  if (turn.slice(-5).some((e) => isServiceText(e) && USAGE_LIMIT_RE.test(e.text))) {
    return { state: 'usage_limit', notice: 'usage_limit', reason: 'the plan usage limit stopped the session' };
  }

  // failed: the environment could not start this turn
  const firstInit = events.findIndex((e) => e.kind === 'init');
  const turnStart = events.length - turn.length;
  const envFailed = turn.some((e, i) => /^env\[(?:error|fatal)\]$/.test(e.kind) && (firstInit < 0 || turnStart + i < firstInit));
  if (envFailed) return { state: 'failed', notice: 'failed', reason: 'the environment reported an error (setup or clone)' };

  // a turn that ended with an error: a warning, since a message can wake the session again
  if (last.kind === 'result' && /is_error=true/.test(last.text)) return { state: 'turn_closed', notice: 'turn_error', reason: 'turn ended with an error' };

  // a closed turn, quiet, with nothing left to wake it: kharos asks the session whether it finished
  const quiet = endCheck(input, last, idleMin);
  if (quiet) return quiet;

  // past the deadline: raised once; while that notice is open, a later notice replaces it
  const ageMin = (now - input.startedAt) / MIN;
  const overdue: Verdict = { state: 'overdue', notice: 'overdue', reason: `running for ${Math.round(ageMin)} min, past the deadline of ${input.deadlineMin} min` };
  if (!input.overdueRaised && ageMin > input.deadlineMin) return overdue;
  const later = afterDeadline(input, turn, last, idleMin);
  return input.overdueOpen && later.notice === null ? overdue : later;
}

/** The checks below the deadline. */
function afterDeadline(input: ClassifyInput, turn: readonly LogEvent[], last: LogEvent, idleMin: number): Verdict {
  const { events, now, watch } = input;
  // the same failure over and over
  const run = sameErrorRun(turn);
  if (run >= watch.loop_failures) return { state: 'looping', notice: 'looping', reason: `${run} calls in a row failed with the same tool and the same error` };

  // still provisioning: only when the stored events reach the start of the session
  if (input.seenStart && !events.some((e) => e.kind === 'init')) {
    const since = (now - (events[0] as LogEvent).t) / MIN;
    if (since > watch.provision_min) return { state: 'provisioning', notice: 'provisioning_slow', reason: `still provisioning after ${Math.round(since)} min` };
    return { state: 'provisioning', notice: null, reason: 'provisioning' };
  }

  // a turn that closed without an end mark, while a background task it started may still wake it: not
  // an end; a long quiet is a warning. With no such task, endCheck asked the session whether it finished.
  if (last.kind === 'result') {
    if (openBackgroundTasks(events, now) === 0) return { state: 'turn_closed', notice: null, reason: 'turn closed' };
    if (idleMin > watch.quiet_end_min) return { state: 'turn_closed', notice: 'quiet_unmarked', reason: `turn closed without an end mark, quiet for ${Math.round(idleMin)} min; a background task it started may still wake it` };
    return { state: 'turn_closed', notice: null, reason: 'turn closed; a background task it started may wake it' };
  }

  // an open turn with no new event
  if (idleMin > watch.silence_severe_min) return { state: 'silent', notice: 'silent_severe', reason: `no new event for ${Math.round(idleMin)} min in an open turn` };
  if (idleMin > watch.silence_min) return { state: 'silent', notice: 'silent', reason: `no new event for ${Math.round(idleMin)} min in an open turn` };
  return { state: 'running', notice: null, reason: 'running' };
}
