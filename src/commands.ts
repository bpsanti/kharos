// The commands behind the skills. Each returns the text a person sees; none of them calls the network
// except `send` (through the official `claude -p --cloud`) and `result` (through gh, when installed).

import { spawnSync } from 'node:child_process';
import { claudeBin } from './account.ts';
import { clean, DONE_MARK } from './body.ts';
import { defaultConfig, loadConfig, parseProfile, saveConfig, isValidProfileName, repoSlug, ConfigError, type PermissionChoice } from './config.ts';
import { realGh, type Forge, type PullRequestState } from './forge.ts';
import { hookFilesLine, pullRequestFilesReader, type PullRequestFiles } from './pr-files.ts';
import type { Paths } from './paths.ts';
import { dispatcherRuns, readDispatch } from './dispatch-mark.ts';
import { installedNow, newerThan, type InstalledAt } from './handover.ts';
import { compareVersions } from './release.ts';
import { followerMayBeStarting, followerReport, type FollowerInfo } from './lease.ts';
import { activeCount, findSession, isFollowed, leftToPerson, loadRegistry, logPath, MAX_FIRE_TRIES, queuedLaunches, routineUrl, sideBranch, slotHolders, TERMINAL_STATES, updateRegistry, waitsOnYou, type Session } from './registry.ts';
import { lastMessage, lastMessageText, readStoredEvents, reportParts, shownText, storedLogView, type ReportParts } from './logparse.ts';
import { lastPersonMessage, sinceLastUser, watchConfig } from './track.ts';
import { addIntent } from './state.ts';
import { buildEvent, enqueue, readOutbox } from './events.ts';
import type { QueueRecord } from './queue.ts';
import { loadUndelivered, MAX_ATTEMPTS } from './outputs/index.ts';
import { renderList, TONES, type Group, type ListModel, type ListRow, type Tone } from './list-view.ts';
import { cols, hang, PLAIN, type Look } from './render.ts';

export class CommandError extends Error {}

/** A time for a column of the list: minutes up to two hours, then whole hours, so the column stays narrow. */
export function shortTime(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 120 ? `${m} min` : `${Math.floor(m / 60)} h`;
}

export function minutes(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 120 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

function stateLabel(s: Session): string {
  if (s.step === 'closed') return 'closed';
  if (s.step === 'refused') return 'refused';
  if (s.step === 'queued') return 'queued';
  if (s.step === 'prepared' || s.step === 'routine_created' || s.step === 'firing') return `launch ${s.step}`;
  // Its end mark is in: what is left is the report, not work.
  if (reportAskLine(s)) return 'collecting report';
  return s.state.replace(/_/g, ' ');
}

/** The longest question the list keeps of a session: the line it is shown on cuts it shorter, and /kharos:result shows it whole. */
const QUESTION_MAX = 300;

function groupOf(s: Session): Group {
  return waitsOnYou(s) ? 'waiting' : s.step === 'closed' || s.step === 'refused' || TERMINAL_STATES.has(s.state) ? 'ended' : 'working';
}

/** How a session's state is drawn, in the list and in `show`. */
function toneOf(s: Session): Tone {
  const group = groupOf(s);
  return group === 'waiting' ? 'waiting' : s.step === 'closed' || s.step === 'refused' ? 'dim' : s.state === 'finished' ? 'ok' : TERMINAL_STATES.has(s.state) ? 'bad' : 'plain';
}

/** A session as a row of the list, in its group, with the link and the question it shows under it. */
function listRow(s: Session, now: number): ListRow {
  const group = groupOf(s);
  return {
    id: s.id,
    group,
    state: stateLabel(s),
    tone: toneOf(s),
    age: shortTime(now - Date.parse(s.created_at)),
    turn: s.closed_turns,
    last: s.last_event_at ? `${shortTime(now - Date.parse(s.last_event_at))} ago` : 'no event',
    title: s.title,
    // A session whose launch carried the environment saved on this machine says so, after its title.
    local: s.session_setup?.status === 'applied' && !!s.session_setup.local,
    // The title always names the work; the link goes under it while the session needs a look.
    url: (s.notice || s.state === 'waiting_permission') && s.url ? s.url : null,
    question: group === 'waiting' && s.state === 'waiting_answer' && s.result.question ? clean(s.result.question, QUESTION_MAX) : null,
  };
}

function whoFollows(f: FollowerInfo): string {
  return f.kind === 'shell' ? `process ${f.pid}` : f.kind === 'agent' ? 'agent' : `pid ${f.pid}`;
}

/** A follower of an open session whose heartbeat stopped: its process is stuck, or it ended without handing over. */
export interface FollowerProblem {
  id: string;
  state: 'stale' | 'gone';
  detail: string;
  fix: string;
}

/** The open sessions' followers whose heartbeat is older than LEASE_STALE_MS. */
export function followerProblems(paths: Paths, now: number): FollowerProblem[] {
  const open = new Set(Object.values(loadRegistry(paths).sessions).filter(isFollowed).map((s) => s.id));
  return followerReport(paths, now)
    .filter((f): f is FollowerInfo & { state: 'stale' | 'gone' } => open.has(f.id) && (f.state === 'stale' || f.state === 'gone'))
    .map((f) => {
      const ago = minutes(now - Date.parse(f.beat));
      return f.state === 'stale'
        ? {
            id: f.id,
            state: f.state,
            detail: `the follower of ${f.id} (${whoFollows(f)}) has not beaten for ${ago} while its process still runs: it looks stuck`,
            fix: `Stop it (kill ${f.pid}); the next turn end of a Claude Code session with kharos starts another, or kharos follow ${f.id} --detach does now.`,
          }
        : {
            id: f.id,
            state: f.state,
            detail: `the follower of ${f.id} (${whoFollows(f)}) stopped ${ago} ago without handing over: nobody reads the session`,
            fix: `The next turn end of a Claude Code session with kharos starts another, or kharos follow ${f.id} --detach does now.`,
          };
    });
}

/** A live kharos process that runs an older version than the one installed: what it is, and how to move it now when it will not by itself. */
export interface VersionNote {
  level: 'info';
  detail: string;
  fix: string | null;
}

/** The last kharos release whose leases and dispatcher mark carry no version. */
const LAST_UNVERSIONED = '0.6.1';

function olderThan(version: string | null | undefined, installed: string): boolean {
  try {
    // A record with no version is from kharos 0.6.1 or older, the last that wrote none.
    return version ? compareVersions(version, installed) < 0 : compareVersions(installed, LAST_UNVERSIONED) > 0;
  } catch {
    return false;
  }
}

/**
 * The followers and the dispatcher that run while an older kharos than the installed one is the one they
 * run. One that records its folder is judged by that folder's install, the one it hands over to by itself
 * at its next turn; one that does not (kharos 0.6.1 and older) keeps its version until its session ends,
 * which loses nothing, and is judged by this process's install.
 */
export function versionNotes(paths: Paths, now: number, installedAt: InstalledAt = installedNow): VersionNote[] {
  const newer = (version: string | null | undefined, root: string | null | undefined): string | null => {
    const installed = installedAt(root ?? undefined)?.version;
    if (!installed) return null;
    if (root) return newerThan(version, installed) ? installed : null;
    return olderThan(version, installed) ? installed : null;
  };
  const open = new Set(Object.values(loadRegistry(paths).sessions).filter(isFollowed).map((s) => s.id));
  const notes: VersionNote[] = [];
  const old = 'kharos 0.6.1 or older, which cannot hand over: it keeps that version until it ends, and nothing is lost';
  for (const f of followerReport(paths, now)) {
    if (!open.has(f.id) || (f.state !== 'live' && f.state !== 'stale')) continue;
    const installed = newer(f.version, f.root);
    if (!installed) continue;
    const who = `the follower of ${f.id} (${whoFollows(f)})`;
    notes.push(
      f.version
        ? { level: 'info', detail: `${who} runs kharos ${f.version} and ${installed} is installed: it hands over to it by itself, with no read lost`, fix: null }
        : { level: 'info', detail: `${who} runs ${old}`, fix: `To move it now, stop its process (kill ${f.pid}); the next turn end of a Claude Code session starts a follower of ${installed}.` },
    );
  }
  const mark = readDispatch(paths);
  const installed = mark && dispatcherRuns(mark, now) ? newer(mark.version, mark.root) : null;
  if (mark && installed) {
    const who = `the queue dispatcher (pid ${mark.pid})`;
    notes.push(
      mark.version
        ? { level: 'info', detail: `${who} runs kharos ${mark.version} and ${installed} is installed: it hands over to it by itself while it has launches to fire`, fix: null }
        : { level: 'info', detail: `${who} runs ${old}; it ends once it has no launch left to fire or try again, and the next one runs ${installed}`, fix: null },
    );
  }
  return notes;
}

/**
 * Who reads the open sessions now: how many followers read, how many are starting, and of how many sessions;
 * with what is wrong, when something is: a follower that looks stuck or stopped, an open session nobody follows.
 */
export function followerSummary(paths: Paths, now: number, installed?: InstalledAt): { live: number; starting: number; total: number; details: string[] } {
  const sessions = Object.values(loadRegistry(paths).sessions)
    .filter(isFollowed)
    .sort((a, b) => a.id.localeCompare(b.id));
  const open = new Set(sessions.map((s) => s.id));
  const report = followerReport(paths, now).filter((f) => open.has(f.id));
  const live = new Set(report.filter((f) => f.state === 'live').map((f) => f.id));
  const handover = new Set(report.filter((f) => f.state === 'handover').map((f) => f.id));
  const details: string[] = [];
  for (const p of followerProblems(paths, now)) details.push(`follower heartbeat ${p.state === 'stale' ? 'stale' : 'stopped'}: ${p.detail}. ${p.fix}`);
  const starting = sessions.filter((s) => !live.has(s.id) && (handover.has(s.id) || followerMayBeStarting(s, now)));
  const nobody = sessions.filter((s) => !live.has(s.id) && !handover.has(s.id) && !followerMayBeStarting(s, now)).map((s) => s.id);
  if (nobody.length) details.push(`no follower reads ${nobody.join(', ')}: the next turn end of a Claude Code session with kharos starts a follower process for each, or kharos follow <id> --detach does now.`);
  for (const n of versionNotes(paths, now, installed)) details.push(`${n.detail}.${n.fix ? ` ${n.fix}` : ''}`);
  return { live: live.size, starting: starting.length, total: sessions.length, details };
}

/**
 * The sessions, the ones that stopped and wait on a person first: they hold no slot, so nothing else says
 * they are there, and kharos only reminds of them. Then the ones at work, then the ended ones; under them one
 * line with the slots in use and the followers, and below it only what is wrong or waiting: the queue, a
 * follower that stopped, events not delivered.
 */
export function listModel(paths: Paths, opts: { all: boolean; now: number; installed?: InstalledAt }): ListModel {
  const reg = loadRegistry(paths);
  const rows = Object.values(reg.sessions)
    .filter((s) => opts.all || (s.step !== 'closed' && s.step !== 'refused'))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((s) => listRow(s, opts.now));
  const used = activeCount(reg);
  const max = watchConfig(paths).max_open;
  const followers = followerSummary(paths, opts.now, opts.installed);
  const details: string[] = [];
  if (used > max) details.push(`over the watch.max_open cap: messages ran stopped sessions again; in use: ${slotHolders(reg)}`);
  details.push(...queueLines(paths, opts.now), ...followers.details);
  const lost = loadUndelivered(paths);
  if (lost.length) details.push(`outputs: ${lost.length} event(s) could not be delivered after ${MAX_ATTEMPTS} tries; the last one: ${lost[lost.length - 1]?.target} (${lost[lost.length - 1]?.error})`);
  const queued = readOutbox(paths).length;
  if (queued) details.push(`outputs: ${queued} event(s) waiting for delivery`);
  return {
    rows,
    empty: rows.length ? null : opts.all ? 'no sessions yet' : 'no open sessions (--all shows closed ones)',
    slots: { used, max },
    followers: { live: followers.live, starting: followers.starting, total: followers.total },
    details,
  };
}

/** The list as the text a person reads; `look` colors it on a terminal. */
export function list(paths: Paths, opts: { all: boolean; now: number }, look: Look = PLAIN): string {
  return renderList(listModel(paths, opts), look);
}

/**
 * One session as the text a person reads: its id and state first, as `/kharos:run` reads them, then its link and
 * one line for each thing kharos knows of it, each wrapped under its own text; `look` colors it on a terminal.
 */
export function show(paths: Paths, ref: string, look: Look = PLAIN): string {
  const { paint, width } = look;
  const s = need(paths, ref);
  const lines: string[] = [];
  // A label wider than a third of the line goes on a line of its own, the text two columns in under it.
  const under = (first: string, text: string, cut = false): void => {
    lines.push(...hang(first, ' '.repeat(cols(first)), text, width, { minRoom: Math.ceil((width * 2) / 3), cut }));
  };
  const sentence = (text: string): void => {
    lines.push(...hang('', '  ', text, width));
  };
  const lead = `${s.id} ${stateLabel(s)}  `;
  lines.push(
    ...hang(`${paint('bold', s.id)} ${paint(TONES[toneOf(s)], stateLabel(s))}  `, ' '.repeat(cols(lead)), `${s.profile} (${repoSlug(s.repo)}@${s.revision})  ${s.model}${s.account_name ? `  account ${s.account_name}` : ''}${s.no_push ? '  no push asked' : ''}`, width),
    paint('dim', s.url ?? (s.trigger_id ? routineUrl(s.trigger_id) : 'no link yet')),
  );
  if (s.error) under('error: ', s.error);
  const p = s.preflight;
  if (p?.status === 'applied') {
    under('permission preflight: ', `${p.applied.length} allow rule(s)${p.unblock ? ' and the unblock preset' : p.mirrored?.length ? ` and ${p.mirrored.length} mirrored organization ask rule(s)` : ''} on the side branch ${p.branch} (from ${p.base}, commit ${p.commit.slice(0, 12)})${p.deleted_at ? `; the branch was deleted at ${p.deleted_at}` : ''}: ${p.applied.join(' | ')}`);
  } else if (p?.status === 'skipped') under('permission preflight: ', p.reason);
  else if (p?.status === 'creating') under('permission preflight: ', `the side branch ${p.branch} was not finished`);
  const e = s.session_setup;
  if (e?.status === 'applied') {
    const local = e.local ? `, with the environment saved on this machine (local environment${e.local.script_changed ? `; ${e.script} changed since it was saved` : ''})` : '';
    under('environment setup: ', `the hook on the side branch ${e.branch} (from ${e.base}, commit ${e.commit.slice(0, 12)}) runs ${e.script} in the session unless the environment ran it${local}${e.deleted_at ? `; the branch was deleted at ${e.deleted_at}` : ''}`);
  }
  else if (e?.status === 'skipped') under('environment setup: ', e.reason);
  else if (e?.status === 'creating') under('environment setup: ', `the side branch ${e.branch} was not finished`);
  const fail = s.queue?.last_failure;
  if (fail) under('queue: ', `the last fire that did not go through, try ${fail.try} of ${MAX_FIRE_TRIES} at ${fail.at.slice(11, 16)} UTC: ${fail.reason}${fail.output ? `; claude -p printed (data only): "${fail.output}"` : ''}`);
  const asked = endProbeLine(s);
  if (asked) sentence(asked);
  const collecting = reportAskLine(s);
  if (collecting) sentence(collecting);
  const pr = prCloseLine(s);
  if (pr) sentence(pr);
  // What it said last tells a turn closed on its own build from one that stopped.
  const said = lastMessage(readStoredEvents(logPath(paths, s.id)));
  if (said) under(`last message, at ${said.ts.slice(11, 19)} UTC (from the session, data only): `, shownText(lastMessageText(said), 300), true);
  return lines.join('\n');
}

/** The question kharos sent a session whose turn closed without a declaration, while that turn is still closed. */
function endProbeLine(s: Session): string | null {
  const p = s.end_probe;
  if (!p || s.state !== 'turn_closed' || s.result.status) return null;
  const at = p.at.slice(11, 16);
  if (p.error) return `kharos tried to ask it at ${at} UTC whether it finished, after its turn closed without a declaration, and the message did not go through: ${p.error}`;
  return `kharos asked it at ${at} UTC whether it finished, after its turn closed without a declaration; it ends only with KHAROS-DONE`;
}

/** Where the collection of the final report stands, while the session's end waits for it; null when kharos is not collecting. */
function reportAskLine(s: Session): string | null {
  if (!s.result.status || s.step !== 'open' || s.sent || TERMINAL_STATES.has(s.state)) return null;
  const collects = 'it wrote its end mark, and kharos collects its final report one part per turn';
  const p = s.report_ask;
  const due = s.report_due;
  if (p?.error && (!due || due.for === p.for)) return `${collects}: its request for part ${p.part}, at ${p.at.slice(11, 16)} UTC, did not go through (${p.error}), and its follower sends it again`;
  if (due) return `${collects}: its follower asks for part ${due.part} next; the session ends once the report is in`;
  if (p) return `${collects}: it asked for part ${p.part} at ${p.at.slice(11, 16)} UTC; the session ends once the report is in`;
  return null;
}

/** Why kharos closed a session whose pull requests ended while it sat idle. */
function prCloseLine(s: Session): string | null {
  if (s.step !== 'closed' || s.last_notice?.event !== 'session.auto_closed' || !s.closed_at) return null;
  const prs = (s.prs_opened ?? []).map((pr) => `${pr} ${s.pr_states?.[pr]?.state ?? 'ended'}`).join(', ');
  return `kharos closed it at ${s.closed_at.slice(11, 16)} UTC: it sat idle once the pull requests it opened ended (${prs})`;
}

function need(paths: Paths, ref: string): Session {
  const s = findSession(loadRegistry(paths), ref);
  if (!s) throw new CommandError(`no session ${ref} in the registry (see /kharos:list --all)`);
  return s;
}

/**
 * What a person must call next to finish or check a launch that stopped midway. A queued launch takes a
 * free slot, if one is free, and otherwise stays in the queue. A launch the person goes on with leaves the
 * queue: the dispatcher no longer fires or retries it.
 */
export function resume(paths: Paths, ref: string): string {
  const id = need(paths, ref).id;
  const max = watchConfig(paths).max_open;
  return updateRegistry(paths, (reg) => {
    const s = reg.sessions[id] as Session;
    if (s.step === 'queued') {
      if (activeCount(reg) >= max) {
        if (s.queue && leftToPerson(s)) s.queue = { ...s.queue, tries: 0, blocked: null, next_try_at: null };
        const place = queuedLaunches(Object.values(reg.sessions)).findIndex((x) => x.id === id) + 1;
        return `${id} is still queued (${place} in line): every watch.max_open slot is taken (${slotHolders(reg)}). It fires by itself when one frees; /kharos:close ${id} cancels it.`;
      }
      s.step = 'prepared';
      delete s.queue;
      return `${id}: a slot is free. Call RemoteTrigger with action "create" and body {"kharos_launch":"${id}"}.`;
    }
    delete s.queue;
    return nextCall(s);
  });
}

/** The RemoteTrigger call that finishes or checks a launch that stopped midway, as its step says. */
export function nextCall(s: Session): string {
  switch (s.step) {
    case 'queued':
      return leftToPerson(s)
        ? `${s.id} waits for you: its queued fires did not go through (${s.queue?.blocked ?? 'no detail'}), and it no longer fires by itself. /kharos:run --resume ${s.id} fires it with you present, or puts it back in line while every slot is taken.`
        : `${s.id} is queued for a free slot, and kharos creates it when one frees; /kharos:run --resume ${s.id} takes a slot now if one is free.`;
    case 'prepared':
      return `${s.id}: call RemoteTrigger with action "create" and body {"kharos_launch":"${s.id}"}.`;
    case 'routine_created':
      return `${s.id}: call RemoteTrigger with action "run" and trigger_id "${s.trigger_id}", once.`;
    case 'firing':
      return `${s.id}: it may have been fired. Do not run it again: call RemoteTrigger with action "list_runs" and trigger_id "${s.trigger_id}", and show its answer to the person.`;
    case 'open':
      return `${s.id} is open already: ${s.url}`;
    case 'refused':
      return `${s.id} was refused (${s.error ?? 'no detail'}); launch again with /kharos:run after fixing it.`;
    case 'closed':
      return `${s.id} is closed.`;
  }
}

const REARM_WINDOW_MS = 10 * 60_000;

/**
 * Moves a fire that never produced a session back to 'routine_created', on a person's word only.
 * It needs a list_runs read empty within REARM_WINDOW_MS, so it acts on what the service showed lately.
 */
export function rearm(paths: Paths, ref: string, now: number): string {
  const id = need(paths, ref).id;
  return updateRegistry(paths, (reg) => {
    const s = reg.sessions[id];
    if (!s || s.step !== 'firing') throw new CommandError(`${id} is not waiting on a fire (step ${s?.step ?? 'unknown'}); there is nothing to re-arm.`);
    const seen = s.runs_seen_empty_at ? Date.parse(s.runs_seen_empty_at) : NaN;
    if (!(now - seen >= 0 && now - seen <= REARM_WINDOW_MS)) {
      throw new CommandError(
        `${id} has no empty list_runs in the last 10 minutes. Type /kharos:run --resume ${id} first; if its answer shows no session, you can re-arm it then.`,
      );
    }
    s.step = 'routine_created';
    s.runs_seen_empty_at = null;
    return `${id} re-armed. To fire it once, type /kharos:run --resume ${id}.`;
  });
}

/**
 * The events already stored for a session, read with no model and no network: what `kharos log` prints in
 * a shell. `full` prints each event's whole stored text instead of its start.
 */
export function cachedLog(paths: Paths, ref: string, lines: number, full = false): string {
  const s = need(paths, ref);
  return storedLogView(logPath(paths, s.id), `${s.id} (${s.url ?? 'no link yet'}), as stored by the last read ${s.last_read_at ? `at ${s.last_read_at.slice(11, 19)} UTC` : '(none yet)'}`, lines, full);
}

/** Records that the next get_run_log of this session is for a person, and says what to call. */
export function logRequest(paths: Paths, ref: string, lines: number, claudeSession: string, now: number): string {
  const s = need(paths, ref);
  if (!s.session_id) {
    if (s.trigger_id) return `${s.id} has no session id yet: call RemoteTrigger with action "list_runs" and trigger_id "${s.trigger_id}" first, then run this command again.`;
    return `${s.id} was never fired, so it has no log.`;
  }
  addIntent(paths, { kind: 'log', id: s.id, lines, claude_session: claudeSession }, now);
  return `Call RemoteTrigger with action "get_run_log" and session_id "${s.session_id}", then show its answer as it is.`;
}

export interface SendResult {
  ok: boolean;
  error: string | null;
}

export function parseSendOutput(stdout: string): SendResult {
  try {
    const v = JSON.parse(stdout.trim().split('\n').pop() ?? '') as Record<string, unknown>;
    if (v.ok === true) return { ok: true, error: null };
    return { ok: false, error: typeof v.error === 'string' ? v.error : 'the message was not accepted' };
  } catch {
    return { ok: false, error: stdout.trim().slice(0, 200) || 'no answer from claude -p --cloud' };
  }
}

/**
 * Delivers a message into the session with the official binary, and changes nothing in the registry: what
 * kharos itself sends (its question whether the session finished, its request for a part of the report).
 */
export function deliverMessage(paths: Paths, ref: string, text: string, env: NodeJS.ProcessEnv): Session {
  const s = need(paths, ref);
  if (!s.session_id) throw new CommandError(`${s.id} has no session yet (step ${s.step}).`);
  const body = text.trim();
  if (body === '') throw new CommandError('the message is empty');
  const childEnv = { ...env };
  delete childEnv.ANTHROPIC_API_KEY;
  const r = spawnSync(claudeBin(env), ['-p', '--cloud', s.session_id, '--output-format', 'json'], {
    input: body,
    encoding: 'utf8',
    timeout: 120_000,
    env: childEnv,
  });
  if (r.error) throw new CommandError(`claude -p --cloud failed: ${r.error.message}`);
  const res = parseSendOutput(r.stdout || r.stderr || '');
  if (!res.ok) throw new CommandError(`not sent: ${res.error}`);
  return s;
}

/** Sends a person's message into the session; the answer appears on the next read. */
export function sendMessage(paths: Paths, ref: string, text: string, env: NodeJS.ProcessEnv, at: number = Date.now()): string {
  const s = deliverMessage(paths, ref, text, env);
  const now = new Date(at).toISOString();
  const woke = updateRegistry(paths, (reg) => {
    const cur = reg.sessions[s.id];
    // A turn blocked on a permission prompt cannot take the message: it stays the person's to answer.
    if (!cur || cur.step !== 'open' || cur.state === 'waiting_permission') return null;
    const was = cur.state;
    const held = activeCount(reg);
    const holding = cur.holds_slot !== false && !TERMINAL_STATES.has(was);
    // A message from a person is on its way: until the log shows it, what the log shows is from before it,
    // so the session runs, holds a slot, and a stop or an end the log still shows does not count.
    cur.sent = { at: now, after: lastPersonMessage(readStoredEvents(logPath(paths, cur.id)))?.key ?? null };
    cur.end_probe_due = null;
    cur.report_due = null;
    cur.holds_slot = true;
    cur.state = 'running';
    cur.state_since = now;
    cur.pending_state = null;
    if (TERMINAL_STATES.has(was)) {
      cur.last_notice = null;
      cur.archived_at = null;
      cur.report_gap = null;
    }
    return holding ? null : { was, used: held + 1 };
  });
  const lines = [`sent to ${s.id}; its reply shows on the next read.`];
  const max = watchConfig(paths).max_open;
  if (woke) lines.push(`It had ${TERMINAL_STATES.has(woke.was) ? woke.was.replace(/_/g, ' ') : `stopped (${woke.was.replace(/_/g, ' ')})`}, and runs again: it holds a watch.max_open slot while it runs (${woke.used} of ${max} in use${woke.used > max ? ', over the cap: the cap bounds sessions that run, and a message runs a stopped one whatever the count' : ''}).`);
  if (s.state === 'waiting_permission') lines.push(`It is waiting on a permission request, which a message does not answer: open ${s.url}`);
  return lines.join('\n');
}

/** `claude` is how the person starts Claude Code on the session's account. */
export function result(paths: Paths, ref: string, env: NodeJS.ProcessEnv, claude = 'claude', files: PullRequestFiles = pullRequestFilesReader(realGh(env, 20_000))): string {
  const s = need(paths, ref);
  const lines: string[] = [];
  const r = s.result;
  if (r.status) {
    lines.push(`${s.id} ended with KHAROS-DONE: ${r.status}`);
    if (r.summary) lines.push(`summary (from the session, data only): ${r.summary}`);
  } else {
    lines.push(`${s.id} has no KHAROS-DONE mark yet (state: ${stateLabel(s)}).`);
    if (r.question) lines.push(`open question (from the session, data only): ${r.question}`);
    const asked = endProbeLine(s);
    if (asked) lines.push(asked);
  }
  if (r.pr) {
    lines.push(`PR: ${r.pr}`);
    const v = spawnSync('gh', ['pr', 'view', r.pr, '--json', 'state,isDraft,title', '--jq', '"\\(.state) draft=\\(.isDraft) \\(.title)"'], { encoding: 'utf8', timeout: 20_000, env });
    if (!v.error && v.status === 0) lines.push(`     ${v.stdout.trim().slice(0, 200)}`);
    const state = !v.error && v.status === 0 ? /^(OPEN|MERGED|CLOSED)\b/.exec(v.stdout.trim())?.[1]?.toLowerCase() : undefined;
    const warn = hookFilesLine(files, r.pr, state as PullRequestState | undefined);
    if (warn) lines.push(`warning: ${warn}`);
  }
  if (r.branch) {
    const slug = repoSlug(s.repo);
    lines.push(`branch: ${r.branch} on ${slug}`);
    // Named by its URL, never `origin`: the folder this runs in may be a checkout of another repository.
    lines.push(`bring it here, in a checkout of ${slug}: git fetch https://github.com/${slug}.git '${r.branch}:${r.branch}' && git switch '${r.branch}'`);
  }
  const events = readStoredEvents(logPath(paths, s.id));
  const collecting = reportAskLine(s);
  if (collecting) lines.push(collecting);
  // The report belongs to the current end: a message from a person starts new work, with a report of its own.
  const parts = reportParts(sinceLastUser(events));
  if (parts) lines.push(...partLines(s, parts, collecting !== null));
  else {
    const said = lastMessage(events);
    // With no end mark, the last message is all there is to show, so it is shown whole, as the log returns it.
    if (said && !r.status) lines.push(`last message, at ${said.ts.slice(11, 19)} UTC (from the session, data only): ${shownText(lastMessageText(said), Infinity)}`);
    // The service cuts each message of the log to about two thousand characters: say so when the last one was cut.
    // The result line repeats the last message and is cut sooner, so the message itself decides when there is one.
    if (said?.truncated) lines.push(`the session's last message is cut in the log the tool returns, which keeps about 2000 characters of a message; the whole text is on the session page${s.url ? `: ${s.url}` : ''}`);
  }
  if (s.session_id && (r.branch || r.pr)) lines.push(`or continue it locally: ${claude} --teleport ${s.session_id} (needs a clean git tree, the same account, and a pushed branch)`);
  if (s.url) lines.push(`session: ${s.url}`);
  return lines.join('\n');
}

/**
 * The final report, put together from its numbered parts, and what the log does not have: a part the log
 * cut (it keeps about 2000 characters of each message), and a part that is missing, with why. kharos asks
 * a session that wrote its end mark for each part the log lacks, so a missing part is one it is still
 * asking for (`collecting`), one it stopped asking for, or one of a session that has not ended.
 */
function partLines(s: Session, report: ReportParts, collecting: boolean): string[] {
  const lines = [`final report, ${report.parts.length} of ${report.total} part(s) in the log (from the session, data only):`];
  for (const p of report.parts) lines.push(`--- part ${p.n}/${report.total}${p.cut ? ' (cut by the log)' : ''}`, shownText(p.text, Infinity));
  const cut = report.parts.filter((p) => p.cut).map((p) => p.n);
  const missing = collecting ? [] : report.missing;
  if (missing.length === 0 && cut.length === 0) return lines;
  const gaps = [
    ...(missing.length ? [`part(s) ${missing.join(', ')} of ${report.total} are not in it`] : []),
    ...(cut.length ? [`part(s) ${cut.join(', ')} are cut`] : []),
  ].join(', and ');
  const ended = s.result.status !== null;
  const why = !missing.length
    ? ''
    : !ended
      ? ' kharos asks for the missing parts once the session writes its end mark.'
      : s.report_gap
        ? ` kharos stopped asking for the missing parts: ${s.report_gap}.`
        : ' kharos did not ask the session for the missing parts.';
  const again = missing.length && ended && s.step === 'open' ? ` kharos asks for the report again when the session ends again: /kharos:send ${s.id} "Send your ${DONE_MARK} line again."` : '';
  lines.push(
    `The log the tool returns is incomplete here: ${gaps}.${cut.length ? ' It keeps about 2000 characters of each message, a limit of the platform.' : ''}${why}`,
    `Read the whole report on the session page${s.url ? `, ${s.url}` : ''}.${again}`,
  );
  return lines;
}

/** Deletes the side branch of a launch, only while its tip is still the commit kharos made. */
function closeSideBranch(paths: Paths, s: Session, forge: Forge | null, now: number): string | null {
  const p = sideBranch(s);
  const slug = repoSlug(s.repo);
  if (p?.status === 'creating') return `kharos may have created the side branch ${p.branch} of ${slug} before the launch stopped; if it exists, delete it: git push https://github.com/${slug}.git --delete '${p.branch}'`;
  if (p?.status !== 'applied' || p.deleted_at) return null;
  const byHand = `delete it yourself once nothing on it is needed: git push https://github.com/${slug}.git --delete '${p.branch}'`;
  if (!forge) return `the side branch ${p.branch} of ${slug} stays; ${byHand}`;
  const tip = forge.branchTip(s.repo, p.branch);
  if (!tip.ok) return `the side branch ${p.branch} of ${slug} could not be checked with gh (${tip.error}); ${byHand}`;
  const mark = () =>
    updateRegistry(paths, (reg) => {
      const rec = reg.sessions[s.id];
      for (const cur of [rec?.preflight, rec?.session_setup]) if (cur?.status === 'applied') cur.deleted_at = new Date(now).toISOString();
    });
  if (tip.tip === null) {
    mark();
    return `the side branch ${p.branch} of ${slug} is gone already`;
  }
  if (tip.tip !== p.commit) return `the side branch ${p.branch} of ${slug} was kept: it has commits kharos did not make; ${byHand}`;
  const del = forge.deleteBranch(s.repo, p.branch);
  if (!del.ok) return `the side branch ${p.branch} of ${slug} could not be deleted with gh (${del.error}); ${byHand}`;
  mark();
  return `deleted the side branch ${p.branch} of ${slug}, which held only the commit kharos made for this launch`;
}

/** The message `close --ask-stop` sends into a session before it is released. */
export function stopRequest(s: Pick<Session, 'no_push'>): string {
  return [
    'kharos: the person closed this session and asks you to stop now.',
    'Start no new work, and run nothing more in the background.',
    ...(s.no_push ? [] : ['If you have changes worth keeping, commit and push them first.']),
    'Then end your turn: nobody reads this session any more.',
  ].join(' ');
}

export interface CloseOptions {
  /** Send the session a request to stop (`--ask-stop`) first; nothing changes if it cannot be sent. */
  askStop?: boolean;
  env?: NodeJS.ProcessEnv;
}

/**
 * Takes a session out of the person's follow-up: the person's word that its work is over, which ends it at
 * once and frees its watch.max_open slot. That never stops the cloud session; only the session page does,
 * or the session itself when `askStop` asked it to.
 */
export function close(paths: Paths, ref: string, now: number, forge: Forge | null = null, opts: CloseOptions = {}): string {
  const s = need(paths, ref);
  const running = s.step === 'open' && !TERMINAL_STATES.has(s.state);
  let asked = false;
  if (opts.askStop && running) {
    try {
      deliverMessage(paths, s.id, stopRequest(s), opts.env ?? process.env);
      asked = true;
    } catch (err) {
      if (!(err instanceof CommandError)) throw err;
      throw new CommandError(`${s.id} is unchanged: the request to stop could not be sent (${err.message}). Try again, or close it without --ask-stop and stop it at ${s.url}`);
    }
  }
  updateRegistry(paths, (reg) => {
    const cur = reg.sessions[s.id];
    if (!cur || cur.step === 'closed') return;
    const reason = cur.step === 'queued' ? 'cancelled by the person while queued' : 'closed by the person';
    enqueue(paths, [buildEvent(cur, 'session.closed', cur.state, reason, now)]);
    cur.notice = null;
    cur.step = 'closed';
    cur.closed_at = new Date(now).toISOString();
  });
  if (s.step === 'queued') {
    const lines = [`${s.id} was queued, and is cancelled: no routine was created and nothing was spent.`];
    const side = closeSideBranch(paths, s, forge, now);
    if (side) lines.push(`${side[0]?.toUpperCase()}${side.slice(1)}.`);
    return lines.join('\n');
  }
  const lines: string[] = [];
  const stopHow = asked
    ? `It was asked to stop${s.no_push ? '' : ', after it commits and pushes what it has worth keeping'}, and to end its turn; check that it did at ${s.url}.`
    : `/kharos:close ${s.id} --ask-stop asks it to stop (it commits and pushes what it has first), and ${s.url} stops it.`;
  lines.push(`${s.id} is no longer followed${running ? ', and its watch.max_open slot is free' : ''}.`);
  if (running) lines.push(`The cloud session itself was not stopped by this (the tool has no stop action). ${stopHow}`);
  else if (opts.askStop) lines.push('There was nothing to ask to stop: no cloud session of it is running.');
  if (s.trigger_id) lines.push(`Its disabled routine stays in your account: the tool cannot delete routines, so delete it on its page, ${routineUrl(s.trigger_id)}`);
  const side = closeSideBranch(paths, s, forge, now);
  if (side) lines.push(`${side[0]?.toUpperCase()}${side.slice(1)}.`);
  return lines.join('\n');
}

export interface SetupInput {
  name: string;
  repo: string;
  environment: string;
  revision?: string;
  environment_name?: string;
  permissions?: PermissionChoice;
  account?: string;
  session_setup?: boolean;
}

/** Writes or updates one profile; the rest of the configuration stays as it is. */
export function writeProfile(paths: Paths, input: SetupInput): string {
  if (!isValidProfileName(input.name)) throw new CommandError(`profile name "${input.name}" must be lowercase letters, digits, dot, dash or underscore`);
  const loaded = loadConfig(paths);
  const config = loaded.exists ? loaded.config : defaultConfig();
  const prev = config.profiles[input.name];
  const raw: Record<string, unknown> = { ...(prev ?? {}), repo: input.repo, environment: input.environment };
  if (input.revision !== undefined) raw.revision = input.revision;
  if (input.environment_name !== undefined) raw.environment_name = input.environment_name;
  else if (prev && prev.environment !== input.environment) delete raw.environment_name; // the name was the old environment's
  if (input.permissions !== undefined) raw.permissions = input.permissions;
  if (input.account !== undefined) raw.account = input.account;
  if (input.session_setup !== undefined) raw.session_setup = input.session_setup;
  let profile;
  try {
    profile = parseProfile(raw, `profiles.${input.name}`);
  } catch (err) {
    if (err instanceof ConfigError) throw new CommandError(err.message);
    throw err;
  }
  config.profiles[input.name] = profile;
  if (config.default_profile === null) config.default_profile = input.name;
  saveConfig(paths, config);
  return `${prev ? 'updated' : 'wrote'} profile ${input.name}: ${repoSlug(profile.repo)}@${profile.revision}, ${profile.environment}, ${profile.model}${config.default_profile === input.name ? ' (default)' : ''}\nconfig: ${paths.config}`;
}

/**
 * Why a queued launch is not fired, for the person: the reason, what `claude -p` printed when the fire
 * failed (data only), which try that was, and when the next one comes.
 */
function notFiredText(q: QueueRecord, now: number): string {
  const f = q.last_failure;
  // The last failure is this reason's only while it is the one that blocks it (not another account's login).
  const mine = f && q.blocked?.includes(f.reason) ? f : null;
  const printed = mine?.output ? `; claude -p printed (data only): "${mine.output}"` : '';
  const when = [mine ? `try ${mine.try} of ${MAX_FIRE_TRIES} at ${mine.at.slice(11, 16)} UTC` : null, q.next_try_at ? (Date.parse(q.next_try_at) <= now ? 'tried again when a slot frees' : `tried again at ${q.next_try_at.slice(11, 16)} UTC`) : null].filter((x) => x !== null);
  return `${q.blocked ?? 'no detail'}${printed}${when.length ? ` (${when.join(', ')})` : ''}`;
}

/** The queued launches in line, for `kharos list` and the doctor; an empty list when there are none. */
export function queueLines(paths: Paths, now: number): string[] {
  const sessions = Object.values(loadRegistry(paths).sessions);
  const queued = queuedLaunches(sessions);
  const waiting = sessions.filter((s) => s.step === 'queued' && leftToPerson(s)).sort((a, b) => a.id.localeCompare(b.id));
  const stalled = sessions.filter((s) => s.queue && s.step === 'routine_created' && s.queue.blocked);
  if (queued.length === 0 && waiting.length === 0 && stalled.length === 0) return [];
  const lines: string[] = [];
  if (queued.length) {
    const rows = queued.map((s, i) => {
      const since = Math.max(0, Math.round((now - Date.parse(s.queue?.queued_at ?? s.created_at)) / 60_000));
      return `${s.id} (${i + 1}${['st', 'nd', 'rd'][i] ?? 'th'} in line, queued ${since} min ago${s.queue?.blocked ? `; not fired: ${notFiredText(s.queue, now)}` : ''})`;
    });
    lines.push(`queue: ${rows.join(', ')}. Each fires by itself when a slot frees, a paid action with nobody present; /kharos:close <id> cancels one.`);
  }
  for (const s of waiting) lines.push(`queue: ${s.id} waits for you, not fired: ${s.queue ? notFiredText(s.queue, now) : 'no detail'}; it no longer fires by itself. /kharos:run --resume ${s.id} fires it with you present, or puts it back in line while every slot is taken; /kharos:close ${s.id} cancels it.`);
  for (const s of stalled) lines.push(`queue: ${s.id} was created but not fired: ${s.queue ? notFiredText(s.queue, now) : 'no detail'}; /kharos:run --resume ${s.id} fires it once, /kharos:close ${s.id} cancels it.`);
  return lines;
}
