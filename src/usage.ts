// How much of each account's plan is used, as `claude -p "/usage"` prints it, the only official surface that
// says it. It is shown and nothing else: no launch reads it to choose an account. The text has no contract
// and the command exits with 0 even with no login, so the login is checked first and a text that does not
// have the week's line exactly as recorded reads as unknown, never as a number.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { claudeBin, parseAuthStatus } from './account.ts';
import { clean } from './body.ts';
import { accountEnv, accountPaths, type Account, type Declared, inUse } from './declared.ts';
import { isObject, readState, writeJsonAtomic } from './fsutil.ts';
import { configDirOf, type Paths } from './paths.ts';
import { ROLE_ENV } from './round.ts';

export interface UsageWindow {
  /** As /usage names it: `session`, `week (all models)`, or a model's week. */
  name: string;
  percent: number;
  resets: string | null;
}

export type Usage = { state: 'read'; windows: UsageWindow[]; at: string } | { state: 'unknown'; why: string };

export const WEEK = 'week (all models)';
const READ_TIMEOUT_MS = 20_000;
/** A read stays good this long, so a list shown again does not start a Claude Code per account. */
export const USAGE_TTL_MS = 5 * 60_000;

/** The windows of a /usage text, or why it cannot be told: the week of all models must be there, once, as a plain percentage. */
export function parseUsage(text: string): { windows: UsageWindow[] } | { why: string } {
  if (/last-known usage/i.test(text)) return { why: 'the service gave only its last-known numbers' };
  const windows = [...text.matchAll(/^Current (session|week \([^()\n]{1,40}\)): (\d{1,3})% used(?: · resets ([^\n]{1,80}))?$/gm)].map((m) => ({
    name: m[1] as string,
    percent: Number(m[2]),
    resets: m[3] ? clean(m[3], 80) : null,
  }));
  if (windows.filter((w) => w.name === WEEK).length !== 1) return { why: '/usage did not show the week in the form kharos knows' };
  return { windows };
}

export type Run = (args: string[], env: NodeJS.ProcessEnv, cwd: string) => Promise<{ stdout: string; error: string | null }>;

const runClaude: Run = (args, env, cwd) =>
  new Promise((resolve) => {
    const child = spawn(claudeBin(env), args, { cwd, env, stdio: ['ignore', 'pipe', 'ignore'], timeout: READ_TIMEOUT_MS, killSignal: 'SIGKILL' });
    let stdout = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => (stdout += d));
    child.on('error', (err) => resolve({ stdout: '', error: err.message }));
    child.on('close', (code, signal) => resolve({ stdout, error: signal ? `no answer within ${READ_TIMEOUT_MS / 1000} s` : code === 0 ? null : `it exited with ${code}` }));
  });

interface Cached {
  account: string;
  at: string;
  windows: UsageWindow[];
}

function cached(paths: Paths, account: string, now: number): Usage | null {
  try {
    const c = readState<Cached>(paths.usage, (v) => isObject(v) && typeof v.account === 'string' && typeof v.at === 'string' && Array.isArray(v.windows), 'a usage read');
    const age = c ? now - Date.parse(c.at) : NaN;
    return c && c.account === account && age >= 0 && age < USAGE_TTL_MS ? { state: 'read', windows: c.windows, at: c.at } : null;
  } catch {
    // it is only a cache
    return null;
  }
}

/** One account's usage, read with its own `claude`; unknown, with why, whenever it cannot be told. */
export async function readUsage(paths: Paths, env: NodeJS.ProcessEnv, now: number, run: Run = runClaude): Promise<Usage> {
  try {
    const childEnv: NodeJS.ProcessEnv = { ...env, [ROLE_ENV]: 'usage' };
    delete childEnv.ANTHROPIC_API_KEY;
    fs.mkdirSync(paths.state, { recursive: true, mode: 0o700 });
    // `auth status` exits with 1 and still answers when there is no login.
    const auth = parseAuthStatus((await run(['auth', 'status'], childEnv, paths.state)).stdout);
    if (!auth.loggedIn || auth.authMethod !== 'claude.ai' || !auth.account) return { state: 'unknown', why: 'no claude.ai login' };
    const before = cached(paths, auth.account, now);
    if (before) return before;
    // No --disable-slash-commands here: /usage is one. The account's settings, and so its hooks, are not loaded.
    const r = await run(['-p', '/usage', '--no-session-persistence', '--setting-sources', '', '--strict-mcp-config'], childEnv, paths.state);
    if (r.error) return { state: 'unknown', why: `/usage could not be read: ${r.error}` };
    const parsed = parseUsage(r.stdout);
    if ('why' in parsed) return { state: 'unknown', why: parsed.why };
    const at = new Date(now).toISOString();
    writeJsonAtomic(paths.usage, { account: auth.account, at, windows: parsed.windows } satisfies Cached);
    return { state: 'read', windows: parsed.windows, at };
  } catch (err) {
    return { state: 'unknown', why: `/usage could not be read: ${err instanceof Error ? err.message : String(err)}` };
  }
}

export interface AccountUsage {
  /** Null for the account in use when it is not one of the declared ones. */
  account: Account | null;
  paths: Paths;
  usage: Usage | null;
}

/** The accounts as a person sees them: the one in use first, declared or not, then the other declared ones. */
export function accountRows(declared: Declared, paths: Paths, env: NodeJS.ProcessEnv): AccountUsage[] {
  const current = inUse(declared, env);
  const others = declared.accounts.filter((a) => a !== current).map((account) => ({ account, paths: accountPaths(env, account), usage: null }));
  return [{ account: current, paths, usage: null }, ...others];
}

/** The usage of each account, read at the same time. */
export async function withUsage(rows: AccountUsage[], env: NodeJS.ProcessEnv, now: number, run?: Run): Promise<AccountUsage[]> {
  return Promise.all(rows.map(async (r) => ({ ...r, usage: await readUsage(r.paths, accountEnv(env, r.account ? r.account.dir : configDirOf(env)), now, run) })));
}

export function week(u: Usage | null): number | null {
  return u?.state === 'read' ? (u.windows.find((w) => w.name === WEEK)?.percent ?? null) : null;
}

/** An account's usage in words: the week first, then the other windows. */
export function usageText(u: Usage): string {
  if (u.state === 'unknown') return `usage unknown (${u.why})`;
  const rest = u.windows.filter((w) => w.name !== WEEK);
  const main = u.windows.find((w) => w.name === WEEK) as UsageWindow;
  return [`week ${main.percent}% used${main.resets ? `, resets ${main.resets}` : ''}`, ...rest.map((w) => `${w.name} ${w.percent}%`)].join('; ');
}

export function accountLabel(a: Account | null): string {
  return a ? a.name : 'the account in use, not declared';
}

/** The share of the week, in percent, from which kharos warns about an account. It only warns. */
export const WARN_AT = 85;

/** A warning about an account near its limit, and nothing more: the account of a launch stays the person's choice. */
export function usageWarning(a: Account | null, u: Usage | null): string | null {
  const used = week(u);
  return used === null || used < WARN_AT ? null : `warning: ${a ? `account ${a.name}` : 'the account in use'} has used ${used}% of its week. kharos only says so: it never changes the account.`;
}

/** The lines a launch shows before it is fired: which account it goes to, why, and how much each account has used. */
export function launchLines(rows: AccountUsage[], target: { account: Account | null; chosen: 'flag' | 'pin' | 'in-use' }): string[] {
  const why = { flag: 'named with --account', pin: 'pinned by the profile', 'in-use': 'the account in use' }[target.chosen];
  const warn = usageWarning(target.account, rows.find((r) => r.account?.name === target.account?.name)?.usage ?? null);
  return [
    `account: ${target.account ? `${target.account.name} (${why})` : accountLabel(null)}`,
    ...rows.map((r) => `account usage: ${accountLabel(r.account)}: ${r.usage ? usageText(r.usage) : 'not read'}`),
    ...(warn ? [`account ${warn}`] : []),
  ];
}
