// The Claude accounts a person declared on this machine: each is a Claude config folder already logged in,
// under a short name. kharos runs the person's own `claude` with that folder as CLAUDE_CONFIG_DIR; it never
// reads, copies or relays a login. A person picks the account of a launch (--account, or a profile's pin);
// kharos never picks one, and a pinned or named account that is not there refuses the launch rather than
// falling back to another. Each account keeps the files of its own it always had (paths.ts), and a session
// records the folder it was launched with, which every later command on it uses.

import fs from 'node:fs';
import path from 'node:path';
import { readAuthStatus, type AuthStatus } from './account.ts';
import { CommandError } from './commands.ts';
import { ConfigError, loadConfig, pickProfile, repoSlug, type Profile } from './config.ts';
import { isObject, readState, withLock, writeJsonAtomic } from './fsutil.ts';
import { LaunchError } from './launch.ts';
import { accountKey, accountsFile, configDirOf, resolvePaths, type Paths } from './paths.ts';
import { findSession, loadRegistry, TERMINAL_STATES, type Session } from './registry.ts';

export interface Account {
  name: string;
  /** The absolute Claude config folder, as declared. */
  folder: string;
  /** What CLAUDE_CONFIG_DIR is set to for this account; null, for the default folder, leaves it unset. */
  dir: string | null;
}

export interface Declared {
  accounts: Account[];
}

interface AccountsFile {
  version: 1;
  accounts: Record<string, { config_dir: string }>;
}

/** Starts with a letter, so a session id that carries the name (k-work-0007) can be told from one that does not. */
export const NAME_RE = /^[a-z][a-z0-9-]{0,23}$/;
export const NAME_RULE = 'up to 24 lowercase letters, digits and hyphens, starting with a letter';

function validFile(v: unknown): boolean {
  return (
    isObject(v) &&
    v.version === 1 &&
    isObject(v.accounts) &&
    Object.entries(v.accounts).every(([name, a]) => NAME_RE.test(name) && isObject(a) && typeof a.config_dir === 'string' && path.isAbsolute(a.config_dir))
  );
}

function loadFile(env: NodeJS.ProcessEnv): AccountsFile {
  const file = accountsFile(env);
  const shape = `a kharos accounts file (version 1; "accounts" by name, ${NAME_RULE}, each with an absolute "config_dir")`;
  return readState<AccountsFile>(file, validFile, shape) ?? { version: 1, accounts: {} };
}

/** The same account with another folder in CLAUDE_CONFIG_DIR: the default folder means the variable unset. */
export function dirOf(folder: string, env: NodeJS.ProcessEnv): string | null {
  return accountKey({ ...env, CLAUDE_CONFIG_DIR: folder }) === null ? null : path.resolve(folder);
}

/** The declared accounts. With KHAROS_HOME, which keeps every account's files in one folder, none can be told apart, so there are none. */
export function loadDeclared(env: NodeJS.ProcessEnv): Declared {
  if (env.KHAROS_HOME) return { accounts: [] };
  const f = loadFile(env);
  return {
    accounts: Object.entries(f.accounts).map(([name, a]) => ({ name, folder: a.config_dir, dir: dirOf(a.config_dir, env) })),
  };
}

/**
 * Variables that name no login and that kharos reads about the Claude Code it runs under. Every other
 * CLAUDE* and ANTHROPIC* variable belongs to the session it came from, and some outrank the login of a folder.
 */
const KEPT = new Set(['CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS']);

/** The environment of a `claude` on the account of `dir`; the environment itself when that is the account in use. */
export function accountEnv(env: NodeJS.ProcessEnv, dir: string | null): NodeJS.ProcessEnv {
  if (configDirOf(env) === dir) return env;
  const out = Object.fromEntries(Object.entries(env).filter(([k]) => !/^(CLAUDE|ANTHROPIC)/.test(k) || KEPT.has(k)));
  if (dir !== null) out.CLAUDE_CONFIG_DIR = dir;
  return out;
}

export function accountPaths(env: NodeJS.ProcessEnv, account: Account): Paths {
  return resolvePaths(accountEnv(env, account.dir));
}

/** The declared account whose folder this process runs with, or null when that one is not declared. */
export function inUse(declared: Declared, env: NodeJS.ProcessEnv): Account | null {
  const dir = configDirOf(env);
  return declared.accounts.find((a) => a.dir === dir) ?? null;
}

/** The declared accounts whose kharos files are not the ones in use, each with its files and environment. */
export function otherAccounts(env: NodeJS.ProcessEnv, paths: Paths): Array<{ account: Account; paths: Paths; env: NodeJS.ProcessEnv }> {
  return loadDeclared(env)
    .accounts.map((account) => ({ account, paths: accountPaths(env, account), env: accountEnv(env, account.dir) }))
    .filter((o) => o.paths.state !== paths.state);
}

/** The text as one shell word. */
export const shellQuote = (text: string): string => `'${text.replaceAll("'", `'\\''`)}'`;

/** How a person starts `claude` on an account. */
export function claudeOn(dir: string | null): string {
  return dir === null ? 'env -u CLAUDE_CONFIG_DIR claude' : `CLAUDE_CONFIG_DIR=${shellQuote(dir)} claude`;
}

export const KHAROS_HOME_REFUSAL = 'KHAROS_HOME is set, which keeps the files of every account in one folder, so accounts cannot be told apart: unset it to use declared accounts';

/** The account of that name; throws, naming the ones there are, when there is none. */
export function accountNamed(declared: Declared, name: string, env: NodeJS.ProcessEnv): Account {
  const found = declared.accounts.find((a) => a.name === name);
  if (found) return found;
  if (env.KHAROS_HOME) throw new CommandError(KHAROS_HOME_REFUSAL);
  const known = declared.accounts.map((a) => a.name).join(', ');
  throw new CommandError(`no account "${name}" is declared on this machine (${known ? `declared: ${known}` : 'none is'}); /kharos:accounts add ${NAME_RE.test(name) ? name : '<name>'} <folder> declares one`);
}

export type ReadAuth = (env: NodeJS.ProcessEnv) => AuthStatus | null;

/** Declares an account, once its folder is there and logged in with claude.ai. */
export function addAccount(env: NodeJS.ProcessEnv, name: string, folder: string, readAuth: ReadAuth = readAuthStatus): string {
  if (env.KHAROS_HOME) throw new CommandError(KHAROS_HOME_REFUSAL);
  if (!NAME_RE.test(name)) throw new CommandError(`"${name}" is not an account name: ${NAME_RULE}`);
  const home = resolvePaths(env).home;
  const expanded = folder === '~' ? home : folder.startsWith('~/') ? path.join(home, folder.slice(2)) : folder;
  if (!path.isAbsolute(expanded)) throw new CommandError('the folder must be an absolute path, or start with ~/');
  const abs = path.resolve(expanded);
  if (!fs.statSync(abs, { throwIfNoEntry: false })?.isDirectory()) throw new CommandError(`${abs} is not a folder: log in there first, with ${claudeOn(dirOf(abs, env))} auth login`);
  const dir = dirOf(abs, env);
  const auth = readAuth(accountEnv(env, dir));
  if (!auth?.loggedIn || auth.authMethod !== 'claude.ai') throw new CommandError(`${abs} has no claude.ai login: log in there first, with ${claudeOn(dir)} auth login`);
  withLock(accountsFile(env), () => {
    const f = loadFile(env);
    if (Object.hasOwn(f.accounts, name)) throw new CommandError(`an account "${name}" is declared already (${f.accounts[name]?.config_dir}); /kharos:accounts remove ${name} takes it out first`);
    const same = Object.entries(f.accounts).find(([, a]) => dirOf(a.config_dir, env) === dir);
    if (same) throw new CommandError(`${abs} is declared already, as "${same[0]}"`);
    f.accounts[name] = { config_dir: abs };
    writeJsonAtomic(accountsFile(env), f);
  });
  return `declared account ${name}: ${abs}${auth.email ? `, ${auth.email}` : ''} (${auth.subscriptionType ?? 'plan unknown'})`;
}

/**
 * Declares several accounts at once, all or none, as the person confirmed them: a name or a folder that is
 * declared already refuses the whole list, so nothing declared is ever replaced. The caller checked each login.
 */
export function declareMany(env: NodeJS.ProcessEnv, list: ReadonlyArray<{ name: string; folder: string }>): void {
  if (env.KHAROS_HOME) throw new CommandError(KHAROS_HOME_REFUSAL);
  withLock(accountsFile(env), () => {
    const f = loadFile(env);
    for (const { name, folder } of list) {
      if (!NAME_RE.test(name)) throw new CommandError(`"${name}" is not an account name: ${NAME_RULE}`);
      if (Object.hasOwn(f.accounts, name)) throw new CommandError(`an account "${name}" is declared already (${f.accounts[name]?.config_dir}); nothing was declared, and a declaration is never replaced`);
      const dir = dirOf(folder, env);
      const same = Object.entries(f.accounts).find(([, a]) => dirOf(a.config_dir, env) === dir);
      if (same) throw new CommandError(`${folder} is declared already, as "${same[0]}"; nothing was declared`);
      f.accounts[name] = { config_dir: path.resolve(folder) };
    }
    writeJsonAtomic(accountsFile(env), f);
  });
}

/** Takes an account out of the declaration; its folder, its login and its kharos files stay as they are. */
export function removeAccount(env: NodeJS.ProcessEnv, name: string): string {
  const account = accountNamed(loadDeclared(env), name, env);
  const open = Object.values(loadRegistry(accountPaths(env, account)).sessions).filter((s) => s.account_name === name && s.step !== 'closed' && s.step !== 'refused' && !TERMINAL_STATES.has(s.state));
  if (open.length) throw new CommandError(`account ${name} has open sessions (${open.map((s) => s.id).join(', ')}), which kharos reaches through its declaration: close them first`);
  withLock(accountsFile(env), () => {
    const f = loadFile(env);
    delete f.accounts[name];
    writeJsonAtomic(accountsFile(env), f);
  });
  return `account ${name} is no longer declared; its folder, its login and its kharos files stay as they are.`;
}

/** Why a launch goes to the account it goes to, always a choice of the person. */
export type Chosen = 'flag' | 'pin' | 'in-use';

export interface LaunchTarget {
  paths: Paths;
  env: NodeJS.ProcessEnv;
  /** The profile to launch with there, as named or as the same repository's on that account; undefined for its default. */
  profile: string | undefined;
  /** Null when no account is declared, and then everything is as if this file did not exist. */
  accounts: { account: Account | null; chosen: Chosen; elsewhere: boolean; declared: Declared } | null;
}

/**
 * Where a launch goes: the account named with --account, else the one its profile pins, else the one in use.
 * Usage plays no part in it, and an account that cannot be found refuses the launch.
 */
export function launchTarget(paths: Paths, env: NodeJS.ProcessEnv, req: { account?: string | undefined; profile?: string | undefined }, readAuth: ReadAuth = readAuthStatus): LaunchTarget {
  const declared = loadDeclared(env);
  let named: Account | null = null;
  try {
    if (req.account !== undefined) named = accountNamed(declared, req.account, env);
  } catch (err) {
    if (err instanceof CommandError) throw new LaunchError([err.message]);
    throw err;
  }
  if (declared.accounts.length === 0) return { paths, env, profile: req.profile, accounts: null };
  const source = profileInUse(paths, env, req.profile, readAuth);
  const pin = source?.profile.launch_account;
  let account = named;
  if (!account && pin !== undefined) {
    account = declared.accounts.find((a) => a.name === pin) ?? null;
    if (!account) throw new LaunchError(pinnedElsewhere(source?.name ?? '', pin, declared));
  }
  const chosen: Chosen = named ? 'flag' : account ? 'pin' : 'in-use';
  if (!account || account.dir === configDirOf(env)) return { paths, env, profile: req.profile, accounts: { account: account ?? inUse(declared, env), chosen, elsewhere: false, declared } };
  const to = accountPaths(env, account);
  const profile = to.state === paths.state ? req.profile : sameRepo(to, account, source, req.profile, named !== null);
  return { paths: to, env: accountEnv(env, account.dir), profile, accounts: { account, chosen, elsewhere: true, declared } };
}

/** What a launch is told when its profile pins an account that is not declared: it never goes to another instead. */
export function pinnedElsewhere(profile: string, pin: string, declared: Declared): string[] {
  const known = declared.accounts.map((a) => a.name).join(', ');
  return [
    `Profile "${profile}" pins account "${pin}", which is not declared on this machine (${known ? `declared: ${known}` : 'none is'}), and kharos never launches on another account instead.`,
    `Declare it with /kharos:accounts add ${pin} <folder>, or take the pin off with /kharos:accounts unpin --profile ${profile}.`,
  ];
}

/** The profile this launch would use on the account in use; null when there is none, and the launch itself says why. */
function profileInUse(paths: Paths, env: NodeJS.ProcessEnv, name: string | undefined, readAuth: ReadAuth): { name: string; profile: Profile } | null {
  const { config, exists } = configFor(paths);
  if (!exists) return null;
  try {
    return pickProfile(config, name, name === undefined ? (readAuth(env)?.account ?? null) : null);
  } catch (err) {
    if (err instanceof ConfigError) return null;
    throw err;
  }
}

/** A configuration that cannot be read may hold a pin, so it refuses the launch. */
function configFor(paths: Paths): ReturnType<typeof loadConfig> {
  try {
    return loadConfig(paths);
  } catch (err) {
    if (err instanceof ConfigError) throw new LaunchError([err.message]);
    throw err;
  }
}

/**
 * The other account's own profile for the repository this launch is for: an environment belongs to one
 * account, so a profile never crosses, and a launch never lands on another repository for a name they share.
 */
function sameRepo(to: Paths, account: Account, source: { name: string; profile: Profile } | null, asked: string | undefined, byFlag: boolean): string | undefined {
  const { config, exists } = configFor(to);
  // Nothing to compare with: the launch checks say what that account lacks.
  if (!exists || !source) return asked;
  const slug = repoSlug(source.profile.repo).toLowerCase();
  const on = (p: Profile | undefined) => p !== undefined && repoSlug(p.repo).toLowerCase() === slug;
  const named = asked === undefined ? undefined : config.profiles[asked];
  if (byFlag && named && !on(named)) {
    throw new LaunchError([`Profile "${asked}" is ${slug} on the account in use and ${repoSlug(named.repo)} on account ${account.name}: name a profile that only one of them has, or launch from account ${account.name}.`]);
  }
  if (on(config.profiles[source.name])) return source.name;
  const mine = Object.keys(config.profiles).filter((n) => on(config.profiles[n]));
  if (mine.length === 1) return mine[0];
  if (config.default_profile && mine.includes(config.default_profile)) return config.default_profile;
  if (mine.length > 1) throw new LaunchError([`Account ${account.name} has ${mine.length} profiles for ${slug}, none named "${source.name}": pass --account ${account.name} --profile with one of ${mine.join(', ')}.`]);
  throw new LaunchError([`Account ${account.name} has no profile for ${slug}, and a cloud environment belongs to one account.`, `Run /kharos:setup ${slug} once on it: start it with ${claudeOn(account.dir)}.`]);
}

export interface Located {
  paths: Paths;
  env: NodeJS.ProcessEnv;
  /** The session as the command names it, without the account. */
  ref: string;
  /** The session runs on another account than the one in use, so this Claude Code's RemoteTrigger cannot reach it. */
  elsewhere: boolean;
  account: Account | null;
  /** Null when no account is declared, or the session is not found. */
  session: Session | null;
}

/**
 * The account that launched a session, whose files and environment every command on it uses. The account in
 * use comes first, then the other declared ones; `<account>/<id>` names one.
 */
export function locate(paths: Paths, env: NodeJS.ProcessEnv, given: string): Located {
  const declared = loadDeclared(env);
  const here: Located = { paths, env, ref: given, elsewhere: false, account: null, session: null };
  if (declared.accounts.length === 0) return here;
  const qualified = /^([a-z][a-z0-9-]*)\/(.+)$/.exec(given);
  const bound = (p: Paths, account: Account | null, s: Session): Located => {
    const dir = s.config_dir !== undefined ? s.config_dir : account && p.state !== paths.state ? account.dir : configDirOf(env);
    return { paths: p, env: accountEnv(env, dir), ref: s.id, elsewhere: dir !== configDirOf(env), account, session: s };
  };
  if (qualified) {
    const account = accountNamed(declared, qualified[1] as string, env);
    const p = accountPaths(env, account);
    const s = findSession(loadRegistry(p), qualified[2] as string);
    if (!s) throw new CommandError(`no session ${qualified[2]} on account ${account.name} (see /kharos:list --all)`);
    return bound(p, account, s);
  }
  const mine = findSession(loadRegistry(paths), given);
  if (mine) return bound(paths, declared.accounts.find((a) => a.name === mine.account_name) ?? inUse(declared, env), mine);
  const found = otherAccounts(env, paths).flatMap((o) => {
    const s = findSession(loadRegistry(o.paths), given);
    return s ? [bound(o.paths, o.account, s)] : [];
  });
  if (found.length > 1) throw new CommandError(`${given} is a session of more than one account: name the one you mean (${found.map((f) => `${f.account?.name}/${f.ref}`).join(', ')})`);
  return found[0] ?? here;
}

/** Ids from before accounts were declared carry no account name, and two accounts may both have one. */
const BARE_RE = /^k-\d{4,}$/;

/** Writes the id of another account's session, in the commands a text names, so that it names that session from here too. */
export function relabel(text: string, at: Pick<Located, 'elsewhere' | 'account' | 'session'>): string {
  const id = at.session?.id;
  if (!at.elsewhere || !at.account || !id || !BARE_RE.test(id)) return text;
  return text.replace(new RegExp(`(?<=(?:/kharos:[a-z]+|kharos [a-z]+)(?: --[a-z-]+)* |session id is )${id}(?![\\w-])`, 'g'), `${at.account.name}/${id}`);
}

/** The same for every id of a text kharos writes about another account, such as its part of the list. */
export function relabelAll(text: string, account: Account): string {
  return text.replace(/(?<![\w/.-])k-\d{4,}(?![\w-])/g, (id) => `${account.name}/${id}`);
}

/** Refuses to act on a session with a login that did not launch it: its folder may hold another account by now. */
export function sameLogin(at: Located, readAuth: ReadAuth = readAuthStatus): void {
  const s = at.session;
  if (!s || (s.config_dir === undefined && !at.elsewhere)) return;
  const auth = readAuth(at.env);
  if (auth?.account === s.account) return;
  const where = at.env.CLAUDE_CONFIG_DIR ? `in ${at.env.CLAUDE_CONFIG_DIR}` : 'in the default Claude folder';
  throw new CommandError(`${s.id} is unchanged: ${auth?.loggedIn ? `the account logged in ${where} now is not the one that launched it` : `there is no login ${where}`}, and kharos never reaches a session through another account. Log in there with the account that launched it.`);
}

/** What to know about a CLAUDE_CONFIG_DIR set explicitly, since it decides which account a launch goes to; null when it is unset. */
export function configDirNote(env: NodeJS.ProcessEnv, declared: Declared): string | null {
  const dir = configDirOf(env);
  if (dir === null) return null;
  if (accountKey(env) === null) {
    return `CLAUDE_CONFIG_DIR is set to ${dir}, the default folder: Claude Code may then use another login than with it unset (on macOS it does), or none. Unset it to use the default account.`;
  }
  const name = declared.accounts.find((a) => a.dir === dir)?.name;
  return `CLAUDE_CONFIG_DIR is set: this Claude Code, and a launch that names no other account, uses the account logged in ${dir}${name ? ` (${name})` : ''}, not the default one.`;
}
