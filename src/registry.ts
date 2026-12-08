// The registry of launched sessions: one JSON file, private, written atomically under a lock.
// Every launch step is recorded before the call that depends on it, so a session that dies in the
// middle can be resumed without firing twice (a repeated `run` creates another paid session).

import fs from 'node:fs';
import path from 'node:path';
import { isObject, lockDir, readState, withLock, writeJsonAtomic } from './fsutil.ts';
import { leasePath } from './lease.ts';
import type { HookRules } from '../cloud/kharos-permission.mjs';
import type { OutputConfig } from './config.ts';
import type { AlertRef } from './events.ts';
import type { PullRequestState } from './forge.ts';
import type { QueueRecord } from './queue.ts';
import type { Paths } from './paths.ts';
import type { PermissionRequest } from './permission-request.ts';

/** Where the launch is. Each step is written before the call that depends on it. */
export type Step =
  | 'queued' // body written to disk, waiting for a free watch.max_open slot; kharos fires it by itself then
  | 'prepared' // body written to disk, routine not created yet
  | 'routine_created' // disabled routine exists, not fired
  | 'firing' // `run` allowed; the session id is not known yet
  | 'open' // a session exists and is followed
  | 'refused' // the service refused the create or the fire; nothing runs
  | 'closed'; // taken out of follow-up: by the person (/kharos:close), or once the pull requests it opened ended while it sat idle

export type State =
  | 'launching'
  | 'invisible'
  | 'failed'
  | 'finished'
  | 'waiting_permission'
  | 'waiting_answer'
  | 'usage_limit'
  | 'looping'
  | 'provisioning'
  | 'silent'
  | 'turn_closed'
  /** The turn stopped with KHAROS-WAIT: the session said something it started or follows will wake it. */
  | 'waiting_wake'
  | 'running'
  | 'ended_unmarked';

export const TERMINAL_STATES: ReadonlySet<State> = new Set(['finished', 'failed', 'ended_unmarked']);

export interface Notice {
  event: string;
  at: string;
}

export interface Result {
  status: 'ok' | 'failed' | null;
  pr: string | null;
  branch: string | null;
  summary: string | null;
  question: string | null;
  sheet?: string | null;
}

export interface Session {
  id: string;
  title: string;
  profile: string;
  account: string;
  /** The declared name of that account when it was launched, if it had one; its id then carries it. */
  account_name?: string;
  /**
   * The CLAUDE_CONFIG_DIR it was launched with, null for none: every later command on it uses that one.
   * Absent on a launch made while no account was declared, which belongs to the account whose files it is in.
   */
  config_dir?: string | null;
  repo: string;
  revision: string;
  model: string;
  environment: string;
  instruction_sha256: string;
  launched_by: string | null;
  trigger_id: string | null;
  session_id: string | null;
  url: string | null;
  created_at: string;
  fired_at: string | null;
  /** When the run that started the cloud session answered (or list_runs first showed it); absent in records written before it existed. */
  opened_at?: string | null;
  /** The pull requests the log showed the session open, oldest first; each raised session.pr_opened once. */
  prs_opened?: string[];
  /** Where each of those pull requests stood when kharos last asked GitHub, while the session sat idle. */
  pr_states?: Record<string, { state: PullRequestState; at: string }>;
  /** The pull requests whose files kharos read, with the kharos hook files each carries (none: an empty list). */
  pr_files_checked?: Record<string, string[]>;
  /** Those of them whose .claude/settings.json diff gh could not read; they are read again after PR_STATE_TTL_MS. */
  pr_files_partial?: string[];
  /** When gh last failed to read the files of one of those pull requests, and why; gh is not asked again before PR_STATE_TTL_MS. */
  pr_files_failed?: { at: string; error: string } | null;
  /** When gh last failed to tell where one of those pull requests stands, and why; gh is not asked again before PR_STATE_TTL_MS. */
  pr_check_failed?: { at: string; error: string } | null;
  /** When list_runs last came back empty while the launch was firing; a person may re-arm it after that. */
  runs_seen_empty_at: string | null;
  step: Step;
  state: State;
  state_since: string;
  /**
   * A state seen once that needs a second read to count (looping, usage limit, and a permission prompt
   * where the permission hook runs, told apart by the prompt's key).
   */
  pending_state: { state: State; reads: number; key?: string } | null;
  last_event_at: string | null;
  last_read_at: string | null;
  reads: number;
  read_failures: number;
  closed_turns: number;
  /** The notice that is currently open, if any; cleared when the session goes back to normal. */
  notice: Notice | null;
  last_notice: Notice | null;
  /** The permission prompt the session waits on, while it is open; absent in records written before it existed. */
  permission?: PermissionRequest | null;
  result: Result;
  /** A next older page a reader must read because the newest page did not reach the events it had. */
  pending_cursor: string | null;
  /** The key of the oldest event of the page that left that gap: the older page goes right before it. */
  gap_before?: string | null;
  /** Some read reached the start of the session, so a missing init line means it is still provisioning. */
  seen_start: boolean;
  /** Outputs given to this launch only, such as the firstmate adapter. */
  extra_outputs: OutputConfig[];
  cursor_reads: number;
  closed_at: string | null;
  error: string | null;
  /**
   * The rules of the kharos permission hook on the branch at launch, read only when permission_hook is
   * on; null when the hook would not answer there. kharos attributes the hook's decisions with them.
   */
  permission_hook?: HookRules | null;
  /**
   * The ask rules of the repository's .claude/settings.json on the launch branch, as the launch preflight
   * read them; null or absent when unknown. They tell a prompt of the repository's rules from the rest.
   */
  repo_ask?: string[] | null;
  /** The launch left out the footer line that asks the session to push work in progress (`--no-push`). */
  no_push?: boolean;
  /** Present on a launch made with --queue that found every slot taken: its place in the queue and its fires. */
  queue?: QueueRecord;
  /**
   * The question kharos sent after a turn closed without a declaration: the key of that turn's result, when it
   * was sent (written before the send, so it goes once), and why the send failed when it did.
   */
  end_probe?: { for: string; at: string; error?: string | null } | null;
  /**
   * A message the person sent that the log does not show yet: when it was sent, and the key of the newest
   * message from a person in the stored log then. Until a read shows a newer one, the session runs: what the
   * log shows is from before the message.
   */
  sent?: { at: string; after: string | null } | null;
  /** When list_runs first showed the session archived; the next log read without an end mark ends it unmarked. */
  archived_at?: string | null;
  /** Readable list_runs answers in a row that did not show the session: two say the platform removed it. */
  missing_runs?: number;
  /** A closed turn a read found to ask about: the key of its result. The follower that holds the lease sends the question. */
  end_probe_due?: string | null;
  /**
   * The last turn end the newest page showed, by the key of its result, and on how many of those reads in a
   * row: a turn end seen on two is not a Stop hook holding the turn, so kharos may ask about it.
   */
  stop_reads?: { key: string; reads: number } | null;
  /**
   * Whether the last read found the session able to run without a new act of a person: its turn is open, it
   * declared that something will wake it, or a message to it is on its way. Only such a session holds a
   * watch.max_open slot; absent in records written before it existed, read as true.
   */
  holds_slot?: boolean;
  /**
   * The part of the final report kharos last asked the session for, after it wrote its end mark: the key of
   * the closed turn's result it was sent after, the part, when (written before the send, so it goes once),
   * how many times it was sent, and why the last send failed when it did.
   */
  report_ask?: { for: string; part: number; at: string; tries: number; error?: string | null } | null;
  /** A part a read found missing after the end mark: the follower that holds the lease asks for it. */
  report_due?: { for: string; part: number; total: number | null } | null;
  /** Why kharos stopped asking for the final report with a part still missing, when the session ended so. */
  report_gap?: string | null;
  /** Alerts (notices and ends) that no follower handed on yet, oldest first; the next follower sends them. */
  unacked?: AlertRef[];
  /** What automatic permission preflight did at launch; absent or null when it was off. */
  preflight?: Preflight | null;
  /** What the in-session setup did at launch; absent or null when the profile has it off. */
  session_setup?: SessionSetup | null;
}

/**
 * Automatic permission preflight at launch. `creating` is written before the side branch is made, so a
 * launch that stopped midway still names the branch; `applied` once the session starts on it.
 */
export type Preflight =
  | { status: 'creating'; branch: string; base: string; applied: string[] }
  | { status: 'applied'; branch: string; base: string; commit: string; applied: string[]; deleted_at: string | null; mirrored?: string[]; unblock?: boolean; note?: string | null }
  | { status: 'skipped'; reason: string };

/**
 * The in-session setup at launch, on the same side branch as automatic preflight when both apply. `creating`
 * is written before the side branch is made, as there.
 */
export type SessionSetup =
  | { status: 'creating'; branch: string; base: string; script: string; local?: LocalUse }
  | { status: 'applied'; branch: string; base: string; commit: string; script: string; deleted_at: string | null; local?: LocalUse }
  | { status: 'skipped'; reason: string };

/**
 * The environment saved on this machine, when the launch carried it because its branch declares none: when it was
 * saved, when the person last kept a new version of the repository's script it names, and whether that script changed since.
 */
export interface LocalUse {
  saved_at: string;
  reviewed_at?: string;
  script_changed: boolean;
}

/** The side branch of a launch, whichever of the two made it; null when the session starts on the branch asked for. */
export function sideBranch(s: Session): Exclude<Preflight, { status: 'skipped' }> | Exclude<SessionSetup, { status: 'skipped' }> | null {
  const found = [s.preflight, s.session_setup].find((r) => r && r.status !== 'skipped');
  return found && found.status !== 'skipped' ? found : null;
}

export interface Registry {
  version: 1;
  next_seq: number;
  sessions: Record<string, Session>;
}

function empty(): Registry {
  return { version: 1, next_seq: 1, sessions: {} };
}

export function loadRegistry(paths: Paths): Registry {
  const valid = (v: unknown) => isObject(v) && typeof v.next_seq === 'number' && isObject(v.sessions) && Object.values(v.sessions).every(isObject);
  const reg = readState<Registry>(paths.registry, valid, 'a kharos registry (it needs "next_seq" and "sessions" of objects)') ?? empty();
  for (const s of Object.values(reg.sessions)) upgrade(s as Session & Legacy);
  return reg;
}

/** Fields of records that earlier versions wrote. */
interface Legacy {
  /** The person closed it while it ran, and kharos read on until it ended or its deadline passed. */
  closing_at?: string | null;
  reopened?: { at: string; after: string | null } | null;
}

/**
 * Reads a record an earlier version wrote as this version would have written it: a session the person
 * closed while it ran is closed, since a close now takes effect at once, and a message sent after an end
 * is a message on its way.
 */
function upgrade(s: Session & Legacy): void {
  if (typeof s.closing_at === 'string' && s.step === 'open') {
    s.step = 'closed';
    s.closed_at ??= s.closing_at;
  }
  delete s.closing_at;
  if (s.reopened !== undefined) {
    s.sent ??= s.reopened;
    delete s.reopened;
  }
}

/** Reads, changes and writes the registry under its lock. */
export function updateRegistry<T>(paths: Paths, fn: (reg: Registry) => T): T {
  return withLock(paths.registry, () => {
    const reg = loadRegistry(paths);
    const out = fn(reg);
    writeJsonAtomic(paths.registry, reg);
    return out;
  });
}

/** A session's id. With the name of a declared account in it, the id names one session on the whole machine. */
export function formatId(seq: number, account?: string | null): string {
  return `k-${account ? `${account}-` : ''}${String(seq).padStart(4, '0')}`;
}

export function findSession(reg: Registry, ref: string): Session | undefined {
  const direct = reg.sessions[ref];
  if (direct) return direct;
  const num = /^\d+$/.test(ref) ? formatId(Number(ref)) : null;
  if (num && reg.sessions[num]) return reg.sessions[num];
  if (num) return Object.values(reg.sessions).find((s) => s.id.endsWith(num.slice(1)));
  return Object.values(reg.sessions).find((s) => s.session_id === ref || s.trigger_id === ref || s.url === ref);
}

export function byTrigger(reg: Registry, triggerId: string): Session | undefined {
  return Object.values(reg.sessions).find((s) => s.trigger_id === triggerId);
}

export function bySessionId(reg: Registry, sessionId: string): Session | undefined {
  return Object.values(reg.sessions).find((s) => s.session_id === sessionId);
}

/**
 * When a session started, in ms: the slow-provisioning notice counts from it. The open of the cloud session,
 * not the launch's preparation, so a refused fire, an approval or a queue wait are not counted; records from
 * before kharos kept it fall back to the last fire, then to the preparation.
 */
export function startedAt(s: Pick<Session, 'opened_at' | 'fired_at' | 'created_at'>): number {
  return Date.parse(s.opened_at ?? s.fired_at ?? s.created_at);
}

/** Sessions kharos still follows: launched or launching, not terminal, not closed. */
export function isFollowed(s: Session): boolean {
  if (s.step === 'closed' || s.step === 'refused' || s.step === 'queued' || s.step === 'prepared' || s.step === 'routine_created') return false;
  return !TERMINAL_STATES.has(s.state);
}

const LOG_RETENTION_MS = 14 * 24 * 3600_000;

/** Deletes raw logs, stored bodies and follower lease locks of sessions closed more than 14 days ago. */
export function collectGarbage(paths: Paths, reg: Registry, now: number): void {
  for (const s of Object.values(reg.sessions)) {
    if (!s.closed_at || now - Date.parse(s.closed_at) < LOG_RETENTION_MS) continue;
    fs.rmSync(logPath(paths, s.id), { force: true });
    fs.rmSync(path.join(paths.logs, `${s.id}.follower.log`), { force: true });
    fs.rmSync(bodyPath(paths, s.id), { force: true });
    fs.rmSync(lockDir(leasePath(paths, s.id)), { recursive: true, force: true });
  }
}

/**
 * A launch that holds a slot against max_open: one on its way to the cloud, or a session that can run
 * without a new act of a person (its turn is open, it declared that something will wake it, or a message
 * to it is on its way). An ended session holds none, nor one stopped and waiting on a person, nor a queued
 * launch, which waits for one.
 */
export function holdsSlot(s: Session): boolean {
  if (s.step === 'closed' || s.step === 'refused' || s.step === 'queued' || TERMINAL_STATES.has(s.state)) return false;
  return s.step !== 'open' || s.holds_slot !== false;
}

export function activeCount(reg: Pick<Registry, 'sessions'>): number {
  return Object.values(reg.sessions).filter(holdsSlot).length;
}

/** Tries of one queued launch before kharos stops firing it and asks the person. */
export const MAX_FIRE_TRIES = 3;

/** How `error` of a launch starts after the auto mode classifier refused its run. */
export const CLASSIFIER_REFUSED = 'the auto mode classifier refused the run';

/** A launch made with --queue whose fires are used up: it waits for a person, and no longer for a slot. */
export function leftToPerson(s: Session): boolean {
  return s.queue !== undefined && s.queue.tries >= MAX_FIRE_TRIES;
}

/** The launches waiting in the queue for a slot, in the order they fire: the oldest first. */
export function queuedLaunches(sessions: Iterable<Session>): Session[] {
  return [...sessions].filter((s) => s.step === 'queued' && !leftToPerson(s)).sort((a, b) => (a.queue?.queued_at ?? a.created_at).localeCompare(b.queue?.queued_at ?? b.created_at) || a.id.localeCompare(b.id));
}

/** The launches that hold a slot, each with its state. */
export function slotHolders(reg: Pick<Registry, 'sessions'>): string {
  const rows = Object.values(reg.sessions)
    .filter(holdsSlot)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((s) => (s.step !== 'open' ? `${s.id} launch ${s.step.replace(/_/g, ' ')}` : `${s.id} ${s.state.replace(/_/g, ' ')}`));
  return rows.length ? rows.join(', ') : 'none';
}

/** The notices that wait on a person: an open question, an open permission prompt, a turn that stopped with no declaration. */
export const WAITS_ON_YOU: ReadonlySet<string> = new Set(['session.waiting_answer', 'session.waiting_permission', 'session.quiet_unmarked', 'session.turn_error']);

/** A session that stopped and waits on a person: it holds no slot, and is reminded of every watch.remind_min. */
export function waitsOnYou(s: Session): boolean {
  if (s.step !== 'open' || TERMINAL_STATES.has(s.state) || s.sent) return false;
  return s.state === 'waiting_answer' || s.state === 'waiting_permission' || (s.notice !== null && WAITS_ON_YOU.has(s.notice.event));
}

export function bodyPath(paths: Paths, id: string): string {
  return path.join(paths.bodies, `${id}.json`);
}

export function logPath(paths: Paths, id: string): string {
  return path.join(paths.logs, `${id}.jsonl`);
}

export function sessionUrlFromId(sessionId: string): string {
  return `https://claude.ai/code/session_${sessionId.replace(/^(cse_|session_)/, '')}`;
}

export function routineUrl(triggerId: string): string {
  return `https://claude.ai/code/routines/${triggerId}`;
}
