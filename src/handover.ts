// Handing long-running processes over to a newer kharos. A follower (`kharos wait`, `kharos follow`) or the
// queue dispatcher outlives the `/reload-plugins` that loads an update: it keeps the code it started with.
// So each of them records the version it runs, looks at each turn of its loop at which version is installed
// now, and when that is newer it finishes the read in progress, starts no other, gives its lease back and
// lets the newer one go on from the same cursor. The installed version is always read from disk, never from
// this process's own copy, which is what `RUNNING_VERSION` keeps.

import fs from 'node:fs';
import path from 'node:path';
import { isObject } from './fsutil.ts';
import { compareVersions, installedVersion, installOf, kharosRoot, parseVersion } from './release.ts';

/** The version this process runs, read once when it loaded. Null when its package.json is unreadable. */
export const RUNNING_VERSION: string | null = installedVersion(kharosRoot());

/** A kharos that is installed: its version, and the folder its launcher (scripts/kharos) is in. */
export interface Installed {
  version: string;
  root: string;
}

/** What is installed for the kharos in a folder (its own install when none is given). */
export type InstalledAt = (root?: string) => Installed | null;

/** What a process says when it hands over: from the version it runs to the installed one, whose folder starts the next. */
export interface Handover {
  from: string;
  to: string;
  root: string;
}

function usable(root: string): Installed | null {
  const version = installedVersion(root);
  if (!version || !fs.existsSync(path.join(root, 'scripts', 'kharos'))) return null;
  return { version, root };
}

/**
 * The newest kharos a plugin install has: an update installs the new version in a sibling folder of
 * <config dir>/plugins/cache/<marketplace>/kharos/<version> and rewrites <config dir>/plugins/installed_plugins.json.
 * The old folder stays while processes run from it, so the file, not the folder, says what is installed.
 */
function newestPlugin(root: string, marketplace: string): Installed | null {
  let file: unknown;
  try {
    file = JSON.parse(fs.readFileSync(path.join(path.resolve(root, '..', '..', '..', '..'), 'installed_plugins.json'), 'utf8'));
  } catch {
    return null;
  }
  const plugins = isObject(file) && isObject(file.plugins) ? file.plugins : null;
  const raw = plugins?.[`kharos@${marketplace}`];
  // Version 2 of the file lists one entry per scope; version 1 has the entry itself.
  const entries: unknown[] = Array.isArray(raw) ? raw : isObject(raw) ? [raw] : [];
  let best: Installed | null = null;
  for (const e of entries) {
    if (!isObject(e) || typeof e.installPath !== 'string') continue;
    const found = usable(path.resolve(e.installPath));
    if (found && (!best || compareVersions(found.version, best.version) > 0)) best = found;
  }
  return best;
}

/**
 * The kharos installed now, read from disk each time. A plugin install is read from the file Claude Code
 * keeps; an npm or git install is updated in place, so its own package.json says. Null when unreadable.
 */
export function installedNow(root: string = kharosRoot()): Installed | null {
  const install = installOf(root);
  if (install.kind === 'plugin') {
    const found = newestPlugin(root, install.marketplace);
    if (found) return found;
  }
  const version = installedVersion(root);
  return version ? { version, root } : null;
}

/** Whether `installed` is a newer release than `running`; false when either is unknown. */
export function newerThan(running: string | null | undefined, installed: string | null | undefined): boolean {
  if (!running || !installed || !parseVersion(running) || !parseVersion(installed)) return false;
  return compareVersions(installed, running) > 0;
}

/** The test seams of a loop that may hand over: the version it runs, and what is installed now. */
export interface HandoverSeams {
  version?: string | null;
  installed?: () => Installed | null;
}

/** The version a loop runs: its seam, or the one this process loaded with. */
export function runningOf(seams: HandoverSeams): string | null {
  return 'version' in seams ? (seams.version ?? null) : RUNNING_VERSION;
}

/** The newer kharos a loop should hand over to now, or null when it runs the installed version (or newer), or none is readable. */
export function newerInstalled(seams: HandoverSeams): Installed | null {
  const running = runningOf(seams);
  let now: Installed | null = null;
  try {
    now = (seams.installed ?? installedNow)();
  } catch {
    return null;
  }
  return now && newerThan(running, now.version) ? now : null;
}

/** The launcher a kharos folder starts its commands with. */
export function launcherAt(root: string): string {
  return path.join(root, 'scripts', 'kharos');
}
