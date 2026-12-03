// What one read changes in a session record: store the result marks, classify, and queue the events.

import { recordHookDecisions } from './approvals.ts';
import { END_PROBE_MARK, REPORT_ASK_MARK } from './body.ts';
import { classify, CONFIRM_TWICE, lastActive, readWork, type Verdict } from './classify.ts';
import { ConfigError, DEFAULT_WATCH, loadConfig, type WatchConfig } from './config.ts';
import { buildEvent, enqueue, transition, type KharosEvent } from './events.ts';
import type { LogEvent, LogPage, MergeResult } from './logparse.ts';
import type { Paths } from './paths.ts';
import type { LogHeader } from './remote.ts';
import { startedAt, type Session } from './registry.ts';
import { readAccountPolicy } from './org-confirmations.ts';
import type { AskRules } from './permission-request.ts';

export interface TrackCtx {
  paths: Paths;
  now: number;
  env: NodeJS.ProcessEnv;
}

/**
 * Text that Claude Code itself puts into the session as a `user` event: the feedback of a hook that held
 * the turn open (a repository's Stop hook asking to push, say), or a background task's notification.
 * Observed: `user: Stop hook feedback: [command hook]: ...`.
 */
const SYSTEM_USER_RE = /^\s*(?:[A-Z][A-Za-z]* hook feedback:|<task-notification>)/;

/** The message kharos sent to ask for one part of the final report, as the log shows it. */
export function isReportAsk(e: LogEvent): boolean {
  return e.kind === 'user' && e.text.trimStart().startsWith(REPORT_ASK_MARK);
}

/** The message kharos sent to ask whether the session finished, as the log shows it. */
export function isEndProbe(e: LogEvent): boolean {
  return e.kind === 'user' && e.text.trimStart().startsWith(END_PROBE_MARK);
}

/**
 * A `user` event that is no message from a person: Claude Code wrote it, or kharos did, to ask whether the
 * session finished or for a part of the final report. It reopens no work.
 */
export function isSystemUser(e: LogEvent): boolean {
  return e.kind === 'user' && (SYSTEM_USER_RE.test(e.text) || isReportAsk(e) || isEndProbe(e));
}

/** A message a person (or whoever acts for them, through /kharos:send) sent into the session. */
export function isPersonMessage(e: LogEvent): boolean {
  return e.kind === 'user' && !isSystemUser(e);
}

/**
 * Events after the last message from a person: marks in the prompt or in older turns do not count.
 * A hook's feedback, a task notification or a message from kharos is no such message, so a mark written
 * just before it stands.
 */
export function sinceLastUser(events: readonly LogEvent[]): LogEvent[] {
  let last = -1;
  events.forEach((e, i) => {
    if (e.kind === 'user' && !isSystemUser(e)) last = i;
  });
  return events.slice(last + 1);
}

/** The newest message from a person in these events: a message sent now comes after it. */
export function lastPersonMessage(events: readonly LogEvent[]): LogEvent | undefined {
  return events.findLast((e) => e.kind === 'user' && !isSystemUser(e));
}


export function watchConfig(paths: Paths): WatchConfig {
  try {
    return loadConfig(paths).config.watch;
  } catch (err) {
    if (err instanceof ConfigError || err instanceof SyntaxError) return { ...DEFAULT_WATCH };
    throw err;
  }
}

/**
 * A permission prompt not reported yet, in a session whose branch had the kharos permission hook at
 * launch. The hook answers right away, but a read can land between the prompt's line and the line that
 * shows the answer, so such a prompt counts only when the next read still finds it open.
 */
function hookMayAnswer(s: Session, verdict: Verdict, now: number): boolean {
  const expires = s.permission_hook?.expires;
  // Past the launch's expiry the hook says nothing, so a prompt is the person's at once.
  const acts = Boolean(s.permission_hook) && (expires === undefined || Date.parse(expires) > now);
  return acts && verdict.permission !== undefined && s.permission?.key !== verdict.permission.key;
}

/** Applies a verdict, queues its events for delivery, and returns them. */
export function settle(ctx: TrackCtx, s: Session, verdict: Verdict, watch: WatchConfig = watchConfig(ctx.paths)): KharosEvent[] {
  // A closed session ended on the person's word (or the forge's): a read of it, for /kharos:log say, changes nothing and alerts nobody.
  if (s.step === 'closed') return [];
  const confirm = CONFIRM_TWICE.has(verdict.state) || hookMayAnswer(s, verdict, ctx.now);
  const events = transition(s, verdict, ctx.now, watch.renotify_min, confirm, watch.remind_min);
  enqueue(ctx.paths, events);
  // A verdict a second read must confirm leaves the slot as the last one that counted.
  if (s.pending_state === null) s.holds_slot = verdict.slot !== false;
  // The follower that holds the lease asks the session, once per closed turn.
  s.end_probe_due = verdict.ask && s.step === 'open' && s.end_probe?.for !== verdict.ask ? verdict.ask : null;
  // So does it ask for a part of the final report: once per closed turn, again only when the send failed.
  const part = verdict.askPart;
  const sent = part && s.report_ask?.for === part.for && !s.report_ask.error;
  s.report_due = part && s.step === 'open' && !sent ? part : null;
  s.report_gap = verdict.reportGap ?? null;
  return events;
}

const PR_URL_RE = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/;

/**
 * The pull requests that new events show the session open: the line the platform writes when it publishes
 * one (`code change published: <URL>`), and the URL in the result of a call that creates one (`gh pr
 * create`, or a GitHub tool that creates a pull request), never a URL the session only quotes.
 */
export function openedPullRequests(added: readonly LogEvent[], all: readonly LogEvent[]): string[] {
  const out: string[] = [];
  for (const e of added) {
    if (e.kind === 'code change published') {
      const url = PR_URL_RE.exec(e.text)?.[0];
      if (url && !out.includes(url)) out.push(url);
      continue;
    }
    if (e.kind !== 'tool_result') continue;
    const at = all.findIndex((x) => x.key === e.key);
    const call = all.slice(0, at < 0 ? 0 : at).findLast((x) => x.kind === 'tool_use');
    if (!call) continue;
    const creates = (call.tool === 'Bash' && /\bgh pr create\b/.test(call.text)) || (call.tool !== null && /create_pull_request/i.test(call.tool));
    const url = creates ? PR_URL_RE.exec(e.text)?.[0] : undefined;
    if (url && !out.includes(url)) out.push(url);
  }
  return out;
}

/** A read that failed (HTTP error, tool failure, empty answer): two in a row make the session invisible. */
export function failedRead(ctx: TrackCtx, s: Session, why: string): KharosEvent[] {
  s.read_failures++;
  s.last_read_at = new Date(ctx.now).toISOString();
  if (s.read_failures < 2 || s.step !== 'open') return [];
  return settle(ctx, s, { state: 'invisible', notice: 'invisible', reason: `${s.read_failures} reads in a row failed (${why})` });
}

/** The ask rules a prompt of this session is compared with: the organization's on this machine, the repository's from the launch. */
export function askRulesOf(ctx: TrackCtx, s: Session): AskRules {
  const policy = readAccountPolicy(ctx.paths, ctx.env);
  return { org: policy.status === 'found' ? policy.ask : null, repo: s.repo_ask ?? null };
}

export function applyRead(ctx: TrackCtx, s: Session, merged: MergeResult, header: LogHeader | null, fromCursor: boolean, page: LogPage): string {
  const events = merged.all;
  if (page.events.length === 0 && s.last_event_at) {
    failedRead(ctx, s, 'the log came back empty');
    return `kharos: ${s.id} log came back empty (${s.read_failures} failed read(s) in a row).`;
  }
  s.read_failures = 0;
  if (!page.partial) s.seen_start = true;
  const last = events[events.length - 1];
  if (last) s.last_event_at = last.ts;
  if (fromCursor) s.cursor_reads++;
  else s.cursor_reads = 0;
  s.pending_cursor = merged.gap && header?.next_cursor && s.cursor_reads < 2 ? header.next_cursor : null;
  // The older page the cursor gives goes right before this page's oldest event.
  s.gap_before = s.pending_cursor ? merged.oldest : null;
  s.closed_turns = events.filter((e) => e.kind === 'result').length;
  // The turn end the newest page shows, and on how many of those reads in a row: an older page says nothing about it.
  if (!fromCursor) {
    const last = lastActive(events);
    s.stop_reads = last?.kind === 'result' ? { key: last.key, reads: s.stop_reads?.key === last.key ? s.stop_reads.reads + 1 : 1 } : null;
  }
  const work = readWork(events);
  const done = work.work === 'done' ? work.done : null;
  if (done) {
    s.result = { ...s.result, status: done.status, pr: done.pr, branch: done.branch, summary: done.summary, sheet: done.sheet };
  } else {
    s.result = { ...s.result, status: null, pr: null, branch: null, summary: null, sheet: null };
  }
  s.result.question = work.work === 'question' ? work.question : null;
  // A message the person sent is no longer on its way once the log shows a message from a person newer than the ones it had then.
  if (s.sent && s.sent.after !== work.lastPerson) s.sent = null;
  // The pull requests it published, and the one its end mark names: their end is the forge's word on the work.
  const published = openedPullRequests(merged.added, events);
  if (done?.pr && !published.includes(done.pr)) published.push(done.pr);
  for (const pr of published) {
    if (s.prs_opened?.includes(pr)) continue;
    s.prs_opened = [...(s.prs_opened ?? []), pr];
    if (s.step !== 'closed') enqueue(ctx.paths, [{ ...buildEvent(s, 'session.pr_opened', s.state, 'the session opened a pull request', ctx.now), pr }]);
  }
  const decided = recordHookDecisions(ctx.paths, s, merged.added, events);

  const watch = watchConfig(ctx.paths);
  const asked = s.end_probe ? { for: s.end_probe.for, at: Date.parse(s.end_probe.at), failed: Boolean(s.end_probe.error) } : null;
  const reportAsked = s.report_ask ? { for: s.report_ask.for, at: Date.parse(s.report_ask.at), part: s.report_ask.part, tries: s.report_ask.tries, failed: Boolean(s.report_ask.error) } : null;
  const sent = s.sent ? { at: Date.parse(s.sent.at), after: s.sent.after } : null;
  // An archived session takes no message.
  const collect = s.step === 'open' && !s.archived_at;
  const verdict = classify({ events, seenStart: s.seen_start === true, startedAt: startedAt(s), now: ctx.now, watch, rules: () => askRulesOf(ctx, s), asked, stopReads: s.stop_reads ?? null, sent, collect, reportAsked });
  // An older page says nothing new about an open prompt, so it is not the next read that confirms one.
  const emitted = fromCursor && hookMayAnswer(s, verdict, ctx.now) ? [] : settle(ctx, s, verdict, watch);
  const change = emitted.length ? ` Event: ${emitted.map((e) => e.event).join(', ')}.` : '';
  const more = s.pending_cursor ? ` Older events are missing: call RemoteTrigger get_run_log with session_id "${s.session_id}" and cursor "${s.pending_cursor}".` : '';
  const hook = decided.length ? ` The kharos permission hook answered ${decided.length} prompt(s) (kharos permissions approvals --all).` : '';
  return `kharos: ${s.id} ${s.state.replace(/_/g, ' ')}; ${merged.added.length} new event(s); last event ${s.last_event_at?.slice(11, 19) ?? 'none'} UTC.${change}${hook}${more}`;
}
