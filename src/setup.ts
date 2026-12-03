// /kharos:setup as one guided flow: everything a launch needs, in the order each depends on the one
// before, with its state and the one action that fixes it. Two facts only Claude Code itself can see, the
// account's cloud environments and whether Claude reaches the repository of the current folder, come from
// the bundled /schedule skill, which lists them when it loads; the setup skill passes that text here.
// Nothing is written until every step is settled, and then only the profile, with unblock all when the
// person confirmed it: kharos never changes the repository's own files. For a branch with no environment
// declaration, setup offers to draft one, shows a summary, and on one yes after that keeps it on this machine
// (env-pr.ts, local-env.ts), where each launch picks it up; a pull request is a separate step, `kharos env share`.

import path from 'node:path';
import { migrate } from './accounts.ts';
import { ACCOUNT_AUTO_CAVEAT, ACCOUNT_AUTO_EFFECT, readAccountMode } from './account-mode.ts';
import { CommandError } from './commands.ts';
import { applyUnblockAll, approveUnblockAll, describeUnblockAll, leftOut, leftOutShort, NO_ORG_SETTINGS_TITLE, preview, readUnblockAll, UNBLOCK_ALL_DOES, UNBLOCK_ALL_SKILL, UNBLOCK_ALL_TRADEOFF, unblockAllPreview, withNoOrgSettings, type Part } from './unblock-all.ts';
import { confirmCall, CUT_NOTICE, type QuestionOption } from './preview.ts';
import { accountPolicy } from './org-confirmations.ts';
import { scriptDigest, SETUP_SCRIPT_PATH } from './environment.ts';
import { DECLARATION_PATH, manualParts, needsDigest, openNeeds, readNeeds, scriptPathOf, type Needs } from './declaration.ts';
import { cannotPush, MANAGED_HOOKS_ONLY, pasteTip, SESSION_SETUP_COST, SESSION_SETUP_DOES, SESSION_SETUP_PREVIEW_COST, SESSION_SETUP_PREVIEW_DOES } from './setup-hook.ts';
import { draftedInTheWay, effective, loadLocal, localLabel, markSessionSetupLocal, readOnce, scriptOf, sessionSetupAppliedLocal } from './local-env.ts';
import type { RemoteSettings } from './permissions.ts';
import { isDraftRevision, liveDraft, markSessionSetupApplied, offerQuestion, prepareCommand, profileKey, sessionSetupApplied, whenLaunchesUse } from './env-pr.ts';
import { hooksBlocked } from './managed-policy.ts';
import { findSetup, loadSetups, recordSetup } from './state.ts';
import { clean } from './body.ts';
import { DEFAULT_WATCH, isPermissionChoice, loadConfig, MAX_OPEN_CHOICES, MAX_OPEN_TRADEOFF, maxOpenChosen, normalizeRepo, otherAccount, PERMISSION_CHOICES, permissionChoice, repoSlug, saveConfig, type Config, type PermissionChoice, type Profile } from './config.ts';
import { activeCount, loadRegistry } from './registry.ts';
import { accountChecks, CHECKED_BY_CLAUDE_CODE, LAUNCH_APPROVAL, runDoctor, type Check, type DoctorDeps } from './doctor.ts';
import { UNBLOCK_RISK } from './permission-hook.ts';
import type { Paths } from './paths.ts';
import { accessFix, loadRepos, recordAccess } from './repo.ts';
import { writeProfile } from './commands.ts';

/** One cloud environment as Claude Code lists it. */
export interface Environment {
  name: string;
  id: string;
  kind: string;
}

/** What the /schedule skill showed: the account's environments, and its notes about GitHub. */
export interface ScheduleView {
  /** Whether the environment list itself was shown; without it, `environments` says nothing about the account. */
  listed: boolean;
  environments: Environment[];
  notes: string[];
}

/** The older format of an environment line: `- Default (id: env_..., kind: anthropic_cloud)`. */
const ENV_LINE = /^-\s+(.+?)\s+\(id:\s*(env_\w+),\s*kind:\s*([\w-]+)\)$/;
const FIELD_START = /^(id|kind|name)\s*:\s*/;
const NEXT_FIELD = /^,\s*(?=(?:id|kind|name)\s*:)/;

/**
 * The newer format of an environment line: `- id: env_..., kind: anthropic_cloud, name: "Default"`.
 * The three fields may come in any order and the name may be quoted (with \" and \\ escapes, so it may hold
 * commas and quotes); anything else on the line, a missing or repeated field, or an id that is not env_..., is no environment.
 */
function fieldsLine(line: string): Environment | null {
  let rest = line.replace(/^-\s+/, '');
  if (rest === line) return null;
  const got: Record<string, string> = {};
  for (;;) {
    const f = FIELD_START.exec(rest);
    if (!f) return null;
    const key = f[1] as string;
    if (key in got) return null;
    rest = rest.slice(f[0].length);
    let value = '';
    const q = rest[0];
    if (q === '"' || q === "'") {
      let i = 1;
      for (; i < rest.length && rest[i] !== q; i++) {
        if (rest[i] === '\\' && i + 1 < rest.length) i++;
        value += rest[i];
      }
      if (rest[i] !== q) return null;
      rest = rest.slice(i + 1).replace(/^\s+/, '');
    } else {
      let end = rest.length;
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === ',' && NEXT_FIELD.test(rest.slice(i))) {
          end = i;
          break;
        }
      }
      value = rest.slice(0, end).trim();
      rest = rest.slice(end);
    }
    got[key] = value;
    if (rest === '') break;
    const n = NEXT_FIELD.exec(rest);
    if (!n) return null;
    rest = rest.slice(n[0].length);
  }
  if (!/^env_\w+$/.test(got.id ?? '') || !/^[\w-]+$/.test(got.kind ?? '') || got.name === undefined) return null;
  return { name: clean(got.name, 100), id: got.id as string, kind: got.kind as string };
}

function environmentLine(line: string): Environment | null {
  const m = ENV_LINE.exec(line);
  if (m) return { name: clean(m[1] as string, 100), id: m[2] as string, kind: m[3] as string };
  return fieldsLine(line);
}

/**
 * Reads the "Available environments" list and the GitHub notes from the text the /schedule skill showed;
 * null when the text holds neither, so an empty paste reads as "not listed", not as "no environments".
 */
export function parseScheduleView(text: string): ScheduleView | null {
  const environments: Environment[] = [];
  const notes: string[] = [];
  let listed = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (/^Available environments:?$/i.test(line)) {
      listed = true;
      continue;
    }
    const env = environmentLine(line);
    if (env) {
      listed = true;
      if (!environments.some((e) => e.id === env.id)) environments.push(env);
      continue;
    }
    if (/github/i.test(line)) notes.push(clean(line.replace(/^[-*\s⚠]+/u, ''), 400));
  }
  return listed || notes.length > 0 ? { listed, environments, notes } : null;
}

export type GitHub =
  | { state: 'connected' }
  | { state: 'not-connected'; note: string }
  | { state: 'no-access'; note: string }
  | { state: 'unverified'; note: string }
  | { state: 'not-checked'; why: string };

const SLUG = '([\\w.-]+/[\\w.-]+?)';
const NO_ACCESS = [new RegExp(`GitHub not connected for ${SLUG}(?=[\\s,.]|$)`, 'i'), new RegExp(`GitHub App not installed on ${SLUG}(?=[\\s,.]|$)`, 'i')];
const UNVERIFIED = new RegExp(`verify GitHub access for ${SLUG}(?=[\\s,.(]|$)`, 'i');

/**
 * Claude's GitHub side, from the notes of the /schedule skill. It checks only the repository of the folder
 * Claude Code runs in, so silence means access only when that is the target; a missing connection is about
 * the account, so it counts for any repository.
 */
export function readGitHub(view: ScheduleView | null, here: string | null, target: string): GitHub {
  if (!view) return { state: 'not-checked', why: 'Claude Code did not list your account (the /schedule skill was not read)' };
  const same = (repo: string | undefined) => !!repo && repo.toLowerCase() === target.toLowerCase();
  for (const note of view.notes) {
    if (/isn't connected to your Claude account|is not connected to your Claude account/i.test(note)) return { state: 'not-connected', note };
  }
  for (const note of view.notes) {
    if (NO_ACCESS.some((re) => same(re.exec(note)?.[1]))) return { state: 'no-access', note };
    if (same(UNVERIFIED.exec(note)?.[1])) return { state: 'unverified', note };
  }
  if (view.environments.length > 0 && same(here ?? undefined)) return { state: 'connected' };
  return {
    state: 'not-checked',
    why: here ? `Claude Code checks only the repository of the current folder (${here})` : 'the current folder is not a checkout of a GitHub repository',
  };
}

export type StepState = 'ok' | 'missing' | 'choose' | 'check' | 'note' | 'waiting';

export interface Step {
  title: string;
  state: StepState;
  detail: string;
  /** What fixes it, as one action; shown for every state but ok. */
  action?: string;
}

/** A permission mode, with what it does, its trade-off, and whether this account can have it. */
export interface PermissionOption {
  id: PermissionChoice;
  title: string;
  does: string;
  tradeoff: string;
  /** null when available; otherwise why not, for this account and organization. */
  unavailable: string | null;
  /** Something the person should know before choosing it, such as a part left out here. */
  note?: string;
  /** The same, short, for the option's preview, whose pages say the rest. */
  previewNote?: string;
}

export interface EnvironmentChoice {
  name: string;
  recommended: boolean;
}

export type Next =
  | { kind: 'person'; step: number; action: string }
  | { kind: 'ask-initial-commit' }
  | { kind: 'ask-adopt'; profiles: string[] }
  | { kind: 'ask-environment'; options: EnvironmentChoice[]; problem?: string }
  /**
   * The repository ships a setup script, or declares what only a person sets: does the picked environment run
   * it, and have them? `script` is null when only the second is open, `manual` empty when only the first is.
   * `session` is there for a declared script: whether it can run inside each session instead, and why not.
   */
  | { kind: 'ask-environment-ready'; environment: string; script: string | null; changed: boolean; manual: string[]; session: { unavailable: string | null } | null }
  /** The launch branch has no environment declaration: whether setup drafts one, and the command a yes runs. */
  | { kind: 'ask-env-draft'; question: string; command: string; session: string | null }
  /** No environment fits: the assisted path of `kharos env-guide`. */
  | { kind: 'env-assist'; action: string }
  | {
      kind: 'ask-permissions';
      options: PermissionOption[];
      /** The modes to offer for the repository; empty when that choice is made already. */
      offer: PermissionChoice[];
      /** How a launch gets past its approval prompt on this account: the classifier in auto mode, otherwise the person. */
      approval: string;
      /** What unblock-all frees and its token, the preview of that option; null when it is not offered. `noOrgSettings` is the token of the same change with the statement that this account has no organization settings, offered while there is no copy of them. */
      unblockAll: { text: string; token: string | null; noOrgSettings: string | null } | null;
    }
  /** How many cloud sessions may be open at once (watch.max_open), asked once per account. */
  | { kind: 'ask-max-open' }
  | { kind: 'ready'; summary: string[] }
  | { kind: 'not-ready'; summary: string[] };

/** The watch.max_open question, asked once per account: the values to offer, recommended first, and the sessions open now. */
export interface MaxOpenQuestion {
  options: number[];
  open: number;
}

export interface SetupResult {
  repo: string;
  profile: string;
  steps: Step[];
  next: Next;
  /** Asked with the question of `next`, or as `next` itself once nothing else is open; null once answered. */
  maxOpen: MaxOpenQuestion | null;
}

export interface SetupInput {
  repo: string;
  profile?: string;
  revision?: string;
  /** What the /schedule skill showed, or null when it was not read. */
  view: ScheduleView | null;
  /** owner/name of the current folder's GitHub origin, where the /schedule skill checked access. */
  here: string | null;
  /** The environment the person picked: its name, its id, or `new` for one still to create. */
  environment?: string;
  /** The permission mode the person picked. */
  permissions?: string;
  /** With permissions unblock-all: the token of what it frees, which the person confirmed. */
  unblockExpect?: string;
  /** With permissions unblock-all and no copy of the organization's settings: the person's statement that this account has none, part of the same confirmation. */
  noOrgSettings?: boolean;
  /** The person said the picked environment is set up for the repository (it runs its setup script). */
  confirmed?: boolean;
  /** Whether the declared setup script runs inside each session, the person's answer to the setup script question. */
  sessionSetup?: boolean;
  /** false: the person said no to drafting the environment declaration, or to saving it; setup goes on as without the offer. */
  envDraft?: boolean;
  /** How many cloud sessions may be open at once, the person's answer to the watch.max_open question. */
  maxOpen?: number;
  /** The folders every account shared, when this account has files of its own. */
  shared: Paths | null;
  /** Profiles of the shared files whose account kharos cannot tell, that the person said are theirs; [] for none. */
  adopt: string[] | null;
  noRemoteTool: boolean;
  now: number;
  env: NodeJS.ProcessEnv;
}

export type SetupDeps = DoctorDeps;

export const TITLES = ['Account and plan', 'GitHub connection', 'Repository access', 'Cloud environment', 'Commit identity', 'Permission prompts', 'Profile'] as const;

export function profileName(repo: string): string {
  const base = (repoSlug(repo).split('/')[1] ?? 'default').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, 64);
  return base || 'default';
}

const NEW_ENVIRONMENT = (slug: string) =>
  `kharos env-guide --repo ${slug} --copy --open prepares what to paste into a new environment (the repository's setup script, the variable names, the network level); create it on https://claude.ai/code, then say so, and setup lists your environments again.`;

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/** The environments to offer, the best fit for the repository first. */
export function rankEnvironments(envs: Environment[], slug: string, config: Config): Environment[] {
  const repoName = norm(slug.split('/')[1] ?? '');
  const usedHere = new Set(Object.values(config.profiles).filter((p) => repoSlug(p.repo).toLowerCase() === slug.toLowerCase()).map((p) => p.environment));
  const score = (e: Environment) =>
    norm(e.name) === repoName ? 0 : repoName && norm(e.name).includes(repoName) ? 1 : usedHere.has(e.id) ? 2 : e.kind === 'anthropic_cloud' && norm(e.name) === 'default' ? 3 : 4;
  return envs.map((e, i) => ({ e, i })).sort((a, b) => score(a.e) - score(b.e) || a.i - b.i).map((x) => x.e);
}

/**
 * The permission modes, unblock all first: it is the recommended one, the answer that makes kharos easier to use,
 * whenever it is available. It is marked unavailable with the reason when this account or organization rules it out.
 * The order is only how the question presents them: nothing is picked or turned on until the person answers.
 */
export function permissionOptions(unblockAll: readonly Part[] | null, noOrgSettings = false): PermissionOption[] {
  return [
    unblockAllOption(unblockAll, noOrgSettings),
    {
      id: 'as-is',
      title: 'Leave the rules as they are',
      does: 'nothing changes; before each launch kharos lists the prompts the session is likely to hit, and tells you when one waits',
      tradeoff: 'a session stops at every ask rule and after repeated classifier blocks, until you answer on its page',
      unavailable: null,
    },
  ];
}

/** Why unblock all is not offered when everything it can turn on is on already. */
const ALREADY_IN_PLACE = 'already in place';

/** Everything kharos can free for this account, in one step: available while any of its parts is, or while the statement that this account has no organization settings would make them available. */
function unblockAllOption(parts: readonly Part[] | null, noOrgSettings: boolean): PermissionOption {
  const out = parts?.filter((p) => p.unavailable && !p.on) ?? [];
  if (noOrgSettings) {
    const option = unblockAllOption(parts, false);
    // Without the statement it would change nothing here: the plain option is not offered, only the option with the statement is.
    if (option.unavailable) {
      return {
        ...option,
        unavailable: `without the statement that this account has no organization settings, it has nothing to change here (${option.unavailable === ALREADY_IN_PLACE ? 'what it can turn on without that statement is on' : option.unavailable})`,
      };
    }
    return {
      ...option,
      note: `${option.note ? `${option.note}; ` : ''}with the statement that this account has no organization settings, it frees all of it`,
      previewNote: `${option.previewNote ? `${option.previewNote}; ` : ''}with the statement of no organization settings, it frees all of it`,
    };
  }
  const option: PermissionOption = {
    id: 'unblock-all',
    title: 'Unblock all (opt-in, for the whole account)',
    does: UNBLOCK_ALL_DOES,
    tradeoff: UNBLOCK_ALL_TRADEOFF,
    unavailable: !parts
      ? null
      : out.length === parts.length
        ? out.map((p) => p.unavailable).join('; ')
        : describeUnblockAll(parts).overall === 'on' || parts.every((p) => p.on || p.unavailable)
          ? ALREADY_IN_PLACE
          : null,
  };
  const note = parts ? leftOut(parts) : null;
  const previewNote = parts ? leftOutShort(parts) : null;
  return note && previewNote ? { ...option, note, previewNote } : option;
}

const CHOICE_TEXT: Record<PermissionChoice, string> = {
  'as-is': 'left as they are; kharos lists likely prompts before each launch and tells you when one waits',
  'unblock-all': "unblock all: the unblock preset on a side branch of each launch, and this account's sessions in auto mode",
};

/** The one next action a permission mode still needs, or null when nothing is left to do. */
function permissionAction(choice: PermissionChoice, unblockAllOn: boolean): string | null {
  return choice === 'unblock-all' && !unblockAllOn ? UNBLOCK_ALL_SKILL : null;
}

/** The modes to offer in the one question, the recommended one first: unblock all whenever it is available, otherwise as-is alone. */
function offer(options: PermissionOption[]): PermissionChoice[] {
  return options.filter((o) => o.unavailable === null).map((o) => o.id);
}

/** Runs the steps in order, writes the profile once they are settled, and says the one next action. */
export function runSetup(paths: Paths, input: SetupInput, deps: SetupDeps): SetupResult {
  const url = normalizeRepo(input.repo);
  const slug = repoSlug(url);
  const auth = deps.auth();
  const account = auth?.account ?? null;
  // Setup is per Claude account: first take this account's profiles and sessions out of the files every account shared.
  const moved = migrate(paths, input.shared, account, input.adopt, input.now);
  const config = loadConfig(paths).config;
  // One file serves every account on the machine; a profile of another account keeps its name, and this one gets its own.
  let name = input.profile ?? profileName(url);
  const taken = config.profiles[name];
  if (taken && otherAccount(taken, account)) {
    if (input.profile !== undefined) throw new SetupError(`profile "${name}" was set up on another Claude account; pick another name with --profile`);
    name = `${name}-${(account as string).replace(/^sha256:/, '').slice(0, 6)}`;
  }
  const existing: Profile | undefined = config.profiles[name];
  const steps: Step[] = [];
  const add = (state: StepState, detail: string, action?: string) => {
    steps.push(action ? { title: TITLES[steps.length] as string, state, detail, action } : { title: TITLES[steps.length] as string, state, detail });
  };

  // 1. Account and plan.
  const login = accountChecks({ noRemoteTool: input.noRemoteTool, env: input.env }, deps, auth);
  const failed = login.find((c) => c.level === 'fail');
  const signedIn = !failed;
  const files = `kharos files of this account: ${path.dirname(paths.config)}`;
  if (failed) add('missing', `${failed.name}: ${failed.detail}`, failed.fix?.join(' '));
  else if (moved.state === 'busy') {
    add(
      'missing',
      `${files}; the files every account on this machine shared hold open sessions of this account that a follower reads right now from those files (${moved.sessions.join(', ')}), so nothing moved: that follower would lose them`,
      'Run /kharos:setup again once they end, or once that follower stops; nothing of this account changes before then.',
    );
  } else if (moved.state === 'ask') {
    add(
      'choose',
      `${files}; the files every account on this machine shared hold profiles whose account kharos cannot tell: ${moved.unknown.join(', ')}`,
      'Say which of them are this account\'s, once; they move to its files, and the others stay for the other accounts.',
    );
  } else {
    const warn = login.find((c) => c.level === 'warn');
    const ok = (n: string) => login.find((c) => c.level === 'ok' && c.name === n)?.detail;
    const plan = ok('plan');
    const parts = [ok('login'), plan ? `${plan.split(':')[0]} plan` : undefined, ok('claude') ? `Claude Code ${ok('claude')?.replace(/\s*\(Claude Code\)$/, '')}` : undefined].filter((x): x is string => !!x);
    const movedNote = moved.state === 'done' ? `; moved from the shared files: ${[moved.profiles.length ? `profile(s) ${moved.profiles.join(', ')}` : '', moved.sessions ? `${moved.sessions} session(s)` : ''].filter(Boolean).join(' and ')}` : '';
    if (warn) add('note', `${parts.join(', ')}; ${warn.detail}; ${files}${movedNote}`);
    else add('ok', `${parts.join(', ')}; ${files}${movedNote}`);
  }

  // 2. GitHub connection of the Claude account.
  const github = signedIn ? readGitHub(input.view, input.here, slug) : null;
  if (!github) add('waiting', 'checked once step 1 is done');
  else if (github.state === 'not-connected') {
    add('missing', github.note, 'Run /web-setup here (it connects the GitHub login of your gh), or connect GitHub at https://claude.ai/connect-github. Then say so, and setup checks again.');
  } else if (github.state === 'connected') add('ok', `connected: Claude Code reached ${slug}`);
  else if (github.state === 'unverified') add('check', github.note, 'Run /kharos:setup again in a few minutes; the first launch also checks it, at no cost.');
  else if (github.state === 'no-access') add('check', `your Claude account does not reach ${slug} yet (step 3)`);
  else add('check', `not confirmed here: ${github.why}`, `The first launch checks it before any session starts, at no cost; to check it now, run /kharos:setup in a checkout of ${slug}.`);

  // 3. The repository, and Claude's access to it.
  let revision = input.revision ?? existing?.revision;
  if (revision === undefined) revision = deps.heads(url, 'HEAD').defaultBranch ?? 'main';
  const heads = deps.heads(url, revision);
  const record = loadRepos(paths)[slug];
  let initialCommit = false;
  if (heads.readable && heads.empty) {
    initialCommit = true;
    add('missing', `${slug} has no commit, and a cloud session cannot start from an empty repository`, 'Setup can create an initial commit with a README.md, after you agree.');
  } else if (heads.readable && !heads.hasRevision) {
    add('missing', `"${revision}" is not a branch or tag of ${slug}${heads.defaultBranch ? ` (default branch: ${heads.defaultBranch})` : ''}`, `Run /kharos:setup ${slug} --revision <an existing branch>.`);
  } else if (github?.state === 'no-access') {
    add('missing', github.note, accessFix(url, deps.ownerType(url)).slice(1, -1).map((l) => l.trim()).join(' ') + ' Then say so, and setup checks again.');
  } else if (github?.state === 'connected') {
    recordAccess(paths, url, 'ok', CHECKED_BY_CLAUDE_CODE, input.now);
    add('ok', `Claude reaches ${slug}@${revision}`);
  } else if (record?.access === 'denied') {
    add('missing', `the service answered ${record.reason ?? 'access denied'} for ${slug} on ${record.checked_at.slice(0, 10)}`, accessFix(url, deps.ownerType(url)).slice(1).map((l) => l.trim()).join(' '));
  } else if (record?.access === 'ok') add('ok', `Claude reaches ${slug}@${revision} (confirmed on ${record.checked_at.slice(0, 10)})`);
  else {
    const local = heads.readable ? `${slug}@${revision} has commits` : `this machine's git could not read ${slug} (${heads.error ?? 'unknown error'}), which the cloud does not need`;
    add('check', `${local}; Claude's access is not confirmed yet`, 'The first launch checks it before any session starts, at no cost (its routine is created disabled).');
  }

  // 4. The cloud environment, picked by name.
  let environment: Environment | null = null;
  let envQuestion: Next | null = null;
  const envs = input.view?.environments ?? [];
  if (!signedIn) add('waiting', 'listed once step 1 is done');
  else if (input.environment === 'new') add('missing', 'a new environment, to create on claude.ai/code', NEW_ENVIRONMENT(slug));
  else if (input.environment !== undefined) {
    const want = input.environment.toLowerCase();
    environment = envs.find((e) => e.name.toLowerCase() === want || e.id === input.environment) ?? null;
    if (!environment && !input.view?.listed && /^env_\w+$/.test(input.environment)) environment = { name: '', id: input.environment, kind: '' };
    if (environment) add('ok', environment.name ? `"${environment.name}"` : `${environment.id} (by id, not checked by name)`);
    else {
      const ranked = rankEnvironments(envs, slug, config);
      add('choose', `no environment of yours is named "${clean(input.environment, 100)}"`, 'Pick one of the environments listed below by name.');
      envQuestion = { kind: 'ask-environment', options: ranked.map((e, i) => ({ name: e.name, recommended: i === 0 })), problem: `no environment named "${clean(input.environment, 100)}"` };
    }
  } else if (!input.view?.listed) {
    if (existing) {
      environment = { name: existing.environment_name ?? '', id: existing.environment, kind: '' };
      add('check', `keeps ${existing.environment_name ? `"${existing.environment_name}"` : existing.environment}, not checked against your environments`, 'Run /kharos:setup again through the skill, which lists your environments.');
    } else add('missing', 'your environments were not listed', 'Run /kharos:setup through the skill: it lists your environments with /schedule.');
  } else if (envs.length === 0) {
    add('missing', 'Claude Code listed no environment for your account', `Run /kharos:setup again in a few minutes. If it still lists none: ${NEW_ENVIRONMENT(slug)}`);
  } else {
    const kept = existing ? envs.find((e) => e.id === existing.environment) : undefined;
    if (kept) environment = kept;
    else if (envs.length === 1) environment = envs[0] as Environment;
    const foreign = existing && !kept ? `profile ${name} points at ${existing.environment}, which is not one of this account's environments; ` : '';
    if (environment) add('ok', `${foreign}"${environment.name}"${kept ? ' (kept)' : ' (your only environment)'}`);
    else {
      const ranked = rankEnvironments(envs, slug, config);
      add('choose', `${foreign}${envs.length} environments: ${ranked.map((e) => `"${e.name}"`).join(', ')}`, 'Pick one by name.');
      envQuestion = { kind: 'ask-environment', options: ranked.map((e, i) => ({ name: e.name, recommended: i === 0 })) };
    }
  }

  // A repository that ships a setup script needs an environment that runs it, which only the person can say.
  let readyQuestion: Next | null = null;
  const readable = environment !== null && !(heads.readable && (heads.empty || !heads.hasRevision));
  // The environment saved on this machine stands in for a declaration the branch does not have; the branch's own wins.
  const branchFile: RemoteSettings = readable ? (deps.declaration?.(url, revision) ?? { status: 'absent' }) : { status: 'absent' };
  const local = readable ? effective(branchFile, loadLocal(paths, url)).local : null;
  const needs: Needs = readable ? readNeeds(local ? { status: 'found', text: local.env.declaration } : branchFile) : { status: 'none' };
  const declaredBy = local ? localLabel(url) : `${DECLARATION_PATH} of ${slug}`;
  const scriptPath = scriptPathOf(needs, SETUP_SCRIPT_PATH);
  const branchRead = readOnce((f) => deps.setupScript(url, revision, f));
  const script = readable && scriptPath !== null ? (needs.status === 'unreadable' ? needs : scriptOf(local, `${slug}@${revision}`, scriptPath, branchRead)) : null;
  const blocked = draftedInTheWay(local, `${slug}@${revision}`, (f) => branchRead(f).status === 'found');
  const managed = accountPolicy(paths, deps.managedPolicy());
  // A declaration drafted by an earlier run of setup, in a pull request the person said yes to, that is still open
  // (or whose state gh could not read); closed, or merged while the branch has none, it no longer counts.
  const live = readable && needs.status === 'none' ? liveDraft(paths, url, revision, deps.pullRequest) : null;
  const drafted = live?.pr ?? null;
  const unchecked = live && !live.checked ? ' (its state could not be checked)' : '';
  const who = profileKey(account, name);
  // The in-session setup: for a declared script only, where a repository hook runs, and with a login that can push a side branch.
  const sessionRefusal = () =>
    blocked
      ? `${blocked.reason}; ${blocked.fix}`
      : (needs.status !== 'declared' || script?.status !== 'found') && !drafted?.setup_script
        ? local
          ? `${declaredBy} declares no setup script that kharos can read`
          : `${slug}@${revision} has no ${DECLARATION_PATH} that declares a setup script`
        : hooksBlocked(managed)
          ? MANAGED_HOOKS_ONLY
          : deps.repoRole(url) === 'read'
            ? cannotPush(slug)
            : null;
  if (input.sessionSetup && readable) {
    const refusal = sessionRefusal();
    if (refusal) throw new SetupError(`--session-setup on is not available here: ${refusal}`);
  }
  // The yes to that pull request turns the in-session setup on for each profile of the branch, once; a later answer stands.
  const sessionFromDraft = input.sessionSetup === undefined && !!drafted?.setup_script && !sessionSetupApplied(drafted, who) && sessionRefusal() === null;
  // So does the yes that saved the environment on this machine, which said each session runs its script: it is
  // recorded in the profile, once per account and profile, where the in-session setup can run; a later answer stands.
  const sessionFromLocal = input.sessionSetup === undefined && local !== null && !sessionSetupAppliedLocal(local, who) && sessionRefusal() === null;
  const sessionSetup = input.sessionSetup ?? (sessionFromDraft || sessionFromLocal ? true : existing?.session_setup) ?? false;
  // No declaration on the branch: setup offers to draft one and keep it on this machine, unless they said no.
  let draftQuestion: Next | null = null;
  if (environment && readable && needs.status === 'none' && !drafted && input.envDraft !== false && heads.branch === true && isDraftRevision(revision)) {
    const label = environment.name ? `"${environment.name}"` : environment.id;
    steps[3] = {
      title: TITLES[3],
      state: 'choose',
      detail: `${label}; ${slug}@${revision} has no ${DECLARATION_PATH}, which says what its sessions need`,
      action: 'Say whether setup drafts it now; it then shows a summary, and on one yes after that keeps it on this machine, not in the repository; no goes on without it.',
    };
    const offRefusal = hooksBlocked(managed) ? MANAGED_HOOKS_ONLY : deps.repoRole(url) === 'read' ? cannotPush(slug) : null;
    draftQuestion = { kind: 'ask-env-draft', question: offerQuestion(url, revision), command: prepareCommand(url, revision), session: offRefusal ? `${offRefusal}, so sessions would not run its setup script by themselves` : null };
  }
  const inSession = sessionSetup && needs.status === 'declared' && !hooksBlocked(managed) && !blocked;
  const confirmedSetup = findSetup(loadSetups(paths), account, slug, revision);
  if (environment && !input.confirmed && !draftQuestion && !blocked) {
    const open = openNeeds(needs, script?.status === 'found' && !inSession ? script.text : null, confirmedSetup, environment.id);
    if (open.script || open.manual.length) {
      const label = environment.name ? `"${environment.name}"` : environment.id;
      const since = open.changed ? ', which changed since you confirmed this environment' : '';
      const manual = open.manual.length ? `${declaredBy} declares what only you can set on claude.ai/code: ${open.manual.join('; ')}` : '';
      const session = open.script && needs.status === 'declared' ? { unavailable: sessionRefusal() } : null;
      steps[3] = {
        title: TITLES[3],
        state: 'choose',
        detail: `${label}; ${[...(open.script ? [local?.env.script?.from === 'kharos' ? `${declaredBy} has the setup script ${scriptPath}` : `${slug} ships ${scriptPath}`] : []), ...(manual ? [manual] : [])].join('; ')}${since}`,
        action: !open.script
          ? `Say whether ${label} has ${open.manual.length === 1 ? 'it' : 'them'}; if not, kharos env-guide prints what goes where.`
          : session && !session.unavailable
            ? `Say whether ${label} runs it${manual ? ' and has the rest' : ''}, or whether each session runs it instead, with nothing pasted; otherwise kharos env-guide prepares it to paste.`
            : `Say whether ${label} runs it${manual ? ' and has the rest' : ''}; if not, kharos env-guide prepares it to paste.`,
      };
      readyQuestion = { kind: 'ask-environment-ready', environment: environment.name || environment.id, script: open.script ? scriptPath : null, changed: open.changed, manual: open.manual, session };
    }
  }
  // A declaration that cannot be used settles nothing, and does not stop a launch: the doctor keeps saying it.
  if (steps[3] && blocked) steps[3] = { title: TITLES[3], state: 'check', detail: `${steps[3].detail}; ${blocked.reason}`, action: `${blocked.fix.replace(/^d/, 'D')}.` };
  else if (steps[3]?.state === 'ok' && needs.status === 'invalid') steps[3] = { title: TITLES[3], state: 'check', detail: `${steps[3].detail}; ${DECLARATION_PATH} of ${slug}@${revision}: ${needs.error}`, action: 'Fix the file on that branch; kharos env-check checks it in a checkout.' };
  else if (steps[3]?.state === 'ok' && needs.status === 'declared' && scriptPath !== null && script?.status === 'absent') {
    steps[3] = local
      ? { title: TITLES[3], state: 'check', detail: `${steps[3].detail}; ${declaredBy} names the repository's ${scriptPath}, which is not on ${revision}`, action: `Add the script on that branch, or delete the saved environment (kharos env delete ${slug}) and draft it again with /kharos:setup.` }
      : { title: TITLES[3], state: 'check', detail: `${steps[3].detail}; ${DECLARATION_PATH} declares ${scriptPath}, which is not on ${revision}`, action: 'Add the script, or fix the file, on that branch.' };
  } else if (steps[3]?.state === 'ok' && needs.status === 'declared') {
    const manual = manualParts(needs.declaration);
    const where = local ? `the environment is ${declaredBy}, not in the repository; ` : '';
    steps[3] = { ...steps[3], detail: `${steps[3].detail}; ${where}${inSession && script?.status === 'found' ? `each session runs ${scriptPath} unless the environment ran it; ` : ''}${manual.length ? `set by hand there, as you confirmed: ${manual.join('; ')}` : `${local ? 'it' : DECLARATION_PATH} asks for nothing to set by hand`}` };
  } else if (steps[3] && drafted) {
    steps[3] = { ...steps[3], detail: `${steps[3].detail}; ${DECLARATION_PATH} is drafted in ${drafted.url}${unchecked}: ${whenLaunchesUse(drafted, revision)}${sessionSetup && drafted.setup_script ? ', and each session then runs its setup script' : ''}` };
  }

  // 5. Commit identity: kharos cannot read the environment's variables, so it says how it works.
  const envLabel = environment?.name ? `"${environment.name}"` : 'the environment';
  add(
    'note',
    'pushes go through the GitHub credential of your Claude account; commits are authored as Claude <noreply@anthropic.com> unless the environment sets GIT_AUTHOR_* and GIT_COMMITTER_*',
    `on https://claude.ai/code open the environment selector, the settings of ${envLabel}, and add under Environment variables GIT_AUTHOR_NAME, GIT_AUTHOR_EMAIL, GIT_COMMITTER_NAME and GIT_COMMITTER_EMAIL (an email of your GitHub account, or its noreply address).`,
  );

  // 6. Permission prompts: every mode, asked once.
  let policy = managed;
  if (input.noOrgSettings) {
    if (input.permissions !== 'unblock-all') throw new SetupError('--no-org-settings goes with --permissions unblock-all: it is a statement made in the confirmation of unblock all');
    try {
      policy = withNoOrgSettings(policy, true);
    } catch (err) {
      if (err instanceof CommandError) throw new SetupError(err.message);
      throw err;
    }
  }
  // The account's own mode, which decides whether a launch stops for approval: part of unblock all, with the rest of what it frees.
  const acct = readAccountMode(input.env);
  const acctAuto = !('error' in acct) && acct.mode === 'auto';
  const ua = preview(paths, input.env, 'on', policy);
  const options = permissionOptions(ua.parts, ua.noOrgSettings !== null);
  const unblockAllOn = ua.token === null && ua.noOrgSettings === null;
  let choice: PermissionChoice | null = null;
  let permQuestion: Next | null = null;
  if (input.permissions !== undefined) {
    // `default` is an older name of leaving the rules as they are.
    const wanted = input.permissions === 'default' ? 'as-is' : (permissionChoice(input.permissions) ?? input.permissions);
    const picked = options.find((o) => o.id === wanted);
    if (!picked || !isPermissionChoice(picked.id)) throw new SetupError(`--permissions must be one of ${PERMISSION_CHOICES.join(', ')} (default is as-is)`);
    // Unblock all already in place stays a valid answer for a profile that holds it, as when setup runs again with the flags
    // of a confirmed unblock all, also when only the statement that this account has no organization settings would free more.
    // Picked for the first time there, it would only write the mode with nothing turned on, so it is refused.
    const inPlace = picked.id === 'unblock-all' && permissionOptions(ua.parts)[0]?.unavailable === ALREADY_IN_PLACE && (existing?.permissions === 'unblock-all' || !ua.noOrgSettings);
    if (picked.unavailable && !inPlace) throw new SetupError(`${picked.title} is not available here: ${picked.unavailable}`);
    choice = picked.id;
  } else if (existing?.permissions) choice = existing.permissions;
  // Unblock all, picked now: its one confirmation is the token of what it frees, asked with the mode when it is missing.
  const unblockNow = input.permissions !== undefined && choice === 'unblock-all' && ua.token !== null;
  const confirmUnblock = unblockNow && !input.unblockExpect;
  const accountPart = ua.parts.find((p) => p.id === 'account');
  const willAuto = unblockNow && !!input.unblockExpect && !accountPart?.unavailable;
  const launches = acctAuto
    ? ACCOUNT_AUTO_LAUNCHES
    : willAuto
      ? 'this account starts its sessions in auto mode once the confirmed change is written'
      : 'each launch asks for your approval (headless: claude -p --permission-mode auto)';
  if (choice && !confirmUnblock) {
    const todo = unblockNow ? null : permissionAction(choice, unblockAllOn);
    add('ok', `${CHOICE_TEXT[choice]}; ${launches}`, todo ? `Then: ${todo}.` : undefined);
  } else {
    const ask = choice ? 'whether to free all of what unblock all lists below, with one confirmation' : 'the mode for this repository';
    add('choose', `${options.filter((o) => o.unavailable === null).length} of ${options.length} modes available here`, `Pick ${ask}; it is asked once.`);
    const unblockAll =
      (ua.token || ua.noOrgSettings) && (choice === 'unblock-all' || ua.noOrgSettings !== null || options.some((o) => o.id === 'unblock-all' && o.unavailable === null)) ? { text: ua.text, token: ua.token, noOrgSettings: ua.noOrgSettings } : null;
    permQuestion = { kind: 'ask-permissions', options, offer: choice ? [] : offer(options), approval: acctAuto ? ACCOUNT_AUTO_LAUNCHES : LAUNCH_APPROVAL, unblockAll };
  }

  // The cap on open sessions, kharos's own: asked once per account, with the next question that is asked anyway.
  const maxOpen: MaxOpenQuestion | null =
    input.maxOpen === undefined && !maxOpenChosen(paths) ? { options: [...MAX_OPEN_CHOICES], open: activeCount(loadRegistry(paths)) } : null;

  // 7. The profile, written once everything above is settled.
  const blockedAt = steps.findIndex((s) => s.state === 'missing' || s.state === 'choose' || s.state === 'waiting');
  const result = (next: Next): SetupResult => ({ repo: slug, profile: name, steps, next, maxOpen });
  if (blockedAt < 0 && maxOpen) {
    add('choose', `${name}: written once you say how many cloud sessions may be open at once`, 'Pick watch.max_open, asked once for this account.');
    return result({ kind: 'ask-max-open' });
  }
  if (blockedAt >= 0) {
    add('waiting', `${name}: written once steps 1 to ${TITLES.length - 1} are settled`);
    const s = steps[blockedAt] as Step;
    if (s.state === 'choose' && blockedAt === 0 && moved.state === 'ask') return result({ kind: 'ask-adopt', profiles: moved.unknown });
    if (s.state === 'choose') return result((blockedAt === 3 ? (envQuestion ?? draftQuestion ?? readyQuestion) : permQuestion) as Next);
    if (blockedAt === 3 && input.environment === 'new') return result({ kind: 'env-assist', action: s.action as string });
    if (blockedAt === 2 && initialCommit) return result({ kind: 'ask-initial-commit' });
    return result({ kind: 'person', step: blockedAt + 1, action: s.action ?? s.detail });
  }
  const env = environment as Environment;
  if (unblockNow) {
    try {
      approveUnblockAll(paths, input.env, 'on', input.unblockExpect, policy);
    } catch (err) {
      if (err instanceof CommandError) throw new SetupError(err.message);
      throw err;
    }
  }
  const written = writeProfile(paths, {
    name,
    repo: url,
    environment: env.id,
    revision,
    ...(env.name ? { environment_name: env.name } : {}),
    ...(choice ? { permissions: choice } : {}),
    ...(account ? { account } : {}),
    ...(input.sessionSetup !== undefined ? { session_setup: input.sessionSetup } : sessionFromDraft || sessionFromLocal ? { session_setup: true } : {}),
  });
  // Whatever turned it on or off for this profile while the draft is live, setup turned on, or the person answered: it stands.
  if (drafted && (sessionFromDraft || input.sessionSetup !== undefined)) markSessionSetupApplied(paths, url, revision, who);
  if (local && (sessionFromLocal || input.sessionSetup !== undefined)) markSessionSetupLocal(paths, url, [who]);
  if (input.confirmed && account) {
    recordSetup(paths, {
      account,
      repo: slug,
      revision,
      environment: env.id,
      confirmed_at: new Date(input.now).toISOString(),
      // With the in-session setup, the confirmation is about the settings alone: it does not say the script was pasted.
      script_sha256: script?.status === 'found' && !inSession ? scriptDigest(script.text) : null,
      ...(needs.status === 'declared' ? { needs_sha256: needsDigest(needs.declaration) } : {}),
    });
  }
  let unblockFailed: string | null = null;
  if (unblockNow) {
    try {
      applyUnblockAll(paths, input.env, 'on', input.unblockExpect, input.now, policy);
    } catch (err) {
      if (!(err instanceof CommandError)) throw err;
      unblockFailed = err.message;
    }
  }
  if (input.maxOpen !== undefined) {
    const cfg = loadConfig(paths).config;
    saveConfig(paths, { ...cfg, watch: { ...cfg.watch, max_open: input.maxOpen } });
  }
  const isDefault = /\(default\)/.test(written.split('\n')[0] ?? '');
  add('ok', written.split('\n')[0] as string);

  // The doctor's own checks still run, every one of them; only what the person can act on is shown.
  const checks = runDoctor(paths, { profile: name, noRemoteTool: input.noRemoteTool, now: input.now, env: input.env }, deps);
  if (unblockFailed) return result({ kind: 'not-ready', summary: [`Not ready: unblock all stopped part way (profile ${name} is written):`, ...unblockFailed.split('\n')] });
  const fails = checks.filter((c) => c.level === 'fail');
  const warns = checks.filter((c) => c.level === 'warn');
  const where = `${slug}@${revision}`;
  if (fails.length) {
    const f = fails[0] as Check;
    return result({ kind: 'not-ready', summary: [`Not ready: ${f.name}: ${f.detail}`, `Next: ${f.fix?.[0] ?? 'run /kharos:doctor for the fix'}`] });
  }
  const confirmed = github?.state === 'connected' || loadRepos(paths)[slug]?.access === 'ok';
  // Unblock all applied just now has nothing left to turn on, so it is not the next step.
  const todo = choice ? permissionAction(choice, unblockAllOn || unblockNow) : null;
  // A permissions warning that the next action fixes is that action, not a second thing to look at.
  const open = warns.filter((c) => !(todo && c.name === `${name}: permissions`));
  // The tip to paste the script into the environment as well, for faster session starts: for a script the in-session
  // setup will run from an open pull request of the declaration, or the doctor's own tip for a declared or saved one the environment is not known to run.
  const tip =
    sessionSetup && drafted?.setup_script
      ? pasteTip(drafted.setup_script, `kharos env-guide --repo ${slug} --revision ${drafted.branch} --copy (the same script as on ${revision} once ${drafted.url} is merged)`, envLabel)
      : (checks.find((c) => c.level === 'info' && c.name === `${name}: in-session setup`)?.detail ?? null);
  const summary = [
    `Ready: profile ${name}${isDefault ? ' (default)' : ''} launches on ${where} in ${env.name ? `"${env.name}"` : env.id}.${local ? ` Its environment is ${declaredBy}, not in the repository${inSession && script?.status === 'found' ? `: each launch carries it on its side branch, and each session runs ${scriptPath} as it starts` : ''}; kharos env share ${slug} shares it with the team.` : ''}${drafted ? ` ${DECLARATION_PATH} is in ${drafted.url}${unchecked}: ${whenLaunchesUse(drafted, revision)}${sessionSetup && drafted.setup_script ? ', and the in-session setup is on for this profile' : ''}.` : ''}`,
    confirmed ? `GitHub: Claude reaches ${slug}.` : `GitHub: not confirmed for ${slug} yet; the first launch checks it before any session starts, at no cost.`,
    `Commits: authored as Claude <noreply@anthropic.com> unless ${envLabel} sets GIT_AUTHOR_* and GIT_COMMITTER_* (on claude.ai/code: the environment's settings, Environment variables).`,
    `Permissions: ${choice ? CHOICE_TEXT[choice] : 'not chosen'}${choice === 'unblock-all' ? ` (now ${describeUnblockAll(readUnblockAll(paths, input.env, policy).parts).text})` : ''}; ${accountAutoNow(input.env) ? ACCOUNT_AUTO_LAUNCHES : launches}.`,
    ...(input.confirmed && !blocked && script?.status === 'unreadable'
      ? [`Setup script: ${scriptPath} could not be read (${clean(script.error, 120)}), so /kharos:doctor will ask you to paste it again, and to confirm once it can read it.`]
      : open.length
        ? [`Check: ${open.length} warning(s) in /kharos:doctor; the first: ${(open[0] as Check).name}: ${clean((open[0] as Check).detail, 160)}`]
        : []),
    ...(tip ? [tip] : []),
    `Next: ${todo ?? '/kharos:run "<instruction>"'}`,
  ];
  return result({ kind: 'ready', summary });
}

function accountAutoNow(env: NodeJS.ProcessEnv): boolean {
  const a = readAccountMode(env);
  return !('error' in a) && a.mode === 'auto';
}

/** What a launch needs on an account whose sessions start in auto mode: no approval prompt, as long as the folder does not set another mode. */
const ACCOUNT_AUTO_LAUNCHES = `this account starts its sessions in auto mode, so launches need no approval prompt, ${ACCOUNT_AUTO_CAVEAT}`;

export class SetupError extends Error {}

function maxOpenQuestion(q: MaxOpenQuestion, also: boolean): string {
  const [rec, ...rest] = q.options;
  return (
    `${also ? 'Ask too: open sessions: h' : 'H'}ow many cloud sessions may be open at once on this account (watch.max_open, asked once)? ` +
    `Offer ${rec} (recommended)${rest.length ? `, ${rest.join(', ')}` : ''}; any positive number can be named. ` +
    `Trade-off: ${MAX_OPEN_TRADEOFF}. Open now: ${q.open}; the default is ${DEFAULT_WATCH.max_open}.`
  );
}

/**
 * The permission question as the skill asks it. A terminal that draws previews shows no option's description, and
 * does not draw a long preview at all, so each option's preview holds only what it does, costs, leaves out and
 * confirms, and the whole text of what unblock all frees is paged over questions before it, in the same call.
 */
function permissionQuestion(n: Extract<Next, { kind: 'ask-permissions' }>, repo: string): string[] {
  const ua = n.unblockAll;
  const confirmOnly = n.offer.length === 0;
  const unblock = n.options.find((o) => o.id === 'unblock-all') as PermissionOption;
  const plainOffered = ua?.token != null && (confirmOnly || n.offer.includes('unblock-all'));
  const options: QuestionOption[] = [];
  const ids = confirmOnly ? (plainOffered ? ['unblock-all'] : []) : n.offer;
  for (const id of ids) {
    const o = n.options.find((x) => x.id === id) as PermissionOption;
    if (id === 'unblock-all') {
      options.push({
        label: confirmOnly ? 'Yes, unblock all' : 'Unblock all',
        runs: `step 3 with --permissions unblock-all --unblock-expect ${ua?.token ?? ''}`,
        preview: unblockAllPreview(confirmOnly ? 'Yes: unblock all, for this Claude account.' : o.title, unblock.previewNote ?? null),
      });
    } else {
      options.push({ label: 'As-is', runs: 'step 3 with --permissions as-is', preview: [o.title, `does: ${o.does}`, `trade-off: ${o.tradeoff}`] });
    }
  }
  if (ua?.noOrgSettings) {
    options.push({
      label: 'Unblock all, no org settings',
      runs: `step 3 with --permissions unblock-all --no-org-settings --unblock-expect ${ua.noOrgSettings}`,
      preview: unblockAllPreview(NO_ORG_SETTINGS_TITLE, null, true),
    });
  }
  if (ua) options.push({ label: 'Read all of it first', runs: 'nothing: end the turn with the whole text, and ask again', preview: ['Not an answer: the whole text of what unblock all frees comes as the last message of this turn, and this question is asked again once you answer.'] });
  // Only whether to confirm is asked: the person can still decline it, as in /kharos:permissions, and keep the rules as they are.
  if (confirmOnly) options.push({ label: 'No', runs: 'step 3 with --permissions as-is', preview: ['No: nothing changes; the rules stay as they are (as-is).'] });
  options.forEach((o, i) => (o.recommended = i === 0));
  const question = confirmOnly ? `Unblock all for this account, with everything the pages before show, for ${repo}?` : `How should kharos handle permission prompts for ${repo}?`;
  const out = confirmCall(question, options, ua ? ua.text : null, 'what unblock all frees');
  if (ua && !plainOffered) out.push('Unblock all without the statement has nothing to change here, so it is not offered, and as-is is the recommended mode.');
  if (ua?.noOrgSettings) out.push('The option with the statement comes after the other modes and is never the recommended one, since kharos cannot check that statement.');
  return out;
}

const LABEL: Record<StepState, string> = { ok: 'ok', missing: 'missing', choose: 'choose', check: 'check', note: 'note', waiting: 'waiting' };

/** The report: the whole list up front while something is left, the short summary once it is ready. */
export function formatSetup(r: SetupResult): string {
  if (r.next.kind === 'ready' || r.next.kind === 'not-ready') return [...r.next.summary, `next: ${r.next.kind}`].join('\n');
  const lines = [`kharos setup for ${r.repo} (profile ${r.profile}):`];
  r.steps.forEach((s, i) => {
    lines.push(`${String(i + 1)}. ${LABEL[s.state].padEnd(7)} ${s.title}: ${s.detail}`);
    if (s.action && s.state !== 'ok') lines.push(`           ${s.state === 'note' ? 'to author commits as you' : 'do'}: ${s.action}`);
    else if (s.action) lines.push(`           ${s.action}`);
  });
  const n = r.next;
  if (n.kind === 'ask-environment-ready') {
    const manual = n.manual.length ? `have ${n.manual.join('; ')}` : '';
    const no = n.script ? 'no runs kharos env-guide to paste it' : 'no runs kharos env-guide, which prints what goes where';
    const offered = !!n.session && !n.session.unavailable;
    lines.push('', `Does "${n.environment}" ${[...(n.script ? [`run ${n.script}${n.changed ? ' as it is now' : ''}`] : []), ...(manual ? [manual] : [])].join(', and ')}? Yes records it; ${no}.`);
    lines.push(
      offered
        ? 'Offer the in-session setup first, as the recommended option: it needs nothing pasted; then yes and no, which say what the environment has, which only you know.'
        : 'Yes and no say what the environment has, which only you know, so neither is the recommended one.',
    );
    if (offered) {
      lines.push(
        'The in-session setup (recommended), an option of its own (--session-setup on), with nothing to paste:',
        `      does: ${SESSION_SETUP_DOES}`,
        `      trade-off: ${SESSION_SETUP_COST}`,
        ...(n.manual.length ? [`      still yours to set on claude.ai/code, with either: ${n.manual.join('; ')}`] : []),
      );
      // Its options draw previews, and a terminal that draws previews shows no description: each option has one.
      const label = `"${n.environment}"`;
      const ask = [...(n.script ? [`run ${n.script}${n.changed ? ' as it is now' : ''}`] : []), ...(manual ? [manual] : [])].join(', and ');
      const what = [...(n.script ? [`runs ${n.script}${n.changed ? ' as it is now' : ''}`] : []), ...(manual ? [manual.replace(/^have /, 'has ')] : [])].join(', and ');
      const opts: Array<[string, string, string[]]> = [
        ['In-session setup', '--session-setup on', [
          `Picking it turns the in-session setup on: each session runs ${n.script ?? 'the declared setup script'} as it starts, nothing pasted.`,
          SESSION_SETUP_PREVIEW_DOES,
          SESSION_SETUP_PREVIEW_COST,
          ...(n.manual.length ? [`still yours to set on claude.ai/code: ${n.manual.join('; ')}`] : []),
        ]],
        ['Yes', '--confirmed', [`Yes: ${label} ${what}; setup records it, and the setup script is not run in the sessions.`]],
        ['No', 'none: kharos env-guide, as above', [`No: kharos env-guide prepares what to paste into ${label}, or into a new environment.`]],
        ['Read all of it first', 'none: end the turn with that text, and ask again', ['Not an answer: the whole text of these options comes as the last message of this turn, and this question is asked again once you answer.']],
      ];
      lines.push('', `The question, its own text: "Does ${label} ${ask}, or should each session run the script instead? ${CUT_NOTICE}"`, 'Its options, in this order, each with its preview between its markers, exactly as printed (a terminal that draws previews shows no description, so a description may repeat its preview, never hold anything alone):');
      opts.forEach(([l, flags, preview], i) => lines.push(`--- option ${i + 1}: "${l}"${i === 0 ? ' (recommended)' : ''}; it runs step 3 with ${flags} ---`, ...preview, `--- end of option ${i + 1} ---`));
    } else if (n.session) lines.push(`The in-session setup, which pastes nothing, is not available here: ${n.session.unavailable}.`);
  } else if (n.kind === 'ask-env-draft') {
    lines.push(
      '',
      `Draft the environment declaration (first of two questions; the second shows a summary of the drafted environment and asks whether to keep it on this machine): ${n.question}`,
      ...(n.session ? [`Here ${n.session}.`] : []),
      `Offer Yes (recommended) first, then No: a drafted environment is what lets setup and each launch know what the sessions need; nothing is saved before the second question, and nothing goes to the repository.`,
      `Yes runs: ${n.command}`,
      'No: run step 3 again with --env-draft off.',
    );
  } else if (n.kind === 'env-assist') {
    lines.push('', n.action);
  } else if (n.kind === 'ask-adopt') {
    lines.push('', 'Profiles of unknown account in the shared files:', ...n.profiles.map((p) => `  ${p}`), 'Which ones you made on this account is yours to say: no answer is the recommended one.');
  } else if (n.kind === 'ask-initial-commit') {
    lines.push(
      '',
      `Create an initial commit with a README.md in ${r.repo}? A cloud session cannot start from an empty repository. Offer Yes (recommended) first, then No.`,
      `Only an explicit yes writes it: yes runs kharos repo-init ${r.repo}; no stops setup here.`,
    );
  } else if (n.kind === 'ask-environment') {
    lines.push('', `Environments, best fit first${n.problem ? ` (${n.problem})` : ''}:`, ...n.options.map((o) => `  "${o.name}"${o.recommended ? ' (recommended)' : ''}`));
  } else if (n.kind === 'ask-permissions') {
    lines.push('', 'Permission modes (each with what it does and its trade-off), the recommended one first:');
    // The modes the question offers, in its order, then the ones it does not, with why.
    const listed = [...n.offer.map((id) => n.options.find((o) => o.id === id) as PermissionOption), ...n.options.filter((o) => !n.offer.includes(o.id))];
    for (const o of listed) {
      const recommended = o.id === n.offer[0] ? ' (recommended)' : '';
      lines.push(`  ${o.id}: ${o.title}${recommended}${o.unavailable ? ` [not available: ${o.unavailable}]` : ''}`);
      lines.push(`      does: ${o.does}`, `      trade-off: ${o.tradeoff}`);
      if (o.note && !o.unavailable) lines.push(`      note: ${o.note}`);
    }
    lines.push(`Launch approval: ${n.approval}.`);
    if (n.offer.length) lines.push(`To offer in the question, recommended first: ${n.offer.join(', ')}.`);
    lines.push('', ...permissionQuestion(n, r.repo));
  }
  // Asked in the same AskUserQuestion call as the question of this step, or alone once it is the last one.
  if (r.maxOpen && n.kind.startsWith('ask-')) lines.push('', maxOpenQuestion(r.maxOpen, n.kind !== 'ask-max-open'));
  lines.push(`next: ${n.kind === 'person' ? `person (step ${n.step})` : n.kind}`);
  return lines.join('\n');
}
