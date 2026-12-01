// The configuration file: launch profiles, the thresholds of the classifier and the cap on open sessions, and outputs.
// The JSON Schema in schema/config.schema.json describes the same shape for editors; this module is the
// validator that runs, with no dependency.

import fs from 'node:fs';
import { writeJsonAtomic } from './fsutil.ts';
import type { Paths } from './paths.ts';

export interface Profile {
  /** One repository per profile: with more than one, the cloud session loads the hooks of none. */
  repo: string;
  revision: string;
  environment: string;
  model: string;
  /** Sent as the routine's allowed_tools. It neither allows nor restricts: prompts come from the repository's .claude/settings.json. */
  allowed_tools: string[];
  /** false sends clear_mcp_connections, so the server does not attach every connector of the account. */
  connectors: boolean;
  /** The environment's name, as the account lists it; /kharos:setup keeps it so people never see the id alone. */
  environment_name?: string;
  /** What the person chose for this profile's permission prompts in /kharos:setup, asked once. */
  permissions?: PermissionChoice;
  /**
   * The Claude account that wrote the profile (the same hash as in the registry, never the login itself).
   * The file is shared by every account on the machine, and an environment belongs to one account.
   */
  account?: string;
  /** The declared account this profile's launches go to, by its name; the person's choice, and absent by default. */
  launch_account?: string;
  /**
   * Opt-in: each launch puts a hook on its side branch that runs the setup script the repository declares in
   * .kharos/environment.json inside the session, when the environment did not run that same script.
   */
  session_setup?: boolean;
}

/**
 * The permission modes /kharos:setup offers, asked once: leave the rules as they are, or unblock all, which
 * setup turns on itself after the person confirms what it frees.
 */
export const PERMISSION_CHOICES = ['as-is', 'unblock-all'] as const;
export type PermissionChoice = (typeof PERMISSION_CHOICES)[number];

/** An older name of a mode, still accepted from profiles and scripts, read as the mode that replaced it. */
const PERMISSION_ALIASES: Readonly<Record<string, PermissionChoice>> = { 'auto-unblock': 'unblock-all' };

/**
 * Modes that earlier versions of setup offered and that are gone. The stored choice only recorded the
 * person's answer, so a profile that holds one still loads, read as as-is; the configuration switches the
 * answer led to stay as they are.
 */
const RETIRED_PERMISSION_CHOICES: ReadonlySet<string> = new Set(['standard', 'hook', 'standard+hook', 'auto-preflight', 'unblock']);

export function isPermissionChoice(v: unknown): v is PermissionChoice {
  return typeof v === 'string' && (PERMISSION_CHOICES as readonly string[]).includes(v);
}

/** The mode a typed name stands for, an older alias read as its mode; null when it names none. */
export function permissionChoice(v: unknown): PermissionChoice | null {
  if (isPermissionChoice(v)) return v;
  return typeof v === 'string' && Object.hasOwn(PERMISSION_ALIASES, v) ? (PERMISSION_ALIASES[v] as PermissionChoice) : null;
}

/** The mode a stored profile holds: also a retired mode, read as as-is. */
function storedPermissionChoice(v: unknown): PermissionChoice | null {
  return typeof v === 'string' && RETIRED_PERMISSION_CHOICES.has(v) ? 'as-is' : permissionChoice(v);
}

/** How kharos reads and judges the sessions it follows, and how many may be open at once. */
export interface WatchConfig {
  /** The model of the headless readers and of a queued launch's fire. */
  model: string;
  provision_min: number;
  silence_min: number;
  silence_severe_min: number;
  loop_failures: number;
  renotify_min: number;
  /**
   * A notice that waits on a person (an open question, an open permission prompt, a turn that stopped with
   * no declaration) is repeated this often while it lasts. It never changes the state.
   */
  remind_min: number;
  /**
   * The most sessions that run at once: a session holds a slot while its turn is open, while it declared that
   * something will wake it, or while a message to it is on its way. One stopped and waiting on a person holds
   * none, so answering several of them at once can run more than this.
   */
  max_open: number;
}

export type EventFilter = string[];

export type OutputConfig =
  | { type: 'notification'; events: EventFilter }
  | { type: 'file'; path: string; events: EventFilter }
  | { type: 'slack'; webhook_env: string; events: EventFilter }
  | { type: 'command'; argv: string[]; timeout_s?: number; events: EventFilter }
  | { type: 'firstmate'; status_file: string; home: string; mode: 'shared' | 'dedicated'; events?: EventFilter };

export interface Config {
  version: 1;
  default_profile: string | null;
  profiles: Record<string, Profile>;
  watch: WatchConfig;
  outputs: OutputConfig[];
  /**
   * Opt-in, off by default: kharos may install a PermissionRequest hook in a repository, which answers
   * permission prompts in cloud sessions, and attributes the hook's decisions in the logs it reads.
   */
  permission_hook: boolean;
  /**
   * Opt-in, off by default, and only while permission_hook is on: at each launch kharos writes the allow
   * patterns and prefix rules the permission preflight suggests to a side branch of its own, kharos/<id>, and the
   * session starts there; the organization's ask rules are also mirrored there while a remembered mirror
   * confirmation matches its managed settings. The branch it launches from is never changed. Off, the
   * preflight only suggests.
   */
  preflight_auto: boolean;
  /**
   * Opt-in, off by default, and only with preflight_auto and a remembered confirmation that matches the
   * organization's managed settings: the side branch of each launch gets the unblock preset, which
   * allows every permission prompt in the cloud session.
   */
  permission_unblock: boolean;
  /**
   * What the person chose in /kharos:setup about starting this account's sessions in auto mode, asked once:
   * "auto" (kharos wrote it to the account's user settings after they approved the diff) or "as-is".
   */
  account_mode?: 'auto' | 'as-is';
  update: UpdateConfig;
}

/** What kharos says about its own new releases. */
export interface UpdateConfig {
  /** On by default: run and list add one line, at most once a day, when a newer kharos release is out. */
  notify: boolean;
}

export const DEFAULT_WATCH: WatchConfig = {
  model: 'haiku',
  provision_min: 15,
  silence_min: 15,
  silence_severe_min: 45,
  loop_failures: 4,
  renotify_min: 60,
  remind_min: 120,
  max_open: 10,
};

/**
 * Keys that earlier versions read and that no rule reads any more: a session ends only on a declaration,
 * never at a time. A configuration that still sets one loads, the doctor says it is ignored, and the next
 * write drops it.
 */
export const RETIRED_WATCH_KEYS: ReadonlySet<string> = new Set(['interval_min', 'quiet_end_min', 'unmarked_end_min']);
export const RETIRED_PROFILE_KEYS: ReadonlySet<string> = new Set(['deadline_min']);

/** The retired keys the configuration file still sets, as `watch.<key>` and `profiles.<name>.<key>`; empty when it cannot be read. */
export function retiredKeys(paths: Paths): string[] {
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(paths.config, 'utf8'));
  } catch {
    return [];
  }
  if (typeof raw !== 'object' || raw === null) return [];
  const o = raw as { watch?: unknown; profiles?: unknown };
  const out: string[] = [];
  if (typeof o.watch === 'object' && o.watch !== null) {
    for (const k of Object.keys(o.watch)) if (RETIRED_WATCH_KEYS.has(k)) out.push(`watch.${k}`);
  }
  if (typeof o.profiles === 'object' && o.profiles !== null) {
    for (const [name, p] of Object.entries(o.profiles)) {
      if (typeof p !== 'object' || p === null) continue;
      for (const k of Object.keys(p)) if (RETIRED_PROFILE_KEYS.has(k)) out.push(`profiles.${name}.${k}`);
    }
  }
  return out;
}

/**
 * What a person weighs when choosing watch.max_open: kharos's own cap, since the service publishes none
 * for concurrent cloud sessions.
 */
export const MAX_OPEN_CHOICES = [10, 5, 20] as const;
export const MAX_OPEN_TRADEOFF =
  'each open session spends plan usage like any other session (ten at once spend ten times); the service publishes no limit on concurrent cloud sessions, and caps runs started by hand at 30 per routine and 100 per account per hour';

/** Whether the configuration file sets watch.max_open itself, rather than taking the default. */
export function maxOpenChosen(paths: Paths): boolean {
  try {
    const raw = JSON.parse(fs.readFileSync(paths.config, 'utf8')) as { watch?: Record<string, unknown> };
    return typeof raw?.watch === 'object' && raw.watch !== null && raw.watch.max_open !== undefined;
  } catch {
    return false;
  }
}

export const DEFAULT_PROFILE_FIELDS = {
  revision: 'main',
  model: 'claude-sonnet-5-5',
  allowed_tools: ['Bash', 'Read', 'Edit', 'Write', 'Grep', 'Glob'],
  connectors: false,
} as const;

export function defaultConfig(): Config {
  return {
    version: 1,
    default_profile: null,
    profiles: {},
    watch: { ...DEFAULT_WATCH },
    outputs: [
      { type: 'notification', events: ['needs_you', 'terminal'] },
      { type: 'file', path: '{state}/events.jsonl', events: ['*'] },
    ],
    permission_hook: false,
    preflight_auto: false,
    permission_unblock: false,
    update: { notify: true },
  };
}

export class ConfigError extends Error {}

const REPO_RE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/;
const ENV_RE = /^env_\w+$/;
const PROFILE_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function isValidProfileName(name: string): boolean {
  return PROFILE_NAME_RE.test(name);
}

export function normalizeRepo(repo: string): string {
  let r = repo.trim().replace(/\.git$/, '').replace(/\/+$/, '');
  const ssh = r.match(/^git@github\.com:([\w.-]+\/[\w.-]+)$/);
  if (ssh) r = `https://github.com/${ssh[1]}`;
  if (/^[\w.-]+\/[\w.-]+$/.test(r)) r = `https://github.com/${r}`;
  return r;
}

export function repoSlug(repo: string): string {
  return normalizeRepo(repo).replace(/^https:\/\/github\.com\//, '');
}

function obj(v: unknown, where: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new ConfigError(`${where} must be an object`);
  return v as Record<string, unknown>;
}

function str(v: unknown, where: string): string {
  if (typeof v !== 'string' || v === '') throw new ConfigError(`${where} must be a non-empty string`);
  return v;
}

function posInt(v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0) throw new ConfigError(`${where} must be a positive integer`);
  return v;
}

function strList(v: unknown, where: string): string[] {
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string' || x === '')) {
    throw new ConfigError(`${where} must be a list of non-empty strings`);
  }
  return v as string[];
}

const KNOWN_PROFILE_KEYS = new Set(['repo', 'revision', 'environment', 'model', 'allowed_tools', 'connectors', 'environment_name', 'permissions', 'account', 'launch_account', 'session_setup']);

export function parseProfile(v: unknown, where: string): Profile {
  const o = obj(v, where);
  for (const k of Object.keys(o)) if (!KNOWN_PROFILE_KEYS.has(k) && !RETIRED_PROFILE_KEYS.has(k)) throw new ConfigError(`${where}.${k} is not a known field`);
  const repo = normalizeRepo(str(o.repo, `${where}.repo`));
  if (!REPO_RE.test(repo)) throw new ConfigError(`${where}.repo must be a GitHub repository (https://github.com/owner/name)`);
  const environment = str(o.environment, `${where}.environment`);
  if (!ENV_RE.test(environment)) throw new ConfigError(`${where}.environment must be a cloud environment id (env_...)`);
  if (o.connectors !== undefined && typeof o.connectors !== 'boolean') throw new ConfigError(`${where}.connectors must be true or false`);
  const permissions = o.permissions === undefined ? undefined : storedPermissionChoice(o.permissions);
  if (permissions === null) throw new ConfigError(`${where}.permissions must be one of ${PERMISSION_CHOICES.join(', ')}`);
  const profile: Profile = {
    repo,
    revision: o.revision === undefined ? DEFAULT_PROFILE_FIELDS.revision : str(o.revision, `${where}.revision`),
    environment,
    model: o.model === undefined ? DEFAULT_PROFILE_FIELDS.model : str(o.model, `${where}.model`),
    allowed_tools: o.allowed_tools === undefined ? [...DEFAULT_PROFILE_FIELDS.allowed_tools] : strList(o.allowed_tools, `${where}.allowed_tools`),
    connectors: o.connectors === undefined ? DEFAULT_PROFILE_FIELDS.connectors : (o.connectors as boolean),
  };
  if (o.environment_name !== undefined) profile.environment_name = str(o.environment_name, `${where}.environment_name`);
  if (permissions !== undefined) profile.permissions = permissions;
  if (o.account !== undefined) profile.account = str(o.account, `${where}.account`);
  if (o.launch_account !== undefined) profile.launch_account = str(o.launch_account, `${where}.launch_account`);
  if (o.session_setup !== undefined) {
    if (typeof o.session_setup !== 'boolean') throw new ConfigError(`${where}.session_setup must be true or false`);
    profile.session_setup = o.session_setup;
  }
  return profile;
}

const OUTPUT_TYPES = ['notification', 'file', 'slack', 'command', 'firstmate'] as const;

export function parseOutput(v: unknown, where: string): OutputConfig {
  const o = obj(v, where);
  const type = str(o.type, `${where}.type`);
  const events = o.events === undefined ? ['*'] : strList(o.events, `${where}.events`);
  switch (type) {
    case 'notification':
      return { type, events };
    case 'file':
      return { type, path: str(o.path, `${where}.path`), events };
    case 'slack': {
      const name = o.webhook_env === undefined ? 'CLAUDE_PLUGIN_OPTION_SLACK_WEBHOOK' : str(o.webhook_env, `${where}.webhook_env`);
      if (!/^[A-Z_][A-Z0-9_]*$/.test(name)) throw new ConfigError(`${where}.webhook_env must name an environment variable; the URL itself never goes in the file`);
      return { type, webhook_env: name, events };
    }
    case 'command': {
      const argv = strList(o.argv, `${where}.argv`);
      if (argv.length === 0) throw new ConfigError(`${where}.argv must not be empty`);
      const out: OutputConfig = { type, argv, events };
      if (o.timeout_s !== undefined) out.timeout_s = posInt(o.timeout_s, `${where}.timeout_s`);
      return out;
    }
    case 'firstmate': {
      const mode = o.mode === undefined ? 'shared' : str(o.mode, `${where}.mode`);
      if (mode !== 'shared' && mode !== 'dedicated') throw new ConfigError(`${where}.mode must be shared or dedicated`);
      return { type, status_file: str(o.status_file, `${where}.status_file`), home: str(o.home, `${where}.home`), mode, events };
    }
    default:
      throw new ConfigError(`${where}.type must be one of ${OUTPUT_TYPES.join(', ')}`);
  }
}

export function parseConfig(v: unknown): Config {
  const o = obj(v, 'config');
  if (o.version !== 1) throw new ConfigError('config.version must be 1');
  const profiles: Record<string, Profile> = {};
  for (const [name, p] of Object.entries(obj(o.profiles ?? {}, 'config.profiles'))) {
    if (!isValidProfileName(name)) throw new ConfigError(`profile name "${name}" must be lowercase letters, digits, dot, dash or underscore`);
    profiles[name] = parseProfile(p, `profiles.${name}`);
  }
  const defaultProfile = o.default_profile === undefined || o.default_profile === null ? null : str(o.default_profile, 'config.default_profile');
  if (defaultProfile !== null && !profiles[defaultProfile]) throw new ConfigError(`default_profile "${defaultProfile}" is not in profiles`);
  const w = obj(o.watch ?? {}, 'config.watch');
  const watch: WatchConfig = { ...DEFAULT_WATCH };
  for (const k of Object.keys(w)) {
    if (RETIRED_WATCH_KEYS.has(k)) continue;
    if (!(k in DEFAULT_WATCH)) throw new ConfigError(`watch.${k} is not a known field`);
    if (k === 'model') watch.model = str(w.model, 'watch.model');
    else (watch as unknown as Record<string, number>)[k] = posInt(w[k], `watch.${k}`);
  }
  if (watch.silence_severe_min <= watch.silence_min) throw new ConfigError('watch.silence_severe_min must be greater than watch.silence_min');
  const outputs = o.outputs === undefined ? defaultConfig().outputs : (() => {
    if (!Array.isArray(o.outputs)) throw new ConfigError('config.outputs must be a list');
    return o.outputs.map((x, i) => parseOutput(x, `outputs[${i}]`));
  })();
  if (o.permission_hook !== undefined && typeof o.permission_hook !== 'boolean') throw new ConfigError('config.permission_hook must be true or false');
  if (o.preflight_auto !== undefined && typeof o.preflight_auto !== 'boolean') throw new ConfigError('config.preflight_auto must be true or false');
  if (o.permission_unblock !== undefined && typeof o.permission_unblock !== 'boolean') throw new ConfigError('config.permission_unblock must be true or false');
  if (o.account_mode !== undefined && o.account_mode !== 'auto' && o.account_mode !== 'as-is') throw new ConfigError('config.account_mode must be auto or as-is');
  const u = obj(o.update ?? {}, 'config.update');
  for (const k of Object.keys(u)) if (k !== 'notify') throw new ConfigError(`update.${k} is not a known field`);
  if (u.notify !== undefined && typeof u.notify !== 'boolean') throw new ConfigError('update.notify must be true or false');
  return {
    version: 1,
    default_profile: defaultProfile,
    profiles,
    watch,
    outputs,
    permission_hook: o.permission_hook === true,
    preflight_auto: o.preflight_auto === true,
    permission_unblock: o.permission_unblock === true,
    ...(o.account_mode !== undefined ? { account_mode: o.account_mode as 'auto' | 'as-is' } : {}),
    update: { notify: u.notify !== false },
  };
}

/** The configuration, or the defaults when there is no file yet. */
export function loadConfig(paths: Paths): { config: Config; exists: boolean } {
  let text: string;
  try {
    text = fs.readFileSync(paths.config, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { config: defaultConfig(), exists: false };
    throw new ConfigError(`${paths.config}: ${(err as Error).message}`);
  }
  try {
    return { config: parseConfig(JSON.parse(text)), exists: true };
  } catch (err) {
    if (err instanceof SyntaxError) throw new ConfigError(`${paths.config}: invalid JSON (${err.message})`);
    if (err instanceof ConfigError) throw new ConfigError(`${paths.config}: ${err.message}`);
    throw err;
  }
}

export function saveConfig(paths: Paths, config: Config): void {
  writeJsonAtomic(paths.config, config, 0o600);
}

/** Whether a profile was written by another Claude account than `account`; a profile with no account is anyone's. */
export function otherAccount(p: Profile, account: string | null | undefined): boolean {
  return !!p.account && !!account && p.account !== account;
}

/**
 * The profile to launch with. With no name, the default profile, unless another account wrote it: then the
 * only profile of this account, since one file serves every account on the machine.
 */
export function pickProfile(config: Config, name: string | undefined, account?: string | null): { name: string; profile: Profile } {
  let chosen = name ?? config.default_profile ?? undefined;
  if (name === undefined && account) {
    const dflt = chosen ? config.profiles[chosen] : undefined;
    if (dflt && otherAccount(dflt, account)) {
      const mine = Object.keys(config.profiles).filter((n) => !otherAccount(config.profiles[n] as Profile, account));
      if (mine.length !== 1) {
        throw new ConfigError(
          `the default profile "${chosen}" was set up on another Claude account, whose cloud environments this account cannot use; ` +
            (mine.length ? `pass --profile (one of this account's: ${mine.join(', ')})` : 'run /kharos:setup <owner/repo> to set up a profile on this account'),
        );
      }
      chosen = mine[0];
    }
  }
  if (!chosen) {
    const names = Object.keys(config.profiles);
    if (names.length === 0) throw new ConfigError('there is no profile yet: run /kharos:setup first');
    throw new ConfigError(`no default profile; pass --profile (one of: ${names.join(', ')})`);
  }
  const profile = config.profiles[chosen];
  if (!profile) throw new ConfigError(`profile "${chosen}" does not exist (known: ${Object.keys(config.profiles).join(', ') || 'none'})`);
  return { name: chosen, profile };
}
