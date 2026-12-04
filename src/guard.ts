// The kharos guard on a side branch: a PreToolUse hook that every side branch kharos makes carries, in the
// same commit as the hooks it puts in the session, so that commit never reaches the launch branch.
//   .claude/settings.json          a PreToolUse entry for Bash and the pull request tools of a GitHub connector
//   .claude/hooks/kharos-guard.mjs the hook, copied from cloud/kharos-guard.mjs of the plugin
// The entry's command carries the launch's id, branch, commit and expiry, so the guard needs no file of its own.
// It refuses a pull request whose head carries kharos's commit, and a push into the launch branch that does;
// a push of the session's own branch goes through, so work in progress is saved with the hooks still in place.

import fs from 'node:fs';
import type { FileChange } from './permission-hook.ts';
import { parseSettings, renderSettings, SETTINGS_PATH, SettingsError } from './settings.ts';

export const GUARD_PATH = '.claude/hooks/kharos-guard.mjs';
/** Bash, for git, gh and hub, and the tools of a GitHub connector that create a pull request. */
export const GUARD_MATCHER = 'Bash|mcp__.*__create_pull_request.*';
const GUARD_TIMEOUT_S = 15;

export interface GuardSpec {
  launch: string;
  /** The branch or tag the launch starts from, and the commit it was at. */
  base: string;
  baseCommit: string;
  /** When the guard stops acting, as an ISO time. */
  expires: string;
}

export function shippedGuard(): string {
  return fs.readFileSync(new URL('../cloud/kharos-guard.mjs', import.meta.url), 'utf8');
}

/** A word for the shell, quoted when it is not plain. */
function word(w: string): string {
  return /^[\w@%+=:,./-]+$/.test(w) ? w : `'${w.replace(/'/g, `'\\''`)}'`;
}

/** On a person's machine the entry exits at once; in a clone whose branch dropped the commit, it does too. */
export function guardCommand(spec: GuardSpec): string {
  const args = ['--launch', spec.launch, '--base', spec.base, '--base-commit', spec.baseCommit, '--expires', spec.expires].map(word).join(' ');
  return `[ "$CLAUDE_CODE_REMOTE" != true ] || [ ! -f "$CLAUDE_PROJECT_DIR/${GUARD_PATH}" ] || node "$CLAUDE_PROJECT_DIR/${GUARD_PATH}" ${args}`;
}

function rec(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function preEntries(settings: Record<string, unknown>): Record<string, unknown>[] {
  if (settings.hooks === undefined) return [];
  const hooks = rec(settings.hooks);
  if (!hooks) throw new SettingsError('"hooks" must be an object');
  const list = hooks.PreToolUse;
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.some((e) => !rec(e))) throw new SettingsError('"hooks.PreToolUse" must be a list of objects');
  return list as Record<string, unknown>[];
}

const mine = (e: Record<string, unknown>) => Array.isArray(e.hooks) && e.hooks.some((h) => String(rec(h)?.command ?? '').includes(GUARD_PATH));

/** Puts the entry in, in place of one that an earlier launch's commit may have left on the branch. */
function withGuardEntry(settings: Record<string, unknown>, spec: GuardSpec): Record<string, unknown> {
  const entry = { matcher: GUARD_MATCHER, hooks: [{ type: 'command', command: guardCommand(spec), timeout: GUARD_TIMEOUT_S }] };
  return { ...settings, hooks: { ...(rec(settings.hooks) ?? {}), PreToolUse: [...preEntries(settings).filter((e) => !mine(e)), entry] } };
}

/** Throws SettingsError when kharos could not add the guard's entry to these settings. */
export function assertGuardable(settings: string | null): void {
  preEntries(parseSettings(settings));
}

/** The files the guard adds. `settings` is the file as the launch leaves it so far; throws SettingsError when kharos cannot edit it. */
export function planGuard(settings: string | null, spec: GuardSpec): FileChange[] {
  return [
    { path: SETTINGS_PATH, before: settings, after: renderSettings(withGuardEntry(parseSettings(settings), spec), settings) },
    { path: GUARD_PATH, before: null, after: shippedGuard() },
  ];
}
