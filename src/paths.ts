// Where kharos keeps its configuration and state.
// Profiles, environments and sessions belong to one Claude account, so each account gets its own files.
// Claude Code tells accounts apart by CLAUDE_CONFIG_DIR: the default one (~/.claude) keeps the folders
// kharos always used, and any other gets accounts/<key> under them. KHAROS_HOME puts everything under
// one folder of the person's choice, with no scoping.

import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

export interface Paths {
  home: string;
  /** The account these files belong to: the key of a non-default CLAUDE_CONFIG_DIR, or null for the default folders. */
  account: string | null;
  config: string;
  state: string;
  registry: string;
  /** The account logged in, as kharos last read it. */
  login: string;
  intents: string;
  outbox: string;
  /** kharos's journal: every event, one JSON line each, and the marks of its delivery and acknowledgement. */
  events: string;
  repos: string;
  /** The ask rules of each repository's .claude/settings.json, by branch, as the last launch preflight read them. */
  repoRules: string;
  environments: string;
  /** The environments a person confirmed, by account and repository. */
  setups: string;
  bodies: string;
  logs: string;
  /** The kharos permission hook's decisions, as kharos read them from session logs. */
  approvals: string;
  /** What automatic permission preflight applied at each launch. */
  preflight: string;
  /** The person's remembered confirmations about the organization's rules (mirror, unblock), each with the policy fingerprint it holds for. */
  confirmations: string;
  /** The person's answer to each wide rule automatic preflight asked about, by repository: confirmed or declined. */
  ruleDecisions: string;
  /** One lease file per session a follower (`kharos wait`) reads, so only one process reads it at a time. */
  followers: string;
  /** The read rounds open now: the followers due at the same moment share one reader process. */
  rounds: string;
  /** Records that this account's files were taken out of the shared ones, once. */
  migration: string;
  /** The latest kharos release, as the last daily read found it, and when its notice was last shown. */
  release: string;
  /** The version of a kharos installed globally from npm, as npm last answered, kept a day. */
  npm: string;
  /** This account's plan usage, as it was last read; kept a few minutes. */
  usage: string;
  /** The checklist the last `kharos setup` printed, for the kharos mod of Claude Code to draw under that call. */
  shownSetup: string;
  /**
   * The environment declarations /kharos:setup drafts, one folder and one record per repository and launch
   * branch. It is the same for every account, since a draft is about a repository, and its default place is
   * the one the setup skill pre-approves for reading and writing.
   */
  drafts: string;
  /**
   * The cloud environments /kharos:setup saved on this machine, one file per repository, outside every
   * repository. Like accounts.json, it is the same for every account: what a repository's sessions need does not
   * depend on the account that launches them.
   */
  localEnvironments: string;
}

function expand(p: string, home: string): string {
  return p === '~' ? home : p.startsWith('~/') ? path.join(home, p.slice(2)) : p;
}

/** The folder CLAUDE_CONFIG_DIR names explicitly, absolute; null when it is unset. */
export function configDirOf(env: NodeJS.ProcessEnv): string | null {
  return env.CLAUDE_CONFIG_DIR ? path.resolve(expand(env.CLAUDE_CONFIG_DIR, env.HOME || os.homedir())) : null;
}

/** The Claude accounts declared on this machine: one file, outside every account's own. */
export function accountsFile(env: NodeJS.ProcessEnv): string {
  return path.join(bases(env, env.HOME || os.homedir()).configDir, 'accounts.json');
}

/** The key of the Claude account in use: null for the default CLAUDE_CONFIG_DIR, a readable and unique folder name otherwise. */
export function accountKey(env: NodeJS.ProcessEnv): string | null {
  const home = env.HOME || os.homedir();
  const abs = configDirOf(env);
  if (abs === null) return null;
  if (abs === path.join(home, '.claude')) return null;
  const name = path.basename(abs).replace(/^\.+/, '').replace(/[^\w.-]+/g, '-').slice(0, 40) || 'claude';
  return `${name}-${createHash('sha256').update(abs).digest('hex').slice(0, 8)}`;
}

function layout(home: string, account: string | null, configDir: string, state: string, drafts: string, localEnvironments: string): Paths {
  return {
    home,
    account,
    config: path.join(configDir, 'config.json'),
    state,
    registry: path.join(state, 'sessions.json'),
    login: path.join(state, 'login.json'),
    intents: path.join(state, 'intents.json'),
    outbox: path.join(state, 'outbox.json'),
    events: path.join(state, 'events.jsonl'),
    repos: path.join(state, 'repos.json'),
    repoRules: path.join(state, 'repo-rules.json'),
    environments: path.join(state, 'environments.json'),
    setups: path.join(state, 'setups.json'),
    bodies: path.join(state, 'bodies'),
    logs: path.join(state, 'logs'),
    approvals: path.join(state, 'approvals.jsonl'),
    preflight: path.join(state, 'preflight.jsonl'),
    confirmations: path.join(state, 'org-confirmations.json'),
    ruleDecisions: path.join(state, 'rule-decisions.json'),
    followers: path.join(state, 'followers'),
    rounds: path.join(state, 'rounds.json'),
    migration: path.join(state, 'migration.json'),
    release: path.join(state, 'release.json'),
    npm: path.join(state, 'npm.json'),
    usage: path.join(state, 'usage.json'),
    shownSetup: path.join(state, 'setup-shown.json'),
    drafts,
    localEnvironments,
  };
}

function bases(env: NodeJS.ProcessEnv, home: string): { configDir: string; state: string } {
  return {
    configDir: path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'kharos'),
    state: path.join(env.XDG_STATE_HOME || path.join(home, '.local', 'state'), 'kharos'),
  };
}

export function resolvePaths(env: NodeJS.ProcessEnv = process.env): Paths {
  const home = env.HOME || os.homedir();
  if (env.KHAROS_HOME) return layout(home, null, env.KHAROS_HOME, path.join(env.KHAROS_HOME, 'state'), path.join(env.KHAROS_HOME, 'state', 'drafts'), path.join(env.KHAROS_HOME, 'environments'));
  const b = bases(env, home);
  const account = accountKey(env);
  const drafts = path.join(b.state, 'drafts');
  const local = path.join(b.configDir, 'environments');
  if (!account) return layout(home, null, b.configDir, b.state, drafts, local);
  return layout(home, account, path.join(b.configDir, 'accounts', account), path.join(b.state, 'accounts', account), drafts, local);
}

/**
 * The folders every account shared before kharos scoped them, for an account that has files of its own now;
 * null when the paths in use are those folders already, or KHAROS_HOME was chosen.
 */
export function sharedPaths(env: NodeJS.ProcessEnv = process.env): Paths | null {
  const home = env.HOME || os.homedir();
  if (env.KHAROS_HOME || !accountKey(env)) return null;
  const b = bases(env, home);
  return layout(home, null, b.configDir, b.state, path.join(b.state, 'drafts'), path.join(b.configDir, 'environments'));
}
