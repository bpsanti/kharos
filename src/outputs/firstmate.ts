// The firstmate adapter. The core knows nothing of firstmate: this output turns an event into one line
// appended to one status file, given at launch and never guessed, in the format firstmate reads:
//   {verb} [key=kharos-<session>] [at=<epoch>]: text
// It never creates that file, and in `shared` mode (the default) never writes done or failed: a cloud
// session ending is not the task ending. Next to it, it appends the session's remote worker record to
// <task>.remote.jsonl, which it creates when missing, and /kharos:close ends that record. It writes nowhere else in the firstmate home.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { clean, SHEET_MAX } from '../body.ts';
import type { NoticeKind } from '../classify.ts';
import { isTerminalNotice, sessionPr, type KharosEvent } from '../events.ts';
import { isObject } from '../fsutil.ts';
import type { Session } from '../registry.ts';
import { childEnv } from './env.ts';

export type FirstmateMode = 'shared' | 'dedicated';

export interface FirstmateTarget {
  status_file: string;
  home: string;
  mode: FirstmateMode;
}

/** Validates the target before a launch uses it: the file must exist under <home>/state/ and end in .status. */
export function checkTarget(t: FirstmateTarget): string | null {
  let home: string;
  let file: string;
  try {
    home = fs.realpathSync(t.home);
    file = fs.realpathSync(t.status_file);
  } catch {
    return `the firstmate status file or home does not exist (${t.status_file}); kharos never creates it`;
  }
  if (path.dirname(file) !== path.join(home, 'state') || !file.endsWith('.status')) {
    return 'the firstmate status file must be <home>/state/<task>.status';
  }
  if (!fs.statSync(file).isFile()) return 'the firstmate status file is not a file';
  return null;
}

/** The extra footer line a dedicated launch adds: firstmate needs a session sheet on every done. */
export const DEDICATED_FOOTER =
  `- This session reports to a firstmate task of its own: add to the KHAROS-DONE object a field "sheet" with one line of at most ${SHEET_MAX} characters "FIM faltou=<cat>: <text> ;; refiz=<cat>: <text> ;; esperei=<cat>: <text>", where each <cat> is one of ambiente, brief, regra-em-prosa, gerador, decisao-em-aberto, concorrencia, main-vermelha, ferramenta, build-frio, ci, nada.`;

export const LEDGER_TIMEOUT_MS = 10_000;

const SHEET_RE = /^FIM faltou=[a-z-]+: .+ ;; refiz=[a-z-]+: .+ ;; esperei=[a-z-]+: .+$/;

export function statusLine(ev: KharosEvent, mode: FirstmateMode, now: number, sheet: string | null): string | null {
  const at = `[at=${Math.floor(now / 1000)}]`;
  const key = `[key=kharos-${ev.session}]`;
  const kind = ev.event.slice('session.'.length);
  const where = ev.url ? ` ${ev.url}` : '';
  const pr = ev.pr ? ` PR ${ev.pr}` : ' no PR';
  const text = (s: string) => clean(s, 400);
  switch (kind) {
    case 'opened':
      return `working ${at}: ${text(`kharos ${ev.session} cloud session opened (${ev.title})`)}${where}`;
    case 'end_asked':
      return `note ${at}: ${text(`kharos ${ev.session} ${ev.reason}`)}${where}`;
    case 'pr_opened':
      return `note ${at}: ${text(`kharos ${ev.session} opened a pull request (${ev.title})`)}${pr}`;
    case 'queued':
      return `note ${at}: ${text(`kharos ${ev.session} queued for a free slot (${ev.title}): ${ev.reason}`)}`;
    case 'back':
      return `resolved ${key} ${at}: ${text(`kharos ${ev.session} is back to ${ev.state.replace(/_/g, ' ')}`)}`;
    case 'waiting_answer':
      return `needs-decision ${key} ${at}: ${text(`kharos ${ev.session} asks: ${ev.question ?? ev.reason}`)}${where}`;
    case 'finished': {
      if (mode === 'dedicated') {
        if (!sheet || !SHEET_RE.test(sheet)) return `blocked ${key} ${at}: ${text(`kharos ${ev.session} finished without the session sheet`)}${pr}${where}`;
        return `done ${at}: ${text(`kharos ${ev.session} finished: ${ev.summary ?? 'no summary'}`)}${pr} ${sheet}`;
      }
      if (ev.open_notice) return `resolved ${key} ${at}: ${text(`kharos ${ev.session} finished`)}${pr}`;
      return `note ${at}: ${text(`kharos ${ev.session} finished`)}${pr}`;
    }
    case 'auto_closed':
      // The pull requests ended and the session sat idle: no end mark, so a dedicated task has no session sheet.
      if (mode === 'dedicated') {
        if (ev.pr_state === 'merged') return `blocked ${key} ${at}: ${text(`kharos ${ev.session} ${ev.reason}; it gave no end mark, so there is no session sheet`)}${pr}${where}`;
        return `failed ${at}: ${text(`kharos ${ev.session} ${ev.reason}`)}${pr}${where}`;
      }
      return `${ev.open_notice ? `resolved ${key}` : 'note'} ${at}: ${text(`kharos ${ev.session} ${ev.reason}`)}${pr}`;
    case 'failed':
    case 'ended_unmarked':
      if (mode === 'dedicated') return `failed ${at}: ${text(`kharos ${ev.session} ${ev.reason}`)}${where}`;
      return `blocked ${key} ${at}: ${text(`kharos ${ev.session} ${ev.reason}`)}${where}`;
    default:
      return `blocked ${key} ${at}: ${text(`kharos ${ev.session} ${kind.replace(/_/g, ' ')}: ${ev.reason}`)}${where}`;
  }
}

export type RemoteState = 'working' | 'waiting_on_you' | 'done' | 'failed';

/** One line of <task>.remote.jsonl: a full snapshot of one remote worker; the latest line of an id wins. */
export interface RemoteWorker {
  v: 1;
  id: string;
  title: string;
  state: RemoteState;
  url: string | null;
  account: string | null;
  pr: string | null;
  updated_at: string;
  source: 'kharos';
}

function remoteState(ev: KharosEvent): RemoteState | null {
  switch (ev.event) {
    case 'session.queued':
      return null;
    case 'session.finished':
    case 'session.auto_closed':
      return 'done';
    case 'session.failed':
    case 'session.ended_unmarked':
      return 'failed';
    default:
      return ev.class === 'needs_you' ? 'waiting_on_you' : 'working';
  }
}

export function remoteWorker(ev: KharosEvent): RemoteWorker | null {
  const state = remoteState(ev);
  if (!state) return null;
  return {
    v: 1,
    id: ev.session,
    title: ev.title,
    state,
    url: ev.url,
    account: ev.account ?? null,
    pr: ev.pr?.startsWith('https://') ? ev.pr : null,
    updated_at: ev.at,
    source: 'kharos',
  };
}

/** The snapshot /kharos:close writes: the person ended the session, which raises no event. */
export function closedWorker(s: Session, now: number): RemoteWorker {
  const pr = sessionPr(s);
  return {
    v: 1,
    id: s.id,
    title: clean(s.title, 120),
    state: 'done',
    url: s.url,
    account: s.account,
    pr: pr?.startsWith('https://') ? pr : null,
    updated_at: new Date(now).toISOString(),
    source: 'kharos',
  };
}

/** The latest snapshot of this worker in the file, if any. */
function lastSnapshot(content: string, id: string): Record<string, unknown> | null {
  for (const line of content.split('\n').reverse()) {
    let seen: unknown;
    try {
      seen = JSON.parse(line);
    } catch {
      continue;
    }
    if (isObject(seen) && seen.id === id) return seen;
  }
  return null;
}

/**
 * Appends a snapshot to <task>.remote.jsonl, beside the status file and under the same rules: the target
 * must pass checkTarget, and the file must be a regular file in <home>/state, never a link. A snapshot
 * older than the last one of its worker is dropped, and a close writes only over a worker still open.
 */
function appendWorker(t: FirstmateTarget, worker: RemoteWorker, close: boolean): void {
  const problem = checkTarget(t);
  if (problem) throw new Error(problem);
  const file = fs.realpathSync(t.status_file).replace(/\.status$/, '.remote.jsonl');
  const refused = `the firstmate remote worker file must be a regular file, not a link (${file})`;
  let fd: number;
  try {
    // O_NOFOLLOW refuses a link in the same call that creates or opens; O_NONBLOCK keeps a pipe from hanging it.
    fd = fs.openSync(file, fs.constants.O_RDWR | fs.constants.O_APPEND | (close ? 0 : fs.constants.O_CREAT) | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK, 0o644);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ELOOP' || code === 'EISDIR') throw new Error(refused);
    if (code === 'ENOENT' && close) return;
    throw err;
  }
  try {
    if (!fs.fstatSync(fd).isFile()) throw new Error(refused);
    const content = fs.readFileSync(fd, 'utf8');
    const last = lastSnapshot(content, worker.id);
    if (typeof last?.updated_at === 'string' && last.updated_at > worker.updated_at) return;
    if (close && (!last || last.state === 'done' || last.state === 'failed')) return;
    // A line cut short by an earlier writer stays its own malformed line.
    const gap = content && !content.endsWith('\n') ? '\n' : '';
    fs.writeSync(fd, `${gap}${JSON.stringify(worker)}\n`);
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Appends the snapshot of an event; the file is created when missing. A session closed at or after the
 * event takes only its end from it: the close outdates a working or waiting snapshot delivered late.
 */
export function writeRemoteWorker(t: FirstmateTarget, ev: KharosEvent, closedAt: string | null): void {
  const worker = remoteWorker(ev);
  if (!worker) return;
  const ended = worker.state === 'done' || worker.state === 'failed';
  if (!ended && closedAt !== null && Date.parse(closedAt) >= Date.parse(ev.at)) return;
  appendWorker(t, worker, false);
}

/** Marks a closed session done where its record is still open; a session a terminal event ended keeps that end. */
export function closeRemoteWorker(t: FirstmateTarget, s: Session, now: number): void {
  if (s.last_notice && isTerminalNotice(s.last_notice.event.slice('session.'.length) as NoticeKind)) return;
  appendWorker(t, closedWorker(s, now), true);
}

/** Appends the line and tells the fleet ledger, the way firstmate's own workers do; a ledger failure is ignored. */
export function writeStatus(t: FirstmateTarget, ev: KharosEvent, now: number, sheet: string | null, env: NodeJS.ProcessEnv, ledgerTimeoutMs = LEDGER_TIMEOUT_MS): void {
  const problem = checkTarget(t);
  if (problem) throw new Error(problem);
  const line = statusLine(ev, t.mode, now, sheet);
  if (!line) return;
  fs.appendFileSync(t.status_file, line + '\n');
  const ledger = path.join(t.home, 'config', 'fleet-ledger');
  if (fs.existsSync(ledger)) {
    spawnSync(path.join(t.home, 'bin', 'fm-fleet-ledger.sh'), ['appended', path.join(t.home, 'config'), t.status_file], { stdio: 'ignore', timeout: ledgerTimeoutMs, env: childEnv(env) });
  }
}
