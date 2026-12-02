// The kharos in-session setup on a side branch: three files, which a launch writes to its own side branch when
// the person turned it on for the profile (session_setup), never to the branch the launch starts from.
//   .claude/settings.json          a SessionStart entry that runs the hook in cloud sessions
//   .claude/hooks/kharos-setup.mjs the hook, copied from cloud/kharos-setup.mjs of the plugin
//   .claude/kharos-setup.json      the declared script, its SHA-256 on the branch, and the variable names
// A setup script pasted on claude.ai/code runs before Claude Code and is cached; no official surface pastes it.
// A SessionStart hook is the documented way to run the same script from the repository, at every session start.

import fs from 'node:fs';
import { STAMP_DIR, STAMP_PREFIX } from '../cloud/kharos-setup.mjs';
import { sha256 } from './body.ts';
import type { Declaration } from './declaration.ts';
import type { FileChange } from './permission-hook.ts';
import { parseSettings, renderSettings, SETTINGS_PATH, SettingsError } from './settings.ts';

export const SETUP_HOOK_PATH = '.claude/hooks/kharos-setup.mjs';
export const SETUP_CONFIG_PATH = '.claude/kharos-setup.json';
/** On a person's machine the entry exits at once; in a clone whose branch dropped the hook's commit, it does too. */
export const SETUP_COMMAND = `[ "$CLAUDE_CODE_REMOTE" != true ] || [ ! -f "$CLAUDE_PROJECT_DIR/${SETUP_HOOK_PATH}" ] || node "$CLAUDE_PROJECT_DIR/${SETUP_HOOK_PATH}"`;
/** Past the hook's own limit on the script, and under the 15 minutes after which a launch is reported as slow to provision. */
export const SETUP_TIMEOUT_S = 13 * 60;

/** What turning it on does, as the person confirms it. */
export const SESSION_SETUP_DOES =
  'kharos puts a SessionStart hook on the side branch of each launch, and the cloud session runs the declared setup script of the launch branch as it starts, unless the environment ran that same script already; nothing is pasted, and the branch you launch from never changes';
export const SESSION_SETUP_COST =
  'the script runs at every session start without the platform cache, so a slow setup delays each launch (it is stopped after 12 minutes); it runs with no person asked, and sees the variables of the environment';
/** The same two, short, for the preview of the option that turns it on (preview.ts says why). */
export const SESSION_SETUP_PREVIEW_DOES = 'does: a hook on the side branch of each launch runs the script as the session starts, unless the environment ran it; your branch never changes';
export const SESSION_SETUP_PREVIEW_COST = 'trade-off: no platform cache, so it runs at every session start (stopped after 12 minutes), with no person asked, and sees the variables';

/** Why the in-session setup cannot run for an account whose organization allows only its own managed hooks. */
export const MANAGED_HOOKS_ONLY = "the organization's managed settings set allowManagedHooksOnly, so Claude Code runs no repository hook";

/** Why it cannot run for a repository the person's GitHub login cannot push to: a launch's side branch is made with that login. */
export function cannotPush(slug: string): string {
  return `your GitHub login cannot push to ${slug}, so kharos cannot make the side branch of a launch`;
}

export function shippedSetupHook(): string {
  return fs.readFileSync(new URL('../cloud/kharos-setup.mjs', import.meta.url), 'utf8');
}

function rec(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function startEntries(settings: Record<string, unknown>): Record<string, unknown>[] {
  if (settings.hooks === undefined) return [];
  const hooks = rec(settings.hooks);
  if (!hooks) throw new SettingsError('"hooks" must be an object');
  const list = hooks.SessionStart;
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.some((e) => !rec(e))) throw new SettingsError('"hooks.SessionStart" must be a list of objects');
  return list as Record<string, unknown>[];
}

/** Puts the entry in, in place of one that an earlier launch's commit may have left on the branch. */
function withSetupEntry(settings: Record<string, unknown>): Record<string, unknown> {
  const mine = (e: Record<string, unknown>) => Array.isArray(e.hooks) && e.hooks.some((h) => String(rec(h)?.command ?? '').includes(SETUP_HOOK_PATH));
  const entry = { hooks: [{ type: 'command', command: SETUP_COMMAND, timeout: SETUP_TIMEOUT_S }] };
  return { ...settings, hooks: { ...(rec(settings.hooks) ?? {}), SessionStart: [...startEntries(settings).filter((e) => !mine(e)), entry] } };
}

export interface SetupSpec {
  script: string;
  sha256: string;
  /** The names of the required variables: the hook tells the session which are not set. */
  variables: string[];
}

export function setupSpec(d: Declaration, script: string, text: string): SetupSpec {
  return { script, sha256: sha256(text), variables: d.variables.filter((v) => v.required).map((v) => v.name) };
}

/** The files a side branch gets. `settings` is the file as the launch leaves it so far; throws SettingsError when kharos cannot edit it. */
export function planSetupHook(settings: string | null, spec: SetupSpec): FileChange[] {
  return [
    { path: SETTINGS_PATH, before: settings, after: renderSettings(withSetupEntry(parseSettings(settings)), settings) },
    { path: SETUP_HOOK_PATH, before: null, after: shippedSetupHook() },
    { path: SETUP_CONFIG_PATH, before: null, after: JSON.stringify({ version: 1, ...spec }, null, 2) + '\n' },
  ];
}

/**
 * The script to paste: the repository's, with one line that leaves the stamp of exactly this script on the
 * machine when it ends well, so the hook knows the environment ran it. A trap, because a script may end with
 * `exit 0`; one that sets a trap of its own leaves no stamp, and is only run once more, inside the session.
 */
export function stampedScript(text: string): string {
  const line = `trap 'if [ $? -eq 0 ]; then : > ${STAMP_DIR}/${STAMP_PREFIX}${sha256(text)} || :; fi' EXIT # kharos: says which version of this script the environment ran`;
  const shebang = /^#![^\n]*\n/.exec(text)?.[0] ?? '';
  // A trap is a line of a shell, so a script for another interpreter is left as it is.
  if (shebang && !/\b(?:ba|da|k|z)?sh\b/.test(shebang)) return text;
  return `${shebang}${line}\n${text.slice(shebang.length)}`;
}

/**
 * The tip, for a declared setup script that the in-session setup runs: paste the same script into the
 * environment too, so the platform caches what it writes and the hook skips it. It is a tip, never a step: nothing
 * waits on it, and kharos never pastes it. What is true of it: the platform snapshots the disk after a setup script
 * that ends within about five minutes and starts later sessions from that snapshot (documented on
 * code.claude.com/docs/en/cloud-environments, "Environment caching"); the hook skips only when it finds the stamp
 * named after the SHA-256 of the exact script on the launch branch, which only the copy `kharos env-guide --copy`
 * gives leaves, through its extra trap line (`stampedScript`).
 */
export function pasteTip(scriptPath: string, guide: string, environment: string): string {
  return (
    `tip, for faster session starts: paste the same script, ${scriptPath}, as the setup script of ${environment} on claude.ai/code. ` +
    'The platform caches what a setup script writes when it ends within about five minutes, so later sessions start from that copy without running it, ' +
    'and the in-session setup then skips it, since the environment ran that same script. ' +
    `Steps: 1. run ${guide}, which copies ${scriptPath} with one line more that leaves a stamp of that exact version; ` +
    `2. on https://claude.ai/code open the environment selector, then the settings of ${environment} (or create the environment there); ` +
    '3. paste it under Setup script and save. ' +
    'Paste that copy, not the file itself: without its line the hook cannot tell the environment ran it, and runs it again; so does a script that sets its own EXIT trap or is not a shell script. ' +
    'Only that screen sets it: kharos never pastes it, and nothing waits on it.'
  );
}
