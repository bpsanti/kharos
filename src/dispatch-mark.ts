// The queue dispatcher's mark, `dispatch.json`: the pid of the one dispatcher that runs, its heartbeat, and
// the kharos version it runs. It is a module of its own because the list and the doctor read it, and
// queue.ts imports follow.ts, which imports commands.ts.

import fs from 'node:fs';
import path from 'node:path';
import { isObject, readState, withLock, writeJsonAtomic } from './fsutil.ts';
import { RUNNING_VERSION, type Installed } from './handover.ts';
import { pidAlive } from './lease.ts';
import type { Paths } from './paths.ts';
import { kharosRoot } from './release.ts';

/** A dispatcher whose mark is older than this is gone, even when its pid was reused; a waiting one renews it. */
export const DISPATCH_STALE_MS = 30 * 60_000;

export interface DispatchMark {
  pid: number;
  at: string;
  /** The kharos version it runs; absent on a mark written by kharos 0.6.1 or older. */
  version?: string;
  /** The folder of the kharos it runs, whose install says when it hands over; absent on a mark written by kharos 0.6.1 or older. */
  root?: string;
}

export function dispatchFile(paths: Paths): string {
  return path.join(paths.state, 'dispatch.json');
}

export function readDispatch(paths: Paths): DispatchMark | null {
  try {
    return readState<DispatchMark>(dispatchFile(paths), (v) => isObject(v) && typeof v.pid === 'number' && typeof v.at === 'string', 'a dispatcher mark') ?? null;
  } catch {
    return null;
  }
}

export function dispatcherRuns(m: DispatchMark | null, now: number): boolean {
  return m !== null && now - Date.parse(m.at) < DISPATCH_STALE_MS && pidAlive(m.pid);
}

export function writeMark(paths: Paths, pid: number, now: number, version: string | null = RUNNING_VERSION, root: string = kharosRoot()): void {
  writeJsonAtomic(dispatchFile(paths), { pid, at: new Date(now).toISOString(), ...(version ? { version } : {}), root } satisfies DispatchMark);
}

/**
 * Hands the mark to the process `spawn` starts, only while it still has this pid, under its lock, so no
 * other dispatcher starts in between. `lost` when the mark is another's; `failed` when nothing started.
 */
export function passMark(paths: Paths, now: number, spawn: () => number | null, to: Installed, pid = process.pid): { passed: number } | { lost: true } | { failed: true } {
  return withLock(dispatchFile(paths), () => {
    if (readDispatch(paths)?.pid !== pid) return { lost: true as const };
    const next = spawn();
    if (next === null) return { failed: true as const };
    writeMark(paths, next, now, to.version, to.root);
    return { passed: next };
  });
}

/** Removes the mark when it is this process's. */
export function dropMark(paths: Paths, pid = process.pid): void {
  withLock(dispatchFile(paths), () => {
    if (readDispatch(paths)?.pid === pid) fs.rmSync(dispatchFile(paths), { force: true });
  });
}
