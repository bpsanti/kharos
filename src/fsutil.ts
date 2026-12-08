// File helpers shared by the registry and the state files: atomic JSON writes, private modes, and an
// advisory lock that a crashed holder cannot keep forever.

import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** A kharos state file that exists but cannot be read, parsed, or has the wrong shape. */
export class StateError extends Error {
  readonly file: string;
  readonly reason: string;
  constructor(file: string, reason: string) {
    super(`kharos: state could not be read (${file}): ${reason}. Do not run again; show this to the person.`);
    this.file = file;
    this.reason = reason;
  }
}

/** Reads a state file; a missing file is undefined, anything unreadable or wrongly shaped is a StateError. */
export function readState<T>(file: string, valid: (v: unknown) => boolean, shape: string): T | undefined {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw new StateError(file, (err as Error).message);
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (err) {
    throw new StateError(file, `invalid JSON (${(err as Error).message})`);
  }
  if (!valid(value)) throw new StateError(file, `it is not ${shape}`);
  return value as T;
}

export function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Writes through a temporary file and a rename, so a reader never sees half a file. */
export function writeJsonAtomic(file: string, value: unknown, mode = 0o600): void {
  writeTextAtomic(file, JSON.stringify(value, null, 2) + '\n', mode);
}

export function writeTextAtomic(file: string, text: string, mode = 0o600): void {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, text, { mode });
  fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, file);
}

export function appendLine(file: string, line: string, mode = 0o600): void {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.appendFileSync(file, line.endsWith('\n') ? line : line + '\n', { mode });
}

const LOCK_STALE_MS = 10_000;
const LOCK_WAIT_MS = 20_000;

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

const OWNER_FILE = 'owner';

function readOwner(dir: string): string | undefined {
  try {
    return fs.readFileSync(path.join(dir, OWNER_FILE), 'utf8');
  } catch {
    return undefined;
  }
}

function lockAge(dir: string): number | undefined {
  try {
    return Date.now() - fs.statSync(dir).mtimeMs;
  } catch {
    return undefined;
  }
}

/**
 * Takes over the lock `lock`, which was found stale.
 * The lock is renamed away first: one rename can move a given directory, so only one process wins it.
 * Between the check and the rename another process may have taken the stale lock over and created a fresh
 * one in its place, so what was moved is checked again: a rename keeps the directory's mtime, and a lock
 * that is no longer stale is put back.
 */
function takeOver(lock: string, token: string): void {
  const grave = `${lock}.stale.${token}`;
  try {
    fs.renameSync(lock, grave);
  } catch {
    return; // gone, or another process won the takeover
  }
  if ((lockAge(grave) ?? 0) <= LOCK_STALE_MS) {
    try {
      fs.renameSync(grave, lock);
      return;
    } catch {
      // a lock exists again; the one moved away is dropped below
    }
  }
  fs.rmSync(grave, { recursive: true, force: true });
}

/**
 * Runs `fn` while holding a lock directory next to `file`.
 * The lock holds an owner token (pid and a random nonce), and only a lock that still holds the token of the
 * process is released. A lock older than LOCK_STALE_MS is taken over by a rename, so that one process wins:
 * the holders are short CLI and hook processes, so an old lock means its holder died.
 */
export function withLock<T>(file: string, fn: () => T): T {
  const lock = `${file}.lock`;
  const token = `${process.pid}.${randomBytes(8).toString('hex')}`;
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try {
      fs.mkdirSync(lock, { mode: 0o700 });
      try {
        fs.writeFileSync(path.join(lock, OWNER_FILE), token, { mode: 0o600 });
      } catch (err) {
        // A takeover moved the fresh lock away for a moment and puts it back: this process holds nothing.
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue;
        fs.rmSync(lock, { recursive: true, force: true });
        throw err;
      }
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      const age = lockAge(lock);
      if (age === undefined) continue;
      if (age > LOCK_STALE_MS) {
        takeOver(lock, token);
        continue;
      }
      if (Date.now() > deadline) throw new Error(`kharos: ${lock} is held by another process`);
      sleepSync(25);
    }
  }
  try {
    return fn();
  } finally {
    if (readOwner(lock) === token) fs.rmSync(lock, { recursive: true, force: true });
  }
}

export function expandHome(p: string, home: string): string {
  if (p === '~') return home;
  if (p.startsWith('~/')) return path.join(home, p.slice(2));
  return p;
}
