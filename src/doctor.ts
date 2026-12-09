// /kharos:doctor: every condition a cloud launch depends on, each with its fix, through official paths only.

import { spawnSync } from 'node:child_process';
import { claudeBin, CLOUD_PLAN_NAMES, CLOUD_PLANS, readAuthStatus, type AuthStatus } from './account.ts';
import { scriptDigest, SETUP_SCRIPT_PATH } from './environment.ts';
import { cannotPush as cannotPushText, pasteTip } from './setup-hook.ts';
import { liveDraft, profileKey, whenLaunchesUse } from './env-pr.ts';
import { draftedInTheWay, effective, loadLocal, localLabel, readOnce, scriptOf, sessionSetupAppliedLocal, shownFile } from './local-env.ts';
import { sha256 } from './body.ts';
import { hookFilesLine, pullRequestFilesReader, type PullRequestFiles } from './pr-files.ts';
import { pullRequestRestReader, realGh, type PullRequestReader } from './forge.ts';
import { DECLARATION_PATH, LEVEL, manualParts, openNeeds, readNeeds, scriptPathOf, type Declaration } from './declaration.ts';
import { ConfigError, loadConfig, otherAccount, repoSlug, retiredKeys, type Config, type Profile } from './config.ts';
import { StateError } from './fsutil.ts';
import type { Paths } from './paths.ts';
import { accountEnv, claudeOn, configDirNote, type Account, type Declared } from './declared.ts';
import { assess, parseSettings, readRules, SETTINGS_PATH, SettingsError } from './settings.ts';
import { hooksBlocked, noCopyText, readManagedPolicy, staleMirror, type ManagedPolicy } from './managed-policy.ts';
import { accountPolicy, loadConfirmation } from './org-confirmations.ts';
import { BROAD_RISK, UNBLOCK_RISK, broadRules, hasHookEntry, hookState, HOOK_RULES_PATH, HOOK_SCRIPT_PATH, ignoredPrefixes, rulesActive } from './permission-hook.ts';
import { readRemoteFile, readRemoteHookFiles, readRemoteSettings, type RemoteHookFiles, type RemoteSettings } from './permissions.ts';
import { activeCount, loadRegistry } from './registry.ts';
import { followerProblems, queueLines, versionNotes } from './commands.ts';
import type { InstalledAt } from './handover.ts';
import { LEASE_STALE_MS } from './lease.ts';
import { describePlan, loadMarker, planMigration } from './accounts.ts';
import { ACCOUNT_AUTO_CAVEAT, autoModeRefusal, readAccountMode } from './account-mode.ts';
import { describeUnblockAll, readUnblockAll, UNBLOCK_ALL_SHOW, UNBLOCK_ALL_SKILL, UNBLOCK_ALL_UNDO, type Part } from './unblock-all.ts';
import { accessFix, loadRepos, readOwnerType, readRemoteHeads, readRepoRole, type OwnerType, type RemoteHeads, type RepoBook, type RepoRole } from './repo.ts';
import { environmentsOf, findSetup, loadEnvironments, loadSetups, type EnvironmentBook, type EnvironmentSetup } from './state.ts';
import { NO_DEFER_ENV } from './defer.ts';
import { compareVersions, manualUpdate, npmUpdate, updateAvailable, updateCommands, type ReleaseView } from './release.ts';
import { PLAIN, renderChecklist, wrap, type Look, type Style } from './render.ts';

/** How a person takes back what unblock all turned on. */
const UNBLOCK_ALL_TAKE_BACK = '`/kharos:permissions off` takes back what unblock all turned on';

/** `info` lines show only with --verbose, so a warning is always something the person can act on. */
export type Level = 'ok' | 'warn' | 'fail' | 'info';

export interface Check {
  level: Level;
  name: string;
  detail: string;
  fix?: string[];
}

/** Which account a cloud session's work shows under on GitHub; kharos cannot read the environment's variables, so it says this instead of checking. */
export const COMMIT_IDENTITY =
  'cloud sessions push with the GitHub credential your Claude account has (the Claude GitHub App or /web-setup), and author commits as Claude <noreply@anthropic.com> unless the cloud environment sets GIT_AUTHOR_NAME, GIT_AUTHOR_EMAIL, GIT_COMMITTER_NAME and GIT_COMMITTER_EMAIL';

/**
 * Why every launch asks for its own approval. Claude Code's RemoteTrigger tool asks before it creates, changes or
 * runs a routine, ignores an allow rule for the whole tool on those calls, and offers no "always allow"; in auto
 * mode its classifier reviews the call instead of a person.
 */
export const LAUNCH_APPROVAL =
  "each launch asks for your approval before its routine is created and run: Claude Code asks on every create and run of a routine, ignores allow rules for the whole RemoteTrigger tool on them, and offers no \"always allow\", so kharos cannot make that approval durable; a headless launch (claude -p) runs only with --permission-mode auto, where Claude Code's classifier reviews each launch instead of you";

export const MIN_CLAUDE = [2, 1, 326] as const;
const PLANS: ReadonlySet<string> = new Set(CLOUD_PLANS);

export interface DoctorDeps {
  claudeVersion: () => string | null;
  auth: () => AuthStatus | null;
  heads: (url: string, revision: string) => RemoteHeads;
  ownerType: (repo: string) => OwnerType;
  /** The repository's .claude/settings.json on the branch a session starts on. */
  settings: (repo: string, revision: string) => RemoteSettings;
  /** The kharos permission hook's files on that branch. */
  hookFiles: (repo: string, revision: string) => RemoteHookFiles;
  /** The local copy of the organization's managed settings. */
  managedPolicy: () => ManagedPolicy;
  /** The setup script the repository ships for its cloud environment, at its declared or conventional path. */
  setupScript: (repo: string, revision: string, file: string) => RemoteSettings;
  /** The repository's .kharos/environment.json on that branch; without this, there is none. */
  declaration?: (repo: string, revision: string) => RemoteSettings;
  /** What the person's own GitHub login may do on the repository; null when gh cannot tell. */
  repoRole: (repo: string) => RepoRole;
  /** The login of another declared account, in its own environment; `claude auth status` by default. */
  authIn?: (env: NodeJS.ProcessEnv) => AuthStatus | null;
  /** Where a pull request stands, through the person's gh; without this, its state counts as not checked. */
  pullRequest?: PullRequestReader;
  /** The kharos hook files a pull request carries, through the person's gh; without this, pull requests are not checked for them. */
  pullRequestFiles?: PullRequestFiles;
}

export function realDeps(env: NodeJS.ProcessEnv): DoctorDeps {
  return {
    claudeVersion: () => {
      const r = spawnSync(claudeBin(env), ['--version'], { encoding: 'utf8', timeout: 15_000, env });
      return r.error || r.status !== 0 ? null : r.stdout.trim();
    },
    auth: () => readAuthStatus(env),
    heads: (u, rev) => readRemoteHeads(u, rev, env),
    ownerType: (repo) => readOwnerType(repo, env),
    settings: (repo, rev) => readRemoteSettings(repo, rev, env),
    hookFiles: (repo, rev) => readRemoteHookFiles(repo, rev, env),
    managedPolicy: () => readManagedPolicy(env),
    setupScript: (repo, rev, file) => readRemoteFile(repo, rev, file, env),
    declaration: (repo, rev) => readRemoteFile(repo, rev, DECLARATION_PATH, env),
    repoRole: (repo) => readRepoRole(repo, env),
    authIn: (other) => readAuthStatus(other),
    pullRequest: pullRequestRestReader(realGh(env)),
    pullRequestFiles: pullRequestFilesReader(realGh(env)),
  };
}

export function versionAtLeast(text: string, min: readonly number[]): boolean | null {
  const m = text.match(/(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  const v = [Number(m[1]), Number(m[2]), Number(m[3])];
  for (let i = 0; i < 3; i++) {
    if ((v[i] as number) !== (min[i] as number)) return (v[i] as number) > (min[i] as number);
  }
  return true;
}

export interface DoctorOptions {
  profile?: string;
  /** The folders every account shared, when this account has files of its own (see paths.ts). */
  shared?: Paths | null;
  /** The session that ran the check has no RemoteTrigger tool. */
  noRemoteTool?: boolean;
  /** kharos's own version against its latest release, read before the checks; absent, it is not checked. */
  release?: ReleaseView;
  /** What is installed for a kharos folder, to compare running followers with; absent, it is read from disk. */
  installed?: InstalledAt;
  /** The accounts declared on this machine, checked too when given. */
  declared?: Declared;
  now: number;
  env: NodeJS.ProcessEnv;
}

type Add = (level: Level, name: string, detail: string, fix?: string[]) => void;

function collector(): { checks: Check[]; add: Add } {
  const checks: Check[] = [];
  return { checks, add: (level, name, detail, fix) => checks.push(fix ? { level, name, detail, fix } : { level, name, detail }) };
}

/** A declared account whose folder holds no claude.ai login cannot launch, be followed or show its usage. */
function checkAccount(a: Account, auth: AuthStatus | null, add: Add): void {
  if (auth?.loggedIn && auth.authMethod === 'claude.ai') add('ok', `account ${a.name}`, `${a.folder}${auth.email ? `, ${auth.email}` : ''}, ${auth.subscriptionType ?? 'plan unknown'}`);
  else add('warn', `account ${a.name}`, `${a.folder} has no claude.ai login, so a launch on it is refused and its usage is unknown`, [`Log in there with \`${claudeOn(a.dir)} auth login\`, or take it out with /kharos:accounts remove ${a.name}.`]);
}

/** The installed kharos against its latest release on GitHub. */
function checkRelease(v: ReleaseView, env: NodeJS.ProcessEnv, add: Add): void {
  if (!v.installed) {
    add('info', 'kharos', 'the installed version could not be read from its package.json');
    return;
  }
  if (!v.latest) add('info', 'kharos', `${v.installed}; the latest release could not be read (${v.error ?? 'no answer'})`);
  else if (updateAvailable(v)) {
    add('warn', 'kharos', `${v.installed} installed; ${v.latest} is the latest release`, [
      v.install.kind === 'plugin' ? 'What changed is listed below, and /kharos:doctor offers to update it.' : `To update it, ${manualUpdate(v.install, v.latest)}.`,
    ]);
  } else add('ok', 'kharos', `${v.installed}, the latest release`);
  const npm = checkCopies(v, env, add) ? null : npmUpdate(v);
  if (npm) add('warn', 'kharos npm', `the kharos command installed from npm is ${v.npm}`, [`Run \`${npm}\` to update it.`]);
}

/**
 * The plugin and the npm command are two copies, updated by different paths; a difference in versions is a
 * warning with the update command of the older.
 * Only an npm command known to be no older than the plugin is said to hand over: an older one may not, and
 * none does while KHAROS_NO_DEFER=1 is set. Returns whether it warned that the npm command is older, which
 * already gives its update command.
 */
function checkCopies(v: ReleaseView, env: NodeJS.ProcessEnv, add: Add): boolean {
  const plugin = v.install.kind === 'plugin' ? { version: v.installed, marketplace: v.install.marketplace } : (v.plugin ?? null);
  const npm = v.install.kind === 'npm' ? v.installed : v.npm;
  if (!plugin?.version || !npm) return false;
  const order = compareVersions(npm, plugin.version);
  const handover = env[NO_DEFER_ENV] === '1' ? `${NO_DEFER_ENV}=1 keeps the npm command from handing over` : null;
  if (order === 0) {
    add('info', 'kharos copies', `the plugin and the npm command are both ${npm}; ${handover ?? 'the npm command hands over to the plugin'}`);
    return false;
  }
  const versions = `the plugin is ${plugin.version} and the npm command is ${npm}`;
  if (order < 0) {
    const target = v.latest && compareVersions(v.latest, plugin.version) > 0 ? v.latest : plugin.version;
    add('warn', 'kharos copies', versions, [`Run \`npm install -g kharos@${target}\` to update the npm command.`]);
    return true;
  }
  const update = updateCommands(plugin.marketplace).map((c) => `\`claude ${c.join(' ')}\``);
  add('warn', 'kharos copies', `${versions}; ${handover ?? 'the npm command hands over to the older plugin'}`, [`Update the plugin with ${update.join(' and ')}, then /reload-plugins.`]);
  return false;
}

/** Claude Code, the login, the plan and the RemoteTrigger tool: what every cloud launch needs first. */
export function accountChecks(opts: Pick<DoctorOptions, 'noRemoteTool' | 'env'>, deps: Pick<DoctorDeps, 'claudeVersion' | 'auth'>, auth: AuthStatus | null = deps.auth()): Check[] {
  const { checks, add } = collector();
  const version = deps.claudeVersion();
  const okVersion = version ? versionAtLeast(version, MIN_CLAUDE) : null;
  if (!version) add('fail', 'claude', 'the claude binary was not found', ['Install Claude Code, or set KHAROS_CLAUDE_BIN to its path.']);
  else if (okVersion === false) add('fail', 'claude', `${version}; kharos needs ${MIN_CLAUDE.join('.')} or newer`, ['Run `claude update`.']);
  else add('ok', 'claude', version);

  if (opts.env.ANTHROPIC_API_KEY) {
    add('fail', 'login', 'ANTHROPIC_API_KEY is set, and it takes precedence over the claude.ai login', ['Unset ANTHROPIC_API_KEY where Claude Code starts, then start it again.']);
  }
  if (!auth || !auth.loggedIn) add('fail', 'login', 'not logged in', ['Run `claude auth login` with a claude.ai account.']);
  else if (auth.authMethod !== 'claude.ai') {
    add('fail', 'login', `logged in with ${auth.authMethod ?? 'an unknown method'}; cloud sessions need a claude.ai login (API keys, Bedrock and Vertex do not work)`, ['Run `claude auth login` with a claude.ai account.']);
  } else {
    add('ok', 'login', auth.email ? `claude.ai, ${auth.email}` : 'claude.ai');
    const plan = auth.subscriptionType ?? 'unknown';
    if (PLANS.has(plan)) {
      const managed = plan === 'team' || plan === 'enterprise';
      add('ok', 'plan', managed ? `${plan}: an owner can turn off cloud sessions or scheduled tasks; then the RemoteTrigger tool does not appear` : plan);
    } else add('warn', 'plan', `subscription "${plan}"; cloud sessions need ${CLOUD_PLAN_NAMES}`);
  }
  if (opts.noRemoteTool) {
    add('fail', 'remote tool', 'this Claude Code session has no RemoteTrigger tool', [
      'Update Claude Code, and log in with claude.ai.',
      'On Team or Enterprise, ask an owner to allow cloud sessions and scheduled tasks for the organization.',
    ]);
  }
  return checks;
}

export function runDoctor(paths: Paths, opts: DoctorOptions, deps: DoctorDeps): Check[] {
  const { checks, add } = collector();
  const auth = deps.auth();
  checks.push(...accountChecks(opts, deps, auth));
  if (opts.release) checkRelease(opts.release, opts.env, add);
  const declared = opts.declared ?? { accounts: [] };
  const dirNote = configDirNote(opts.env, declared);
  if (dirNote) add('warn', 'account folder', dirNote, ['Keep it when that is the account you mean; otherwise unset CLAUDE_CONFIG_DIR and start Claude Code again, or name a declared account with --account.']);
  for (const a of declared.accounts) checkAccount(a, deps.authIn?.(accountEnv(opts.env, a.dir)) ?? null, add);

  let config: Config | null = null;
  try {
    const loaded = loadConfig(paths);
    if (!loaded.exists) {
      add('fail', 'config', `no configuration at ${paths.config}${paths.account ? `, the files of Claude config folder ${paths.account}` : ''}`, ['Run /kharos:setup.']);
      pendingMigration(paths, opts.shared ?? null, auth?.account ?? null, add);
    }
    else config = loaded.config;
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    add('fail', 'config', err.message, ['Fix or move that file, then run /kharos:setup.']);
  }
  if (!config) return checks;
  const state = <T>(name: string, file: string, read: () => T): T | null => {
    try {
      return read();
    } catch (err) {
      const [where, why] = err instanceof StateError ? [err.file, err.reason] : [file, err instanceof Error ? err.message : String(err)];
      add('fail', name, `state could not be read (${where}): ${why}`, ['Repair or move that file.']);
      return null;
    }
  };
  const repos = state('repos', paths.repos, () => loadRepos(paths));
  const envs = state('environments', paths.environments, () => loadEnvironments(paths));
  const setups = state('setups', paths.setups, () => loadSetups(paths));
  const names = opts.profile ? [opts.profile] : Object.keys(config.profiles);
  if (names.length === 0) add('fail', 'profile', 'the configuration has no profile', ['Run /kharos:setup.']);
  add('ok', 'config', `${paths.config} (${Object.keys(config.profiles).length} profile(s), default ${config.default_profile ?? 'none'})${paths.account ? `, the files of Claude config folder ${paths.account}` : ''}`);
  pendingMigration(paths, opts.shared ?? null, auth?.account ?? null, add);
  const retired = retiredKeys(paths);
  if (retired.length) {
    add('warn', 'config', `${retired.join(', ')} ${retired.length === 1 ? 'is' : 'are'} ignored: kharos no longer ends a session at a time, only on a declaration (its KHAROS-DONE, /kharos:close, its pull requests ending, or the platform archiving or removing it)`, [
      `Remove ${retired.length === 1 ? 'it' : 'them'} from ${paths.config}; the next change kharos writes there drops ${retired.length === 1 ? 'it' : 'them'} too.`,
    ]);
  }
  for (const [name, p] of Object.entries(config.profiles)) {
    if (p.launch_account === undefined || !opts.declared || declared.accounts.some((a) => a.name === p.launch_account)) continue;
    add('fail', `profile ${name}`, `pins account "${p.launch_account}", which is not declared on this machine, so its launches are refused`, [`/kharos:accounts add ${p.launch_account} <folder> declares it; /kharos:accounts unpin --profile ${name} takes the pin off.`]);
  }
  const policy = accountPolicy(paths, deps.managedPolicy());
  if (policy.status === 'found' && policy.noCopy) {
    const at = loadConfirmation(paths, 'no-org-settings')?.confirmed_at.slice(0, 10) ?? 'an earlier day';
    add('info', 'managed policy', `no copy of organization managed settings at ${policy.file}; you confirmed on ${at} that this account has none, so kharos reads them as empty (0 ask rules, 0 deny rules), and asks again if a copy appears`);
  } else if (policy.status === 'found') {
    add('info', 'managed policy', `${policy.file}: ${policy.ask.length} ask rule(s), ${policy.deny.length} deny rule(s); bypass mode ${policy.bypassDisabled ? 'disabled by the organization' : 'not disabled'}`);
  } else if (policy.status === 'absent') {
    add('info', 'managed policy', `${noCopyText(policy.file)}; open an interactive Claude Code session with this account to check, and if there is still no copy, \`${UNBLOCK_ALL_SHOW}\` lets you confirm that this account has none`);
  } else add('info', 'managed policy', `${policy.file} cannot be read (${policy.error}); its ask rules, if any, are not checked`);
  const blocked = hooksBlocked(policy);
  if (blocked) add('warn', 'managed hooks only', blocked, ['Cloud sessions wait at every prompt the organization or the repository asks about; ask the organization\'s administrator to narrow the rules instead.']);
  const unblockAll = readUnblockAll(paths, opts.env, policy, config).parts;
  // While automatic unblock is on, the unblock all line below says more than this one would.
  if (config.permission_hook && !unblockAll.some((p) => p.id === 'auto' && p.on)) {
    add('warn', 'permission hook', `permission_hook is on: a repository that has the kharos permission hook answers permission prompts in its cloud sessions with no person asked; see what it allowed with \`kharos permissions approvals\``, [
      `If unblock all turned it on, ${UNBLOCK_ALL_TAKE_BACK}; otherwise set permission_hook to false in ${paths.config}.`,
    ]);
  }
  if (!config.preflight_auto) {
    add('info', 'permission preflight', `automatic preflight is off (the default): /kharos:run lists the prompts a launch is likely to hit, with a narrow rule for each, and applies nothing; \`${UNBLOCK_ALL_SKILL}\` turns it on with the rest of what it frees`);
  } else if (!config.permission_hook) {
    add('warn', 'permission preflight', 'preflight_auto is on, but permission_hook is off, so automatic preflight applies nothing', [`\`${UNBLOCK_ALL_SKILL}\` turns on what is missing, after you confirm once; or set preflight_auto to false in ${paths.config}.`]);
  } else {
    add('info', 'permission preflight', 'automatic preflight is on: each launch writes the allow patterns and prefix rules the preflight suggests to a side branch kharos/<id> and starts there; the branch a profile launches from is never changed, and /kharos:close deletes the side branch', [
      `If unblock all turned it on, ${UNBLOCK_ALL_TAKE_BACK}; otherwise set preflight_auto to false in ${paths.config}.`,
    ]);
  }
  checkUnblockAll(unblockAll, add);
  const account = auth?.account ?? null;
  for (const name of names) {
    const p = config.profiles[name];
    if (!p) {
      add('fail', `profile ${name}`, 'does not exist');
      continue;
    }
    if (otherAccount(p, auth?.account)) {
      // One file serves every account on the machine, and an environment belongs to one account.
      const detail = 'was set up on another Claude account, whose cloud environment this account cannot use';
      if (opts.profile) add('fail', `profile ${name}`, detail, [`Run /kharos:setup ${repoSlug(p.repo)} on this account; it sets up a profile of its own.`]);
      else add('info', `profile ${name}`, `${detail}; not checked here`);
      continue;
    }
    checkProfile(name, p, deps, add, repos ?? {}, config.permission_hook, policy, opts.now);
    checkEnvironment(name, p, deps, add, hooksBlocked(policy) !== null, environmentsOf(envs, account), findSetup(setups ?? {}, account, repoSlug(p.repo), p.revision), paths, account);
  }
  checkAccountMode(opts.env, policy, add);
  add('info', 'commits', COMMIT_IDENTITY, ['Set them on the environment at claude.ai/code: open the environment selector, the settings of the environment, and add one NAME=value line each under Environment variables.']);

  const reg = state('registry', paths.registry, () => loadRegistry(paths));
  if (reg) {
    const hourAgo = opts.now - 3600_000;
    const fires = Object.values(reg.sessions).filter((s) => s.fired_at && Date.parse(s.fired_at) > hourAgo).length;
    add('info', 'limits', `${activeCount(reg)} running of watch.max_open ${config.watch.max_open}; ${fires} fire(s) in the last hour (the service allows about 100 per account per hour, 30 per routine)`);
  }
  if (reg && deps.pullRequestFiles) {
    // The pull requests of sessions still open, at most the last ten recorded: each is one gh call.
    const open = Object.values(reg.sessions).filter((s) => s.step !== 'closed');
    const states = new Map(open.flatMap((s) => Object.entries(s.pr_states ?? {}).map(([url, p]) => [url, p.state] as const)));
    const urls = open.flatMap((s) => s.prs_opened ?? []).slice(-10);
    for (const url of new Set(urls)) {
      const state = states.get(url) ?? 'open';
      const warn = hookFilesLine(deps.pullRequestFiles, url, state);
      if (warn) add('warn', 'pull request files', warn, state === 'closed' ? undefined : [state === 'merged' ? 'Remove those files from the branch the pull request was merged into.' : 'Remove those files from the pull request before merging it.']);
    }
  }
  if (reg) {
    const problems = followerProblems(paths, opts.now);
    for (const line of queueLines(paths, opts.now)) add(/not fired/.test(line) ? 'warn' : 'info', 'queue', line.replace(/^queue: /, ''));
    for (const n of versionNotes(paths, opts.now, opts.installed)) add(n.level, 'kharos processes', n.detail, n.fix ? [n.fix] : undefined);
    for (const p of problems) add('warn', `follower ${p.id}`, `${p.detail} (a follower beats every few seconds; past ${Math.round(LEASE_STALE_MS / 60_000)} min it counts as stale)`, [p.fix]);
  }
  return checks;
}

function checkProfile(
  name: string,
  p: Profile,
  deps: DoctorDeps,
  add: (l: Level, n: string, d: string, f?: string[]) => void,
  repos: RepoBook,
  hookOn: boolean,
  policy: ManagedPolicy,
  now: number,
): void {
  const slug = repoSlug(p.repo);
  const label = `${name}: repo`;
  const heads = deps.heads(p.repo, p.revision);
  if (!heads.readable) {
    add('warn', label, `${slug} could not be read with this machine's git (${heads.error ?? 'unknown error'})`, [
      'The cloud does not use this machine\'s credentials, so this alone does not stop a launch; it only means kharos could not check the branch and the first commit.',
    ]);
  } else if (heads.empty) {
    add('fail', label, `${slug} has no commit; a cloud session cannot start from an empty repository`, [
      `/kharos:setup can add an initial README commit after you agree, or push one yourself.`,
    ]);
  } else if (!heads.hasRevision) {
    add('fail', `${name}: revision`, `"${p.revision}" is not a branch or tag of ${slug}${heads.defaultBranch ? ` (default branch: ${heads.defaultBranch})` : ''}`, [
      `Set "revision" of profile ${name} to an existing branch.`,
    ]);
  } else add('ok', label, `${slug}@${p.revision}`);
  if (!heads.readable || (!heads.empty && heads.hasRevision)) checkPermissions(name, p, deps, add, hookOn, policy, now);

  const access = repos[slug];
  if (access?.access === 'ok') {
    const how = access.reason === CHECKED_BY_CLAUDE_CODE ? 'Claude Code confirmed it' : `a routine for ${slug} was created`;
    add('ok', `${name}: claude access`, `${how} on ${access.checked_at.slice(0, 10)}`);
  } else if (access?.access === 'denied') add('fail', `${name}: claude access`, `the service answered ${access.reason ?? 'access denied'} on ${access.checked_at.slice(0, 10)}`, accessFix(p.repo, deps.ownerType(p.repo)));
  else {
    add('info', `${name}: claude access`, `${ACCESS_UNCHECKED}: the first launch checks it when it creates the routine, which is free and disabled, before any session starts`, [
      'The Claude side needs the Claude GitHub App on the repository (https://github.com/apps/claude), or GitHub connected through /web-setup.',
    ]);
  }

}

/**
 * Whether the profile's environment fits its repository. No official surface lists environments or shows
 * what one holds, so the evidence is what the person confirmed and what the account's routines used.
 */
function checkEnvironment(
  name: string,
  p: Profile,
  deps: DoctorDeps,
  add: (l: Level, n: string, d: string, f?: string[]) => void,
  noHooks: boolean,
  envs: EnvironmentBook | null,
  confirmed: EnvironmentSetup | null,
  paths: Paths,
  account: string | null,
): void {
  const label = `${name}: environment`;
  const slug = repoSlug(p.repo);
  const key = slug.toLowerCase();
  const env = p.environment_name ? `"${p.environment_name}" (${p.environment})` : p.environment;
  const seen = envs?.environments.find((e) => e.id === p.environment);
  const used = seen ? `used by ${seen.routines} routine(s)` : '';
  const known = confirmed && confirmed.environment !== p.environment ? confirmed.environment : envs?.environments.find((e) => e.id !== p.environment && e.repos?.includes(key))?.id;
  const assisted = [
    ...(known ? [`${known} is known for ${slug}: /kharos:setup can point the profile at it.`] : []),
    `/kharos:setup walks you through creating one for ${slug}: it prepares the setup script, the variable names and the network level, then writes the new id into the profile.`,
  ];
  // The environment saved on this machine stands in for a declaration the branch does not have; the branch's own wins.
  const stored = loadLocal(paths, p.repo);
  const chosen = effective(deps.declaration?.(p.repo, p.revision) ?? { status: 'absent' }, stored);
  const saved = chosen.local;
  const needs = readNeeds(chosen.file);
  const declaredBy = saved ? localLabel(p.repo) : `${DECLARATION_PATH} of ${slug}@${p.revision}`;
  const scriptPath = scriptPathOf(needs, SETUP_SCRIPT_PATH);
  // The in-session setup is the profile's own answer; the yes that saved an environment records it there.
  const sessionOn = p.session_setup === true;
  // The in-session setup runs the script by itself, so the environment does not have to; only a declared script, and only where hooks run.
  const branchRead = readOnce((f) => deps.setupScript(p.repo, p.revision, f));
  const blocked = draftedInTheWay(saved, `${slug}@${p.revision}`, (f) => branchRead(f).status === 'found');
  const inSession = sessionOn && needs.status === 'declared' && scriptPath !== null && !noHooks && !blocked;
  const read = once(() => (scriptPath === null ? ({ status: 'absent' } as const) : scriptOf(saved, `${slug}@${p.revision}`, scriptPath, branchRead)));
  checkLocal(name, p, deps, add, stored, chosen, sessionOn && !noHooks, read, paths, blocked, account);
  const shipped = () => {
    if (inSession) return null;
    const found = read();
    return found.status === 'found' ? found.text : null;
  };
  if (needs.status === 'declared') {
    const manual = manualParts(needs.declaration);
    const declared = `${needsLabel(needs.declaration, saved ? localLabel(p.repo) : DECLARATION_PATH)}${inSession ? '; the in-session setup runs the script at each session start unless the environment ran it' : ''}`;
    const open = openNeeds(needs, null, confirmed, p.environment).manual;
    const by = `still manual, on claude.ai/code, where no CLI or API reaches: ${manual.join('; ')}`;
    if (scriptPath !== null && read().status === 'absent') {
      add('warn', `${name}: environment needs`, `${declaredBy} declares the setup script ${scriptPath}, which is not on ${saved ? p.revision : 'that branch'}`, [
        saved ? `Add the script on ${p.revision}, or delete the saved environment (kharos env delete ${slug}) and draft it again with /kharos:setup.` : 'Fix the file, or add the script, on that branch; `kharos env-check` checks both in a checkout.',
      ]);
    } else if (open.length) {
      add('warn', `${name}: environment needs`, `${declared}; ${by}; you have not confirmed that ${env} has ${open.length === 1 ? 'it' : 'them'}`, [
        `Set ${open.length === 1 ? 'it' : 'them'} in the settings of ${env} (\`kharos env-guide --profile ${name}\` prints what goes where), then confirm with /kharos:setup.`,
      ]);
    } else add('ok', `${name}: environment needs`, `${declared}; ${manual.length ? `${by} (you confirmed that ${env} has ${manual.length === 1 ? 'it' : 'them'})` : 'nothing to set by hand'}`);
    if (p.session_setup && scriptPath === null) add('warn', `${name}: in-session setup`, `session_setup is on, but ${declaredBy} declares no setup script, so there is nothing to run`, ['/kharos:env-draft drafts the script, or set session_setup to false in the profile.']);
    else if (p.session_setup && noHooks) add('warn', `${name}: in-session setup`, "session_setup is on, but the organization's managed settings set allowManagedHooksOnly, so Claude Code runs no repository hook", ['Paste the script once instead: /kharos:setup walks you through it.']);
    else if (inSession && scriptPath !== null) {
      // A tip, not a warning: nothing waits on it. Not shown when the environment is known to run this same script.
      const found = read();
      const runsIt = found.status === 'found' && confirmed?.environment === p.environment && confirmed.script_sha256 === scriptDigest(found.text);
      if (found.status === 'found' && !runsIt) add('info', `${name}: in-session setup`, pasteTip(scriptPath, `kharos env-guide --profile ${name} --copy`, env));
    }
  } else if (needs.status === 'invalid') {
    add('warn', `${name}: environment needs`, `${DECLARATION_PATH} of ${slug}@${p.revision}: ${needs.error}`, ['Fix the file on that branch; `kharos env-check` checks it in a checkout.']);
  } else if (p.session_setup && needs.status === 'none') {
    const live = liveDraft(paths, p.repo, p.revision, deps.pullRequest);
    const drafted = live?.pr;
    add(
      'warn',
      `${name}: in-session setup`,
      `session_setup is on, but ${slug}@${p.revision} has no ${DECLARATION_PATH}, so there is no declared script to run${drafted ? `; ${whenLaunchesUse(drafted, p.revision)}${live.checked ? '' : ' (its pull request could not be checked)'}` : ''}`,
      [drafted ? `Merge ${drafted.url}, or launch with --revision ${drafted.branch}.` : '/kharos:setup drafts the environment and keeps it on this machine (or /kharos:env-draft in a checkout), or set session_setup to false in the profile.'],
    );
  }
  if (confirmed?.environment === p.environment) {
    const script = shipped();
    if (openNeeds({ status: 'none' }, script, confirmed, p.environment).script) {
      add('warn', label, `the setup script changed on ${p.revision}; paste it again`, [
        `Copy the new script with \`kharos env-guide --profile ${name} --copy\` and paste it into the "Setup script" of ${env} on claude.ai/code.`,
        'Then confirm it with /kharos:setup.',
      ]);
    } else add('ok', label, `${env} (you confirmed it for ${slug}@${p.revision} on ${confirmed.confirmed_at.slice(0, 10)}${used ? `; ${used}` : ''})`);
  } else if (seen || p.environment_name) {
    // A repository that ships a setup script needs an environment that runs it, which neither routines on others nor a name show.
    const elsewhere = seen ? !!seen.repos && !seen.repos.includes(key) : true;
    if (elsewhere && shipped() !== null) {
      add('warn', label, seen ? `${env} is ${used}, none on ${slug}, which ships ${scriptPath}` : `${env} was picked by name, and ${slug} ships ${scriptPath}, which kharos does not know it runs`, [
        'If this environment runs that script already, say so in /kharos:setup.',
        ...assisted,
      ]);
    } else add('ok', label, seen ? `${env} (${used})` : `${env}, picked by name from your environments in /kharos:setup`);
  } else if (envs && shipped() !== null) {
    add('warn', label, `${env} is not confirmed for ${slug}, which ships ${scriptPath}, and kharos does not know whether the environment runs it`, [
      'If this environment runs that script already, say so in /kharos:setup.',
      ...assisted,
    ]);
  } else if (envs && envs.environments.length > 0) {
    // Only routines show environment ids here, so this says something only when the account has routines.
    add('warn', label, `${p.environment} is not used by any of your routines, was not picked by name, and you have not confirmed it for ${slug}`, [
      'Run /kharos:setup to pick the environment by name from the ones your account has; a missing environment fails the fire without starting a session.',
      ...assisted,
    ]);
  } else add('info', label, `${p.environment} (not compared: no routine of yours uses an environment yet, which is expected on a new account)`);
}

function once<T>(f: () => T): () => T {
  let v: { is: T } | null = null;
  return () => (v ??= { is: f() }).is;
}

/**
 * The environment saved on this machine, for one profile: ignored because the branch declares its own (with the
 * offer to delete it), a file that cannot be used, the repository's script it names changed since it was saved
 * (with the offer to review it), sessions that cannot get it, or in use.
 */
function checkLocal(
  name: string,
  p: Profile,
  deps: DoctorDeps,
  add: (l: Level, n: string, d: string, f?: string[]) => void,
  stored: ReturnType<typeof loadLocal>,
  chosen: ReturnType<typeof effective>,
  carried: boolean,
  read: () => RemoteSettings,
  paths: Paths,
  blocked: ReturnType<typeof draftedInTheWay>,
  account: string | null,
): void {
  const label = `${name}: local environment`;
  const slug = repoSlug(p.repo);
  if (stored.status === 'invalid') {
    add('warn', label, `${shownFile(paths, stored.file)} cannot be used (${stored.error}), so launches of ${slug} go on without it`, [`Delete it with kharos env delete ${slug}, and draft it again with /kharos:setup.`]);
    return;
  }
  if (chosen.ignored) {
    add('warn', label, `${localLabel(p.repo)} (${shownFile(paths, chosen.ignored.file)}) is ignored: ${slug}@${p.revision} has its own ${DECLARATION_PATH}, which wins over it, and launches use that one`, [`Delete the saved one: kharos env delete ${slug} (/kharos:doctor offers it).`]);
    return;
  }
  const saved = chosen.local;
  if (!saved) return;
  const since = (saved.env.reviewed_at ?? saved.env.saved_at).slice(0, 10);
  const script = saved.env.script;
  if (blocked) {
    add('warn', label, `${blocked.reason}, so launches go on without the in-session setup`, [`${blocked.fix.replace(/^d/, 'D')} (/kharos:doctor offers to delete it).`]);
    return;
  }
  const now = script?.from === 'repository' ? read() : null;
  if (script && now?.status === 'found' && sha256(now.text) !== script.sha256) {
    add('warn', label, `the repository's ${script.path} changed on ${p.revision} since you ${saved.env.reviewed_at ? 'last kept it' : 'saved the environment'} on ${since}, and each session runs it as it is now`, [
      `Review it: kharos env review ${slug} --revision ${p.revision} asks whether to keep it, and shows it whole on request (/kharos:doctor offers it).`,
    ]);
    return;
  }
  if (carried && script && deps.repoRole(p.repo) === 'read') {
    add('warn', label, `${localLabel(p.repo)} cannot reach the sessions: ${cannotPushText(slug)}`, [`Ask for push access to ${slug}, or paste the script into the environment (\`kharos env-guide --profile ${name} --copy\`).`]);
    return;
  }
  // Its script reaches the sessions only with the in-session setup on in the profile, which the yes that saved it records.
  if (script && p.session_setup === undefined) {
    add('warn', label, `${localLabel(p.repo)} is not carried by launches of profile ${name}: the in-session setup is not on for this profile yet`, [
      sessionSetupAppliedLocal(saved, profileKey(account, name))
        ? `Turn it on with /kharos:setup --profile ${name} --session-setup on; or paste the script into the environment instead (\`kharos env-guide --profile ${name} --copy\`).`
        : `Run /kharos:setup, which turns it on for this profile, as your yes to save the environment asked; or paste the script into the environment instead (\`kharos env-guide --profile ${name} --copy\`).`,
    ]);
    return;
  }
  if (script && p.session_setup === false) {
    add('ok', label, `${localLabel(p.repo)}, saved on ${saved.env.saved_at.slice(0, 10)} (${shownFile(paths, saved.file)}); launches of profile ${name} do not carry it, since its in-session setup is off ("session_setup": false)`);
    return;
  }
  add('ok', label, `${localLabel(p.repo)}, saved on ${saved.env.saved_at.slice(0, 10)} (${shownFile(paths, saved.file)})${carried && script ? ': each launch carries it on its side branch' : ''}; kharos env share ${slug} shares it with the team`);
}

/** What a declaration asks for, in one line. */
function needsLabel(d: Declaration, from: string = DECLARATION_PATH): string {
  const optional = d.variables.filter((v) => !v.required).map((v) => v.name);
  const required = d.variables.filter((v) => v.required).map((v) => v.name);
  return [
    `${from}: ${d.setup_script ? `setup script ${d.setup_script}` : 'no setup script'}`,
    `network ${LEVEL[d.network.access]}${d.network.hosts.length ? ` (${d.network.hosts.join(', ')})` : ''}`,
    ...(required.length ? [`required variables ${required.join(', ')}`] : []),
    ...(optional.length ? [`optional variables ${optional.join(', ')}`] : []),
  ].join(', ');
}

/** The permission rules of the branch a session starts on, and what in them would hold a session at a prompt. */
function checkPermissions(
  name: string,
  p: Profile,
  deps: DoctorDeps,
  add: (l: Level, n: string, d: string, f?: string[]) => void,
  hookOn: boolean,
  policy: ManagedPolicy,
  now: number,
): void {
  const label = `${name}: permissions`;
  const where = `${repoSlug(p.repo)}@${p.revision}`;
  const fix = [`Change ${SETTINGS_PATH} on ${p.revision} of ${repoSlug(p.repo)}, or let \`${UNBLOCK_ALL_SKILL}\` answer every prompt at each launch, on a side branch, after you confirm once.`];
  const remote = deps.settings(p.repo, p.revision);
  if (remote.status === 'unreadable') {
    add('info', label, `${SETTINGS_PATH} of ${where} could not be read with gh (${remote.error}); a cloud session uses the file on that branch`);
    checkManagedAsk(name, policy, [], hookOn, add);
    return;
  }
  let settings;
  let rules;
  try {
    settings = parseSettings(remote.status === 'found' ? remote.text : null);
    rules = readRules(settings);
  } catch (err) {
    if (!(err instanceof SettingsError)) throw err;
    add('warn', label, `${SETTINGS_PATH} of ${where}: ${err.message}`, ['Fix the file on that branch.']);
    checkManagedAsk(name, policy, [], hookOn, add);
    return;
  }
  const findings = assess(rules);
  const counts = `${rules.allow.length} allow, ${rules.ask.length} ask, ${rules.deny.length} deny`;
  const detail = [`${where}: ${remote.status === 'absent' ? 'no settings file' : counts}`, ...findings.map((f) => f.text)].join('; ');
  const quiet = permissionsQuiet(p, deps.repoRole(p.repo));
  if (!findings.some((f) => f.level === 'warn')) add('ok', label, detail, fix);
  else if (quiet) add('info', label, `${detail} (${quiet})`, fix);
  else add('warn', label, detail, fix);
  const mirrored = checkHook(name, p, settings, deps, add, hookOn, policy, now);
  checkManagedAsk(name, policy, mirrored, hookOn, add);
}

/**
 * One line for everything `kharos permissions unblock-all` frees: all on, partly on with what is missing, or off.
 * On, even in part, it warns, since prompts are then answered with no person asked.
 */
function checkUnblockAll(parts: readonly Part[], add: Add): void {
  const { overall, text } = describeUnblockAll(parts);
  if (overall === 'on') {
    add('warn', 'unblock all', `${text}: every permission prompt in the cloud sessions kharos launches is allowed, of any tool, with no person asked, and every session of this account starts in auto mode`, [
      `Take back what it turned on with \`${UNBLOCK_ALL_UNDO}\`; \`kharos permissions approvals\` lists what the preset allowed.`,
    ]);
  } else if (overall === 'partly') {
    const undo = `\`${UNBLOCK_ALL_UNDO}\` shows how to take back what \`kharos permissions unblock-all on\` turned on`;
    add('warn', 'unblock all', text, [
      parts.every((p) => p.on || p.unavailable) ? `Every part available here is on; ${undo}.` : `\`${UNBLOCK_ALL_SKILL}\` turns on the rest after you confirm once, or ${undo}.`,
    ]);
  } else {
    add('ok', 'unblock all', `${text}; \`${UNBLOCK_ALL_SKILL}\` frees every prompt kharos can free for this account, in one step, after you confirm once`);
  }
}

/** Whether this account starts its sessions in auto mode, where the classifier reviews each launch instead of an approval prompt. */
function checkAccountMode(env: NodeJS.ProcessEnv, policy: ManagedPolicy, add: Add): void {
  const cur = readAccountMode(env);
  if ('error' in cur) {
    add('info', 'launch approval', `${cur.file} cannot be read (${cur.error}); ${LAUNCH_APPROVAL}`);
    return;
  }
  const refusal = autoModeRefusal(policy);
  if (cur.mode === 'auto' && refusal) {
    add('warn', 'launch approval', `${cur.file} starts this account's sessions in auto mode, but ${refusal}, so each launch asks for approval and a headless one is denied`, [
      `Ask the organization's administrator about auto mode; if unblock all turned it on, ${UNBLOCK_ALL_TAKE_BACK}.`,
    ]);
  } else if (cur.mode === 'auto') {
    add('ok', 'launch approval', `this account starts its sessions in auto mode (${cur.file}): Claude Code's classifier reviews each launch, interactive or headless, with no approval prompt, ${ACCOUNT_AUTO_CAVEAT}`);
  } else {
    add('ok', 'launch approval', `this account's sessions start in ${cur.mode ?? 'the default'} mode, so each launch asks for your approval, and a headless one needs \`claude -p --permission-mode auto\`${refusal ? '' : `; \`${UNBLOCK_ALL_SKILL}\` starts it in auto mode, with the rest of what it frees`}`);
  }
}

/** Says when profiles or sessions of this account still sit in the files every account shared; /kharos:setup moves them. */
function pendingMigration(paths: Paths, shared: Paths | null, account: string | null, add: Add): void {
  if (!shared || !account || loadMarker(paths)) return;
  const plan = planMigration(shared, account);
  if (!plan) return;
  add('warn', 'account files', `the kharos files every account shared hold ${describePlan(plan)}`, ["Run /kharos:setup once on this account: it moves them to this account's own files, and asks about the ones it cannot tell."]);
}

/**
 * Why a permissions warning is not the person's to act on, or null when it is: the profile leaves the
 * rules as they are, as /kharos:setup recorded, or the person's GitHub login cannot change the repository's settings.
 * A login gh cannot read stays a warning, since the person may well be able to change the file.
 */
export function permissionsQuiet(p: Profile, role: RepoRole): string | null {
  if (p.permissions === 'as-is') return 'the profile leaves them as they are, as /kharos:setup recorded';
  if (role === 'write' || role === 'read') return `a change to ${SETTINGS_PATH} of ${repoSlug(p.repo)}, which its maintainers decide`;
  return null;
}

/** Whether the branch has the kharos permission hook, and what it answers; returns the organization rules it mirrors. */
function checkHook(
  name: string,
  p: Profile,
  settings: Record<string, unknown>,
  deps: DoctorDeps,
  add: (l: Level, n: string, d: string, f?: string[]) => void,
  hookOn: boolean,
  policy: ManagedPolicy,
  now: number,
): string[] {
  const label = `${name}: permission hook`;
  const where = `${repoSlug(p.repo)}@${p.revision}`;
  let named = false;
  try {
    named = hasHookEntry(settings);
  } catch (err) {
    if (!(err instanceof SettingsError)) throw err;
    add('warn', label, `${SETTINGS_PATH} of ${where}: ${err.message}`);
    return [];
  }
  if (!named) {
    if (hookOn) add('info', label, `${where} has no kharos permission hook, so its cloud sessions still wait at every prompt unless automatic preflight puts it on a side branch`);
    return [];
  }
  const found = deps.hookFiles(p.repo, p.revision);
  if (found.status === 'unreadable') {
    add('info', label, `${where} names the kharos permission hook, but its files could not be read with gh (${found.error})`);
    return [];
  }
  const st = hookState(found.files);
  const problems: string[] = [];
  const parsed = st.rules && !('error' in st.rules) ? st.rules : null;
  // Rules the script makes no decision with: past their launch's expiry, or with none.
  const lapsed = parsed !== null && !rulesActive(parsed, now, st.script);
  if (st.script === 'missing') problems.push('the script is missing, so prompts still wait');
  else if (st.script === 'outdated') problems.push('the script is not the one this kharos ships');
  if (st.rules === null) problems.push(`there is no ${HOOK_RULES_PATH}, so the hook denies every prompt`);
  else if ('error' in st.rules) problems.push(`${HOOK_RULES_PATH}: ${st.rules.error}, so the hook denies every prompt`);
  if (!hookOn && !lapsed) problems.push('permission_hook is off, yet the hook answers prompts in cloud sessions on this branch');
  const rules = parsed;
  const stale = rules && !lapsed ? staleMirror(policy, rules.mirror) : null;
  if (stale) problems.push(stale);
  if (rules?.unblock && !lapsed) problems.push(`the unblock preset is on: ${UNBLOCK_RISK}`);
  const ignored = rules && !lapsed ? ignoredPrefixes(rules) : [];
  if (ignored.length) {
    const who = st.script === 'current' ? 'the hook ignores them' : "the script this kharos puts on each launch's side branch ignores them, but the older copy on this branch does not";
    problems.push(`${ignored.length} prefix rule(s) allow a program with any arguments, which amounts to allowing any command, and ${who}: ${ignored.join(', ')}`);
  }
  // kharos writes the hook only to a side branch; on a branch a profile launches from, it came in by a merge or by hand.
  if (rules?.launch && !lapsed) problems.push(`its rules were written for launch ${rules.launch}, on that launch's side branch, so they likely came in with a merged pull request; remove them`);
  const broad = rules ? broadRules(rules) : [];
  const other = rules?.unblock ? 'any other prompt allowed by the unblock preset' : 'any other prompt denied with the allowed forms';
  const until = rules?.expires && !lapsed ? ` until ${rules.expires}` : '';
  const ended = !rules || !lapsed ? '' : rules.expires ? `; its rules expired at ${rules.expires}, so it answers no prompt any more` : '; its rules file has no expiry, so the script this kharos ships answers no prompt with it';
  const what = rules
    ? `${rules.allow.length} allow pattern(s), ${rules.prefix?.length ? `${rules.prefix.length} prefix rule(s), ` : ''}${rules.mirror.length} mirrored organization ask rule(s), ${other}${broad.length ? `; ${broad.length} broad rule(s), which ${BROAD_RISK}: ${broad.join(', ')}` : ''}${ended}`
    : 'no usable rules';
  add(problems.length ? 'warn' : 'info', label, [`${where} has the kharos permission hook${until}: ${what}`, ...problems].join('; '), [
    `The hook's files are ${SETTINGS_PATH}, ${HOOK_SCRIPT_PATH} and ${HOOK_RULES_PATH} on ${p.revision}: change or remove them there; automatic preflight puts its own copy on each launch's side branch.`,
  ]);
  return rules?.mirror ?? [];
}

/** The organization's ask rules that still stop this profile's cloud sessions at a prompt nobody answers. */
function checkManagedAsk(name: string, policy: ManagedPolicy, mirrored: readonly string[], hookOn: boolean, add: (l: Level, n: string, d: string, f?: string[]) => void): void {
  if (policy.status !== 'found') return;
  const open = hooksBlocked(policy) ? policy.ask : policy.ask.filter((r) => !mirrored.includes(r));
  if (open.length === 0) return;
  const fix = ["Ask the organization's administrator to narrow them; a repository allow rule cannot outrank them."];
  fix.push(`Or \`${UNBLOCK_ALL_SKILL}\` answers them at each launch, on a side branch, when the organization has not disabled bypass mode.`);
  add('warn', `${name}: managed ask rules`, `${open.length} organization ask rule(s) prompt in every cloud session, which has no bypass mode, and the session waits until a person answers: ${open.join(', ')}`, fix);
}

/** The words of a claude access check whose answer is not known yet. */
export const ACCESS_UNCHECKED = 'not checked yet';
/** The reason recorded when Claude Code itself, through /schedule, confirmed Claude's access to a repository. */
export const CHECKED_BY_CLAUDE_CODE = 'checked by Claude Code';

const TONE: Record<Check['level'], Style> = { ok: 'ok', info: 'dim', warn: 'accent', fail: 'bad' };

export function formatChecks(checks: Check[], opts: { verbose?: boolean; look?: Look } = {}): string {
  const shown = opts.verbose ? checks : checks.filter((c) => c.level !== 'info');
  const look = opts.look ?? PLAIN;
  // Each check's text wraps under its own start; a failed one, which blocks a launch, carries the bar.
  const lines = renderChecklist(
    shown.map((c) => ({ mark: '', state: c.level, tone: TONE[c.level], text: `${c.name}: ${c.detail}`, more: c.fix && c.level !== 'ok' ? c.fix : [], bar: c.level === 'fail' })),
    look,
  );
  // The closing sentences wrap within the same width, since the output is shown as it is.
  const say = (text: string) => lines.push(...wrap(text, look.width));
  const fails = checks.filter((c) => c.level === 'fail').length;
  const warns = checks.filter((c) => c.level === 'warn').length;
  if (fails) {
    say(`${fails} problem(s) to fix before launching.`);
    return lines.join('\n');
  }
  const unchecked = checks.filter((c) => c.name.endsWith(': claude access') && c.detail.startsWith(ACCESS_UNCHECKED)).map((c) => c.name.replace(/: claude access$/, ''));
  const ready = warns ? `Ready to launch, with ${warns} warning(s)` : 'Ready to launch';
  say(
    unchecked.length
      ? `${ready}; Claude's GitHub access is not confirmed yet for ${unchecked.join(', ')}: the first launch checks it before any session starts, at no cost.`
      : `${ready}.`,
  );
  const hidden = checks.length - shown.length;
  if (hidden) say(`${hidden} more line(s) of information with --verbose.`);
  return lines.join('\n');
}
