// The Claude accounts of this machine's home directory, found for /kharos:setup to offer. A folder is a
// Claude Code configuration folder by what it holds (Claude Code's configuration file, which holds its login),
// never by its name, and only the direct children of the home directory are looked at. Only such a folder is
// asked who is logged in, with the person's own `claude auth status`: asked in any other folder, it would
// create its configuration there. The identity comes only from that answer; nothing reads a login, a token,
// a credential file or the keychain. Nothing is declared until the person confirms the names, and a
// declaration is never replaced.

import fs from 'node:fs';
import path from 'node:path';
import { readAuthStatus, type AuthStatus } from './account.ts';
import { CommandError } from './commands.ts';
import { accountEnv, claudeOn, declareMany, dirOf, KHAROS_HOME_REFUSAL, loadDeclared, NAME_RE, NAME_RULE, shellQuote, type Account, type ReadAuth } from './declared.ts';
import { accountsFile, resolvePaths } from './paths.ts';

/** Claude Code's configuration file, in the folder CLAUDE_CONFIG_DIR names; the default account may keep it beside its folder, in the home directory. */
const CONFIG_FILE = '.claude.json';

/** One folder that holds a Claude Code configuration, with the login its `claude auth status` reports. */
export interface FoundFolder {
  /** The absolute folder. */
  folder: string;
  /** CLAUDE_CONFIG_DIR for it; null for the default folder, which is asked with the variable unset. */
  dir: string | null;
  auth: AuthStatus | null;
}

export type EntryState = 'new' | 'declared' | 'logged-out' | 'not-claude-ai';

/** One account, with every folder logged into it, or one folder with no usable login. */
export interface DetectedEntry {
  state: EntryState;
  /** The folder to declare: the default one, else one with kharos files, else the first by name. */
  folder: string;
  /** Other folders logged into the same account. */
  also: string[];
  auth: AuthStatus | null;
  /** For a new account, the name to suggest; for a declared one, the name it is declared under. */
  name: string | null;
}

export interface Detection {
  home: string;
  entries: DetectedEntry[];
}

const isDir = (p: string) => fs.statSync(p, { throwIfNoEntry: false })?.isDirectory() === true;
const isFile = (p: string) => fs.statSync(p, { throwIfNoEntry: false })?.isFile() === true;

/** Whether a folder holds a Claude Code configuration: its configuration file, read by its presence only. */
export function holdsConfig(folder: string, home: string): boolean {
  if (!isDir(folder)) return false;
  if (isFile(path.join(folder, CONFIG_FILE))) return true;
  // With CLAUDE_CONFIG_DIR unset, Claude Code keeps the configuration of the default folder in the home directory.
  return path.resolve(folder) === path.join(home, '.claude') && isFile(path.join(home, CONFIG_FILE));
}

/** The direct children of the home directory that hold a Claude Code configuration, whatever their name; the default folder first. */
export function findConfigFolders(home: string): string[] {
  let names: string[];
  try {
    names = fs.readdirSync(home);
  } catch {
    return [];
  }
  return names
    .map((n) => path.join(home, n))
    .filter((p) => holdsConfig(p, home))
    .sort((a, b) => Number(b === path.join(home, '.claude')) - Number(a === path.join(home, '.claude')) || a.localeCompare(b));
}

/** Two folders are the same account when their logins have the same organization and the same email: the account key kharos already uses. */
function identity(auth: AuthStatus | null): string | null {
  return auth?.loggedIn && auth.authMethod === 'claude.ai' ? auth.account : null;
}

const slug = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .replace(/-+$/, '');

const fit = (base: string, suffix = '') => `${base.slice(0, 24 - suffix.length).replace(/-+$/, '')}${suffix}`;

/** Whether an organization name is the one claude.ai gives a personal account, which says nothing the email does not. */
function personalOrg(org: string): boolean {
  return org.includes('@') || /'s organi[sz]ation$/i.test(org);
}

/**
 * An account name from a login, within the name rules: the organization's name for an organization's account,
 * the part of the email before @ for a personal one, then both, then a number, until it is not one of `taken`.
 */
export function suggestName(auth: Pick<AuthStatus, 'email' | 'orgName'> | null, taken: ReadonlySet<string>): string {
  const email = auth?.email ?? '';
  const [local = '', domain = ''] = email.split('@');
  const org = auth?.orgName && !personalOrg(auth.orgName) ? slug(auth.orgName) : '';
  const person = slug(local);
  const first = org || person || slug(domain.split('.')[0] ?? '') || 'account';
  const second = org && person ? `${org}-${person}` : person && domain ? `${person}-${slug(domain.split('.')[0] ?? '')}` : '';
  for (const c of [first, second].map((x) => fit(x)).filter((x) => NAME_RE.test(x))) if (!taken.has(c)) return c;
  for (let i = 2; ; i++) {
    const c = fit(first, `-${i}`);
    if (NAME_RE.test(c) && !taken.has(c)) return c;
  }
}

export interface DetectDeps {
  readAuth?: ReadAuth;
}

/**
 * The accounts of the home directory's configuration folders, the declared ones marked as such. Only folders
 * that already hold a configuration are asked who is logged in: the found ones, and declared ones that still do.
 */
export function detectAccounts(env: NodeJS.ProcessEnv, deps: DetectDeps = {}): Detection {
  const readAuth = deps.readAuth ?? readAuthStatus;
  const home = resolvePaths(env).home;
  const declared = loadDeclared(env).accounts;
  const ask = (folder: string): FoundFolder => {
    const dir = dirOf(folder, env);
    return { folder, dir, auth: readAuth(accountEnv(env, dir)) };
  };
  const found = findConfigFolders(home).map(ask);
  // A declared folder outside the home directory still says which account is declared already.
  const declaredLogins = new Map<string, Account>();
  for (const a of declared) {
    const here = found.find((f) => f.dir === a.dir);
    const f = here ?? (holdsConfig(a.folder, home) ? ask(a.folder) : null);
    const id = identity(f?.auth ?? null);
    if (id && !declaredLogins.has(id)) declaredLogins.set(id, a);
  }
  const declaredAt = (f: FoundFolder) => declared.find((a) => a.dir === f.dir) ?? null;

  const entries: DetectedEntry[] = [];
  const groups = new Map<string, FoundFolder[]>();
  for (const f of found) {
    const id = identity(f.auth);
    if (id) groups.set(id, [...(groups.get(id) ?? []), f]);
    else if (declaredAt(f)) entries.push({ state: 'declared', folder: f.folder, also: [], auth: f.auth, name: (declaredAt(f) as Account).name });
    else entries.push({ state: f.auth?.loggedIn ? 'not-claude-ai' : 'logged-out', folder: f.folder, also: [], auth: f.auth, name: null });
  }
  const taken = new Set(declared.map((a) => a.name));
  const accounts: DetectedEntry[] = [];
  for (const [id, folders] of groups) {
    const auth = (folders[0] as FoundFolder).auth;
    const already = folders.map(declaredAt).find((a) => a !== null) ?? declaredLogins.get(id) ?? null;
    if (already) {
      const at = folders.find((f) => f.dir === already.dir);
      accounts.push({ state: 'declared', folder: at?.folder ?? already.folder, also: folders.filter((f) => f !== at).map((f) => f.folder), auth, name: already.name });
      continue;
    }
    const candidates = folders.some((f) => !f.folder.includes(',')) ? folders.filter((f) => !f.folder.includes(',')) : folders;
    const withFiles = candidates.find((f) => fs.existsSync(resolvePaths(accountEnv(env, f.dir)).config));
    const chosen = candidates.find((f) => f.dir === null) ?? withFiles ?? (candidates[0] as FoundFolder);
    const name = suggestName(auth, taken);
    taken.add(name);
    accounts.push({ state: 'new', folder: chosen.folder, also: folders.filter((f) => f !== chosen).map((f) => f.folder), auth, name });
  }
  const order: Record<EntryState, number> = { new: 0, declared: 1, 'not-claude-ai': 2, 'logged-out': 3 };
  return { home, entries: [...accounts, ...entries].sort((a, b) => order[a.state] - order[b.state]) };
}

const tilde = (p: string, home: string) => (p === home ? '~' : p.startsWith(home + path.sep) ? `~/${p.slice(home.length + 1)}` : p);

function who(auth: AuthStatus | null): string {
  const org = auth?.orgName ? `, organization ${auth.orgName}` : '';
  return `${auth?.email ?? 'no email shown'}${org}, plan ${auth?.subscriptionType ?? 'unknown'}`;
}

/** What setup shows and asks: each account found, what is new, and how to declare it once the person confirmed it. */
export function formatDetection(d: Detection, env: NodeJS.ProcessEnv): string {
  const t = (p: string) => tilde(p, d.home);
  const also = (e: DetectedEntry) => (e.also.length ? `; also logged in: ${e.also.map(t).join(', ')}` : '');
  const lines = [`Claude Code folders in ${d.home} (its direct children, found by what they hold):`];
  if (d.entries.length === 0) lines.push('  none');
  for (const e of d.entries) {
    if (e.state === 'new') lines.push(`  new account ${e.name}: ${who(e.auth)}; folder ${t(e.folder)}${also(e)}${e.folder.includes(',') ? `; its folder name has a comma, which --declare cannot take: declare it with kharos accounts add ${e.name} ${shellQuote(e.folder)}` : ''}`);
    else if (e.state === 'declared') lines.push(`  declared already as ${e.name}: ${e.auth?.loggedIn ? who(e.auth) : 'no login now'}; folder ${t(e.folder)}${also(e)}`);
    else if (e.state === 'not-claude-ai') lines.push(`  ${t(e.folder)}: logged in with ${e.auth?.authMethod ?? 'an unknown method'}, not a claude.ai account; not declared`);
    else lines.push(`  ${t(e.folder)}: logged out; not declared. To declare it later, log in there first: ${claudeOn(dirOf(e.folder, env))} auth login`);
  }
  const fresh = d.entries.filter((e) => e.state === 'new' && !e.folder.includes(','));
  lines.push('Accounts logged in under no folder here, and folders outside the home directory, are not found: declare them with their folder, kharos accounts add <name> <folder>.');
  if (env.KHAROS_HOME) {
    lines.push(`${KHAROS_HOME_REFUSAL}.`, 'next: none');
    return lines.join('\n');
  }
  if (fresh.length === 0) {
    lines.push(d.entries.some((e) => e.state === 'new') ? 'No new account can be declared with --declare: declare the ones above with kharos accounts add, as shown.' : 'No new account to declare.', 'next: none');
    return lines.join('\n');
  }
  lines.push(
    `Nothing is declared until the person confirms. Each name is a suggestion (${NAME_RULE}); the folder can be any of the folders listed for that account. Declared in ${accountsFile(env)}, which keeps only names and folders.`,
    `To declare what the person confirmed: kharos accounts detect --declare ${shellQuote(fresh.map((e) => `${e.name}=${e.folder}`).join(','))}`,
    'next: ask-accounts',
  );
  return lines.join('\n');
}

/** Parses `name=folder,name=folder`. */
export function parseDeclare(text: string, home: string): Array<{ name: string; folder: string }> {
  const list = text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((pair) => {
      const at = pair.indexOf('=');
      if (at <= 0) throw new CommandError(`--declare takes <name>=<folder> pairs, comma-separated; "${pair}" is not one, and nothing was declared. A folder whose name has a comma is declared with kharos accounts add <name> <folder>`);
      const name = pair.slice(0, at).trim();
      const raw = pair.slice(at + 1).trim();
      const folder = raw === '~' ? home : raw.startsWith('~/') ? path.join(home, raw.slice(2)) : raw;
      if (!path.isAbsolute(folder)) throw new CommandError(`the folder of ${name} must be an absolute path, or start with ~/`);
      return { name, folder: path.resolve(folder) };
    });
  if (list.length === 0) throw new CommandError('--declare names no account: nothing was declared');
  return list;
}

/**
 * Declares the accounts the person confirmed, all or none. Each folder must be one detection finds logged into
 * a claude.ai account that is not declared, and each account is declared once; a declaration is never replaced.
 */
export function declareDetected(env: NodeJS.ProcessEnv, text: string, deps: DetectDeps = {}): string {
  if (env.KHAROS_HOME) throw new CommandError(KHAROS_HOME_REFUSAL);
  const d = detectAccounts(env, deps);
  const list = parseDeclare(text, d.home);
  const t = (p: string) => tilde(p, d.home);
  const used = new Set<DetectedEntry>();
  const names = new Set<string>();
  const out: Array<{ name: string; folder: string; entry: DetectedEntry }> = [];
  for (const { name, folder } of list) {
    if (!NAME_RE.test(name)) throw new CommandError(`"${name}" is not an account name: ${NAME_RULE}; nothing was declared`);
    if (names.has(name)) throw new CommandError(`"${name}" is named twice; nothing was declared`);
    names.add(name);
    const entry = d.entries.find((e) => e.folder === folder || e.also.includes(folder));
    if (!entry) throw new CommandError(`${t(folder)} is not a Claude Code folder found in ${d.home}; nothing was declared. A folder elsewhere is declared with kharos accounts add <name> <folder>`);
    if (entry.state === 'declared') throw new CommandError(`${t(folder)} is logged into an account declared already, as ${entry.name}; nothing was declared, and a declaration is never replaced`);
    if (entry.state === 'logged-out') throw new CommandError(`${t(folder)} is logged out; nothing was declared. Log in there first: ${claudeOn(dirOf(folder, env))} auth login`);
    if (entry.state === 'not-claude-ai') throw new CommandError(`${t(folder)} is not logged in with a claude.ai account; nothing was declared`);
    if (used.has(entry)) throw new CommandError(`${t(folder)} is the same account as another folder of the list; declare one folder for it; nothing was declared`);
    used.add(entry);
    out.push({ name, folder, entry });
  }
  declareMany(env, out);
  return out.map((o) => `declared account ${o.name}: ${o.folder}, ${who(o.entry.auth)}`).join('\n');
}
