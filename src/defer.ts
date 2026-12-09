// The kharos command from npm hands over to the kharos plugin when both are installed, so one version is in
// use: a person with both would otherwise run two, and a follower started from the terminal on the older
// copy would never move to a newer plugin. The plugin is found where Claude Code records it
// (<config dir>/plugins/installed_plugins.json); anything missing, unreadable or not kharos means no hand-over.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isObject } from './fsutil.ts';
import { compareVersions, installedVersion, installOf, kharosRoot } from './release.ts';

/** Set to 1 to run the npm copy as it is, without handing over to the plugin (for debugging). */
export const NO_DEFER_ENV = 'KHAROS_NO_DEFER';
/** Set on the command the npm copy hands over, so the plugin copy never hands over again. */
export const DEFERRED_ENV = 'KHAROS_DEFERRED';

/** A kharos plugin install found on disk. */
export interface PluginInstall {
  version: string;
  root: string;
  marketplace: string;
}

function isKharosPlugin(root: string): boolean {
  try {
    const manifest: unknown = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8'));
    return isObject(manifest) && manifest.name === 'kharos' && fs.statSync(path.join(root, 'scripts', 'kharos')).isFile();
  } catch {
    return false;
  }
}

/** The newest kharos plugin install the Claude account of `env` records, or null when none is usable. */
export function findPlugin(env: NodeJS.ProcessEnv): PluginInstall | null {
  const home = env.HOME || os.homedir();
  const dir = env.CLAUDE_CONFIG_DIR ? path.resolve(env.CLAUDE_CONFIG_DIR.replace(/^~(?=$|\/)/, home)) : path.join(home, '.claude');
  let file: unknown;
  try {
    file = JSON.parse(fs.readFileSync(path.join(dir, 'plugins', 'installed_plugins.json'), 'utf8'));
  } catch {
    return null;
  }
  const plugins = isObject(file) && isObject(file.plugins) ? file.plugins : null;
  if (!plugins) return null;
  let best: PluginInstall | null = null;
  for (const [key, raw] of Object.entries(plugins)) {
    const m = /^kharos@(.+)$/.exec(key);
    if (!m) continue;
    const entries: unknown[] = Array.isArray(raw) ? raw : isObject(raw) ? [raw] : [];
    for (const e of entries) {
      if (!isObject(e) || typeof e.installPath !== 'string') continue;
      const root = path.resolve(e.installPath);
      const version = installedVersion(root);
      if (!version || !isKharosPlugin(root)) continue;
      if (!best || compareVersions(version, best.version) > 0) best = { version, root, marketplace: m[1] as string };
    }
  }
  return best;
}

/**
 * Runs the plugin's launcher with the same arguments, environment, stdin and exit code and returns that exit
 * code, or null when this copy should run itself: it is not the npm copy, the bypass is set, this is already
 * the hand-over, or no usable plugin is installed. Nothing is printed in those cases.
 */
export function deferToPlugin(
  argv: string[],
  env: NodeJS.ProcessEnv = process.env,
  root: string = kharosRoot(),
  run: typeof spawnSync = spawnSync,
): number | null {
  try {
    if (env[NO_DEFER_ENV] === '1' || env[DEFERRED_ENV]) return null;
    if (installOf(root).kind !== 'npm') return null;
    const plugin = findPlugin(env);
    if (!plugin) return null;
    const r = run(path.join(plugin.root, 'scripts', 'kharos'), argv, { stdio: 'inherit', env: { ...env, [DEFERRED_ENV]: '1' } });
    if (r.error) return null;
    if (r.status !== null) return r.status;
    return r.signal ? 128 + (os.constants.signals[r.signal] ?? 0) : 1;
  } catch {
    return null;
  }
}
