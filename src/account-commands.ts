// What `kharos accounts` prints and changes, and the parts of other commands that show several accounts.

import { CommandError, list } from './commands.ts';
import { loadConfig, pickProfile, saveConfig, ConfigError, type Config } from './config.ts';
import { accountNamed, claudeOn, loadDeclared, otherAccounts, relabelAll, type Account } from './declared.ts';
import { rearmFollowers, health, type Health, type Spawner } from './follow.ts';
import { StateError } from './fsutil.ts';
import { accountsFile, configDirOf, type Paths } from './paths.ts';
import { accountLabel, accountRows, usageText, usageWarning, withUsage, type AccountUsage, type Run } from './usage.ts';

function ownConfig(paths: Paths): Config {
  const { config, exists } = loadConfig(paths);
  if (!exists) throw new CommandError('kharos has no configuration on this account yet: run /kharos:setup first');
  return config;
}

/** The declared accounts with their folders and usage, and the profiles of the account in use that pin one. */
export async function showAccounts(paths: Paths, env: NodeJS.ProcessEnv, now: number, run?: Run): Promise<string> {
  const declared = loadDeclared(env);
  if (declared.accounts.length === 0) {
    const why = env.KHAROS_HOME ? ' (KHAROS_HOME is set, which keeps the files of every account in one folder, so declared accounts are not used)' : '';
    return `no account is declared${why}: every launch goes to the account this Claude Code uses. /kharos:accounts add <name> <folder> declares one that is logged in under its own Claude folder.`;
  }
  const dir = configDirOf(env);
  const lines: string[] = [];
  for (const r of await withUsage(accountRows(declared, paths, env), env, now, run)) {
    const where = r.account ? `${r.account.folder}${r.account.dir === dir ? ' (in use)' : ''}` : (dir ?? 'the default folder');
    lines.push(`${accountLabel(r.account)}  ${where}  ${r.usage ? usageText(r.usage) : ''}`);
    const warn = usageWarning(r.account, r.usage, declared.warnAt);
    if (warn) lines.push(`  ${warn}`);
  }
  try {
    for (const [name, p] of Object.entries(loadConfig(paths).config.profiles)) {
      if (p.launch_account !== undefined) lines.push(`profile ${name} pins account ${p.launch_account}${declared.accounts.some((a) => a.name === p.launch_account) ? '' : ' (not declared: its launches are refused)'}`);
    }
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    lines.push(err.message);
  }
  lines.push(`A launch goes to the account named with --account, else the one its profile pins, else the one in use; kharos never picks one. Declared in ${accountsFile(env)}.`);
  return lines.join('\n');
}

/** Pins a profile's launches to a declared account, or with null takes the pin off. */
export function pinAccount(paths: Paths, env: NodeJS.ProcessEnv, name: string | null, profile: string | undefined): string {
  const account = name === null ? null : accountNamed(loadDeclared(env), name, env);
  const config = ownConfig(paths);
  const picked = pickProfile(config, profile);
  if (account) picked.profile.launch_account = account.name;
  else delete picked.profile.launch_account;
  saveConfig(paths, config);
  return account
    ? `profile ${picked.name} pins account ${account.name}: its launches go there unless --account names another.`
    : `profile ${picked.name} pins no account: its launches go to the account in use unless --account names another.`;
}

export interface ListOptions {
  all: boolean;
  now: number;
  /** Only this account. */
  account?: string | undefined;
  /** Leave the usage unread, so the list reads only local files. */
  noUsage?: boolean;
  run?: Run;
}

/** The sessions of each account under its usage, the account in use first; as a plain list when none is declared. */
export async function listAccounts(paths: Paths, env: NodeJS.ProcessEnv, opts: ListOptions): Promise<string> {
  const declared = loadDeclared(env);
  const only = opts.account === undefined ? null : accountNamed(declared, opts.account, env);
  if (declared.accounts.length === 0) return list(paths, opts);
  const all = accountRows(declared, paths, env);
  const picked = only ? all.filter((r) => r.account?.name === only.name) : all;
  const rows = opts.noUsage ? picked : await withUsage(picked, env, opts.now, opts.run);
  const shown = new Set<string>();
  return rows
    .map((r) => {
      const inUse = r === rows[0] && r.account?.dir === configDirOf(env);
      const head = `account ${r.account?.name ?? '(in use, not declared)'}${inUse ? ' (in use)' : ''}${r.usage ? `: ${usageText(r.usage)}` : ''}`;
      const warn = usageWarning(r.account, r.usage, declared.warnAt);
      const lines = [head, ...(warn ? [warn] : [])];
      if (!shown.has(r.paths.state)) lines.push(sessions(r, paths, opts));
      shown.add(r.paths.state);
      return lines.join('\n');
    })
    .join('\n\n');
}

function sessions(r: AccountUsage, paths: Paths, opts: ListOptions): string {
  const text = list(r.paths, opts);
  // An id from before accounts were declared may also be one of the account in use.
  return r.account && r.paths.state !== paths.state ? relabelAll(text, r.account) : text;
}

/** Whether every open session has a follower, on the account in use and on the declared ones. */
export function healthAll(paths: Paths, env: NodeJS.ProcessEnv, now: number): Health {
  const mine = health(paths, now);
  const bad = overOthers(paths, env, (o) => {
    const h = health(o.paths, now);
    return h.ok ? [] : [relabelAll(h.line, o.account)];
  });
  return { ok: mine.ok && bad.length === 0, line: [...(mine.ok && bad.length ? [] : [mine.line]), ...bad].join('\n') };
}

/** A follower process for each open session of a declared account that no follower reads, as for the account in use. */
export function rearmOthers(paths: Paths, now: number, env: NodeJS.ProcessEnv, spawner?: Spawner): string[] {
  return overOthers(paths, env, (o) => rearmFollowers(o.paths, now, o.env, spawner).lines.map((l) => relabelAll(l, o.account)));
}

/** What `fn` says of each other declared account; one whose files cannot be read says so, and holds up no other. */
function overOthers(paths: Paths, env: NodeJS.ProcessEnv, fn: (o: ReturnType<typeof otherAccounts>[number]) => string[]): string[] {
  const failed = (what: string, err: unknown) => {
    if (err instanceof StateError) return `kharos: ${what} could not be checked (${err.file}: ${err.reason})`;
    throw err;
  };
  let others: ReturnType<typeof otherAccounts>;
  try {
    others = otherAccounts(env, paths);
  } catch (err) {
    return [failed('the declared accounts', err)];
  }
  return others.flatMap((o) => {
    try {
      return fn(o);
    } catch (err) {
      return [failed(`account ${o.account.name}`, err)];
    }
  });
}

/** What a launch that stops on another account's checks adds, since what they ask for is done there. */
export function elsewhereNote(account: Account): string {
  return `These checks are of account ${account.name}: do what they name in a Claude Code of that account (${claudeOn(account.dir)}). Nothing was launched on any other account.`;
}
