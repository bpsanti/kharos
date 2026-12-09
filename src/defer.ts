// The kharos command from npm hands over to the kharos plugin when both are installed, so one version is in
// use: a person with both would otherwise run two, and a follower started from the terminal on the older
// copy would never move to a newer plugin. The plugin is found where Claude Code records it
// (<config dir>/plugins/installed_plugins.json); anything missing, unreadable or not kharos means no hand-over.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isObject } from './fsutil.ts';
import { configDirOf } from './paths.ts';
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

function readable(file: string): boolean {
  try {
    fs.accessSync(file, fs.constants.R_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** The launcher exits quietly when it finds no CLI beside it, so a copy without one is not usable either. */
function isKharosPlugin(root: string): boolean {
  try {
    const manifest: unknown = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8'));
    return (
      isObject(manifest) &&
      manifest.name === 'kharos' &&
      readable(path.join(root, 'scripts', 'kharos')) &&
      ['src/cli.ts', 'dist/src/cli.js'].some((cli) => readable(path.join(root, cli)))
    );
  } catch {
    return false;
  }
}

/** The newest kharos plugin install the Claude account of `env` records, or null when none is usable. */
export function findPlugin(env: NodeJS.ProcessEnv): PluginInstall | null {
  const dir = configDirOf(env) ?? path.join(env.HOME || os.homedir(), '.claude');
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
 * Replaces this process with the plugin's launcher, so the arguments, environment, standard streams, process
 * id, signals and exit code are the command's own, and never returns then. It returns, having printed
 * nothing, when this copy should run itself: it is not the npm copy, the bypass is set, this is already the
 * hand-over, or no usable plugin is installed.
 */
export function deferToPlugin(argv: string[], env: NodeJS.ProcessEnv = process.env, root: string = kharosRoot()): void {
  // The guard is for this one hand-over: kept, it would reach every process the command starts.
  const handedOver = env[DEFERRED_ENV] !== undefined;
  delete env[DEFERRED_ENV];
  if (handedOver || env[NO_DEFER_ENV] === '1' || installOf(root).kind !== 'npm') return;
  const plugin = findPlugin(env);
  if (!plugin) return;
  // Through /bin/sh, as the skills run it, so a launcher that lost its executable bit still starts.
  process.execve?.('/bin/sh', ['/bin/sh', path.join(plugin.root, 'scripts', 'kharos'), ...argv], { ...env, [DEFERRED_ENV]: '1' });
}
