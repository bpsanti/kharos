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
const RELEASED_FILE = 'released';

function readOwner(dir: string): string | undefined {
  try {
    return fs.readFileSync(path.join(dir, OWNER_FILE), 'utf8');
  } catch {
    return undefined;
  }
}

function generations(lock: string): number[] {
  return fs
    .readdirSync(lock)
    .filter((name) => /^[1-9][0-9]*$/.test(name))
    .map(Number)
    .sort((a, b) => a - b);
}

/** Whether generation `dir` is still held: not released, and younger than LOCK_STALE_MS. */
function isHeld(dir: string): boolean {
  if (fs.existsSync(path.join(dir, RELEASED_FILE))) return false;
  try {
    return Date.now() - fs.statSync(dir).mtimeMs <= LOCK_STALE_MS;
  } catch {
    return true; // superseded and removed meanwhile; the next look sees the newer generation
  }
}

/** The directory of the lock that withLock takes on `file`. */
export function lockDir(file: string): string {
  return `${file}.locks`;
}

/**
 * Runs `fn` while holding a lock next to `file`.
 * The lock is a directory of generations numbered 1, 2, 3, and so on; the highest one decides who holds it.
 * A process takes the lock by creating the next generation, and only when the highest one is released or
 * older than LOCK_STALE_MS (the holders are short CLI and hook processes, so an old lock means its holder
 * died). mkdir is exclusive, so of all the processes that saw the same generation free or stale, one creates
 * the next: a stale generation is superseded, never moved or deleted, and no process can remove a lock it did
 * not see stale. The highest generation is never deleted, so numbers only grow and a generation is never
 * created twice. A generation holds an owner token (pid and a random nonce), and only a generation that still
 * holds the token of the process is marked released.
 */
export function withLock<T>(file: string, fn: () => T): T {
  const lock = lockDir(file);
  const token = `${process.pid}.${randomBytes(8).toString('hex')}`;
  fs.mkdirSync(lock, { recursive: true, mode: 0o700 });
  const deadline = Date.now() + LOCK_WAIT_MS;
  let mine: string;
  let held: number;
  for (;;) {
    const top = generations(lock).at(-1) ?? 0;
    if (top > 0 && isHeld(path.join(lock, String(top)))) {
      if (Date.now() > deadline) throw new Error(`kharos: ${lock} is held by another process`);
      sleepSync(25);
      continue;
    }
    held = top + 1;
    mine = path.join(lock, String(held));
    try {
      fs.mkdirSync(mine, { mode: 0o700 });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'EEXIST') continue;
      throw err;
    }
    try {
      fs.writeFileSync(path.join(mine, OWNER_FILE), token, { mode: 0o600 });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue;
      fs.rmSync(mine, { recursive: true, force: true });
      throw err;
    }
    if ((generations(lock).at(-1) ?? 0) === held) break;
    fs.rmSync(mine, { recursive: true, force: true });
  }
  for (const older of generations(lock)) {
    if (older >= held) break;
    try {
      fs.rmSync(path.join(lock, String(older)), { recursive: true, force: true });
    } catch {
      // a slow holder of that generation is writing into it; a later holder removes it
    }
  }
  try {
    return fn();
  } finally {
    try {
      if (readOwner(mine) === token) fs.writeFileSync(path.join(mine, RELEASED_FILE), '', { mode: 0o600 });
    } catch {
      // the generation was superseded and removed
    }
  }
}

export function expandHome(p: string, home: string): string {
  if (p === '~') return home;
  if (p.startsWith('~/')) return path.join(home, p.slice(2));
  return p;
}
