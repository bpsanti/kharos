// Closing a session whose pull requests ended: the forge's word on the work. A session that opened a pull
// request and stopped with nothing declared, once every pull request it opened is merged or closed, may never
// write the end mark, and nobody may run /kharos:close on it. The follower that holds its lease closes it
// then, with a terminal event that names the pull request. Only a session that stopped with no declaration,
// on two reads, so a turn that a pull request's merge woke shows first, and not while a question kharos sent
// it may still bring its answer. A session that works, waits or asks is never closed this way, and neither is
// one that opened no pull request.

import { lastActive, STOP_CONFIRM_READS } from './classify.ts';
import type { WatchConfig } from './config.ts';
import { enqueue, transition } from './events.ts';
import type { PullRequestReader, PullRequestState } from './forge.ts';
import { hookFilesLine, type PullRequestFiles } from './pr-files.ts';
import { readStoredEvents, type LogEvent } from './logparse.ts';
import type { Paths } from './paths.ts';
import { loadRegistry, logPath, TERMINAL_STATES, updateRegistry, type Session } from './registry.ts';

const MIN = 60_000;

/**
 * How long kharos keeps a pull request's state before it asks GitHub again. Reads of an idle session come
 * every minute at most, so this keeps one gh call per pull request every few reads; a merge is final and
 * is never asked again.
 */
export const PR_STATE_TTL_MS = 5 * MIN;

/**
 * The session stopped with nothing declared: its last read shows a closed turn with no mark, seen on two
 * reads in a row, no question kharos sent about it that it may still answer, and no part of its final
 * report kharos asks it for.
 */
export function idleForPrClose(s: Session, events: readonly LogEvent[]): boolean {
  if (s.step !== 'open' || TERMINAL_STATES.has(s.state) || s.state !== 'turn_closed' || s.result.status) return false;
  const last = lastActive(events);
  if (!last || last.kind !== 'result') return false;
  if (s.stop_reads?.key !== last.key || s.stop_reads.reads < STOP_CONFIRM_READS) return false;
  // Its end mark stands and kharos collects its final report: that end is its own.
  if (s.report_due || s.report_ask?.for === last.key) return false;
  // A question about this stop whose answer may still come: the session holds its slot while it may.
  return !(s.end_probe?.for === last.key && !s.end_probe.error && s.holds_slot !== false);
}

interface Asked {
  fresh: Record<string, { state: PullRequestState; at: string }>;
  /** Why gh could not tell, when it could not. */
  failed: string | null;
}

/** Where the pull request stands, from the cache while it is fresh, else from GitHub; null when gh cannot tell. */
function stateOf(s: Session, pr: string, now: number, read: PullRequestReader, asked: Asked): PullRequestState | null {
  const cached = s.pr_states?.[pr];
  if (cached && (cached.state === 'merged' || now - Date.parse(cached.at) < PR_STATE_TTL_MS)) return cached.state;
  const r = read(pr);
  if (!r.ok) {
    asked.failed = r.error;
    return null;
  }
  asked.fresh[pr] = { state: r.state, at: new Date(now).toISOString() };
  return r.state;
}

/** gh failed lately: it is asked again only after PR_STATE_TTL_MS, so a gh that keeps failing does not hold up every read. */
function backingOff(s: Session, now: number): boolean {
  return Boolean(s.pr_check_failed && now - Date.parse(s.pr_check_failed.at) < PR_STATE_TTL_MS);
}

function closeReason(prs: readonly string[], states: Record<string, PullRequestState>): string {
  const idle = 'and it sits idle: its turn closed with nothing declared';
  if (prs.length === 1) return `closed because the pull request it opened, ${prs[0]}, was ${states[prs[0] as string]}, ${idle}`;
  return `closed because every pull request it opened ended (${prs.map((pr) => `${pr} ${states[pr]}`).join(', ')}), ${idle}`;
}

/**
 * Closes the session when it is idle and every pull request it opened is merged or closed; true when it
 * did. GitHub is asked outside the registry lock, and the session is closed only if no read changed it
 * meanwhile. A session the person closed already is closed quietly, as its other ends are.
 */
export function closeIfPrEnded(paths: Paths, id: string, now: number, watch: WatchConfig, read: PullRequestReader, files?: PullRequestFiles): boolean {
  const s = loadRegistry(paths).sessions[id];
  const prs = s?.prs_opened ?? [];
  if (!s || prs.length === 0) return false;
  const events = readStoredEvents(logPath(paths, id));
  if (!idleForPrClose(s, events) || backingOff(s, now)) return false;
  const asked: Asked = { fresh: {}, failed: null };
  const { fresh } = asked;
  const states: Record<string, PullRequestState> = {};
  let ended = true;
  for (const pr of prs) {
    const state = stateOf(s, pr, now, read, asked);
    if (state === null || state === 'open') {
      ended = false;
      break;
    }
    states[pr] = state;
  }
  // A pull request that ended may still have carried kharos's hook files, merged or not: the close says so.
  const warnings = ended && files ? prs.flatMap((pr) => hookFilesLine(files, pr, states[pr]) ?? []) : [];
  return updateRegistry(paths, (reg) => {
    const cur = reg.sessions[id];
    if (!cur) return false;
    if (Object.keys(fresh).length) cur.pr_states = { ...cur.pr_states, ...fresh };
    cur.pr_check_failed = asked.failed === null ? null : { at: new Date(now).toISOString(), error: asked.failed };
    // A read that landed meanwhile may show the session at work again.
    if (!ended || cur.last_event_at !== s.last_event_at || cur.state !== s.state || cur.step !== 'open' || (cur.prs_opened?.length ?? 0) !== prs.length) return false;
    enqueue(paths, transition(cur, { state: cur.state, notice: 'auto_closed', reason: warnings.length ? `closed; ${[...warnings.map((w) => `warning: ${w}`), closeReason(prs, states).replace(/^closed /, '')].join('; ')}` : closeReason(prs, states) }, now, watch.renotify_min, false, watch.remind_min));
    cur.step = 'closed';
    cur.closed_at = new Date(now).toISOString();
    cur.notice = null;
    cur.end_probe_due = null;
    return true;
  });
}
