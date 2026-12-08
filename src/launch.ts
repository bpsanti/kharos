// Preparing a launch: every check that can stop it runs here, before anything reaches the service, and
// the routine body is written to disk so the hook can hand it to RemoteTrigger `create` unchanged.

import fs from 'node:fs';
import { CLOUD_PLAN_NAMES, readAuthStatus } from './account.ts';
import { autoModeRefusal } from './account-mode.ts';
import { buildCreateBody, clean, gitBranch, MAX_INSTRUCTION_CHARS, sha256, sideBranchLines } from './body.ts';
import { ConfigError, loadConfig, MAX_OPEN_TRADEOFF, otherAccount, pickProfile, repoSlug, type Config, type OutputConfig, type Profile } from './config.ts';
import { ghForge, realGh, type Forge, type Outcome, type RepoSnapshot, type TreeFile } from './forge.ts';
import { appendLine, writeJsonAtomic } from './fsutil.ts';
import { unmigratedNote } from './accounts.ts';
import { sharedPaths, type Paths } from './paths.ts';
import { activeCount, bodyPath, collectGarbage, formatId, queuedLaunches, slotHolders, updateRegistry, type LocalUse, type Session } from './registry.ts';
import { buildEvent, enqueue } from './events.ts';
import { hooksBlocked, mirrorRefusal, readManagedPolicy, type ManagedPolicy } from './managed-policy.ts';
import { accountPolicy, confirmationState, describeConfirmation, loadConfirmation, readAccountPolicy, unblockApplies } from './org-confirmations.ts';
import { DECLARATION_PATH, readNeeds, type Needs } from './declaration.ts';
import { draftedInTheWay, loadLocal, localLabel, type LocalState } from './local-env.ts';
import { planSetupHook, setupSpec, type SetupSpec } from './setup-hook.ts';
import { carriesHook, HOOK_RULES_PATH, HOOK_SCRIPT_PATH, HookError, hookSnapshot, hookState, launchExpiry, parseRulesText, planHook, rulesActive, stampRules, type FileChange, type HookFiles } from './permission-hook.ts';
import { assertGuardable, planGuard } from './guard.ts';
import { SETTINGS_PATH, SettingsError } from './settings.ts';
import { readRemoteHookFiles, type RemoteHookFiles } from './permissions.ts';
import { applicable, buildPreflight, confirmedPrefixes, hookFilesOf, readHistory, selectFiles, snapshotAsk } from './preflight.ts';
import { loadRuleDecisions } from './rule-decisions.ts';
import { loadRepos, readRemoteHeads, recentRepoRules, recordRepoRules, type RemoteHeads } from './repo.ts';

export interface PrepareOptions {
  instruction: string;
  profile?: string;
  model?: string;
  /** The branch or tag the session starts on instead of the profile's (`--revision`); checked like the profile's. */
  revision?: string;
  title?: string;
  /** Outputs given to this launch only, such as the firstmate adapter. */
  extra_outputs?: OutputConfig[];
  /** Extra lines for the protocol footer, such as the session sheet a dedicated firstmate task needs. */
  footer_lines?: string[];
  /** Leave out the footer line that asks the session to commit and push work in progress every 30 minutes. */
  no_push?: boolean;
  /** When every watch.max_open slot is taken, queue the launch: kharos fires it by itself when a slot frees. */
  queue?: boolean;
  /** With accounts declared: the one this launch goes to. Absent, none is declared. */
  account?: { name: string | null; config_dir: string | null; elsewhere: boolean };
  claude_session: string | null;
  now: number;
  env?: NodeJS.ProcessEnv;
  /** Test seam: the remote heads of the repository. */
  heads?: (url: string, revision: string) => RemoteHeads;
  /** Test seam: the kharos permission hook's files on the branch. */
  hookFiles?: (repo: string, revision: string) => RemoteHookFiles;
  /** Test seam: the local copy of the organization's managed settings. */
  managedPolicy?: () => ManagedPolicy;
  /** Test seam: GitHub, for automatic permission preflight. */
  forge?: Forge;
}

export class LaunchError extends Error {
  readonly lines: string[];
  constructor(lines: string[]) {
    super(lines.join('\n'));
    this.lines = lines;
  }
}

export function defaultTitle(instruction: string): string {
  const first = instruction.split('\n').find((l) => l.trim() !== '') ?? 'cloud session';
  const t = first.replace(/\s+/g, ' ').trim();
  return t.length > 60 ? t.slice(0, 59) + '…' : t;
}

export function prepare(paths: Paths, opts: PrepareOptions): Session {
  const env = opts.env ?? process.env;
  const auth = readAuthStatus(env);
  let picked;
  let config: Config;
  try {
    const loaded = loadConfig(paths);
    if (!loaded.exists) throw new LaunchError([unmigratedNote(paths, sharedPaths(env), auth?.account ?? null) ?? 'kharos has no configuration yet: run /kharos:setup first.']);
    config = loaded.config;
    picked = pickProfile(config, opts.profile, auth?.account ?? null);
  } catch (err) {
    if (err instanceof ConfigError) throw new LaunchError([err.message]);
    throw err;
  }
  const profileName = picked.name;
  const override = opts.revision?.trim();
  if (override !== undefined && gitBranch(override) === null) throw new LaunchError([`--revision "${clean(override, 100)}" is not a branch or tag name.`]);
  const profile = override === undefined ? picked.profile : { ...picked.profile, revision: override };

  if (picked.profile.launch_account !== undefined && !opts.account) {
    throw new LaunchError([
      `Profile "${profileName}" pins account "${picked.profile.launch_account}", which is not declared on this machine, and kharos never launches on another account instead.`,
      `Declare it with /kharos:accounts add ${picked.profile.launch_account} <folder> (with KHAROS_HOME unset), or take the pin off with /kharos:accounts unpin --profile ${profileName}.`,
    ]);
  }

  const instruction = opts.instruction.trim();
  if (instruction === '') throw new LaunchError(['The instruction is empty.']);
  if (instruction.length > MAX_INSTRUCTION_CHARS) {
    throw new LaunchError([`The instruction has ${instruction.length} characters; the limit is ${MAX_INSTRUCTION_CHARS}. Put the details in a file in the repository and point to it.`]);
  }

  if (env.ANTHROPIC_API_KEY) {
    throw new LaunchError(['ANTHROPIC_API_KEY is set: it takes precedence over the claude.ai login, and cloud sessions need the login. Unset it and start Claude Code again.']);
  }
  if (!auth || !auth.loggedIn || auth.authMethod !== 'claude.ai' || !auth.account) {
    throw new LaunchError([`Claude Code is not logged in with a claude.ai account (${CLOUD_PLAN_NAMES}). Run \`claude auth login\`, then /kharos:doctor.`]);
  }
  if (otherAccount(profile, auth.account)) {
    throw new LaunchError([
      `Profile "${profileName}" was set up on another Claude account, and its cloud environment belongs to that account.`,
      `Run /kharos:setup ${repoSlug(profile.repo)} on this account; it sets up a profile of its own.`,
    ]);
  }

  // Repository readiness, before the first launch in a repository and while it is not known to work.
  // A revision given for this launch alone is checked every time: the profile's was checked when it was set up.
  const known = loadRepos(paths)[repoSlug(profile.repo)];
  if (known?.access !== 'ok' || override !== undefined) {
    const heads = (opts.heads ?? ((u, r) => readRemoteHeads(u, r, env)))(profile.repo, profile.revision);
    if (heads.readable && heads.empty) {
      throw new LaunchError([
        `${repoSlug(profile.repo)} has no commit yet, and a cloud session cannot start from an empty repository.`,
        'Run /kharos:setup to add an initial commit (it asks before writing), or push one yourself.',
      ]);
    }
    if (heads.readable && !heads.hasRevision) {
      throw new LaunchError([
        `${repoSlug(profile.repo)} has no branch or tag "${profile.revision}"${heads.defaultBranch ? `; its default branch is "${heads.defaultBranch}"` : ''}.`,
        override !== undefined ? 'Launch with an existing branch or tag in --revision, or without it to start on the profile\'s.' : `Fix "revision" of profile "${profileName}" with /kharos:setup.`,
      ]);
    }
  }

  const model = opts.model ?? profile.model;
  const title = (opts.title?.trim() || defaultTitle(instruction)).slice(0, 120);
  const createdAt = new Date(opts.now).toISOString();
  // The in-session setup is the profile's own answer (the yes that saved an environment on this machine records it
  // there); the saved environment stands in for a declaration the branch does not have.
  const local = loadLocal(paths, profile.repo);
  const saved = local.status === 'saved' ? local : null;
  const setupOn = profile.session_setup === true;
  // With the opt-in permission hook, the rules on the branch now are the ones the session's hook uses,
  // so kharos can attribute its decisions. An unreadable branch gives no rules, and no attribution;
  // nor does a managed policy that runs no repository hook.
  const policy = config.permission_hook || config.preflight_auto || setupOn ? accountPolicy(paths, (opts.managedPolicy ?? (() => readManagedPolicy(env)))()) : null;
  let hookRules = null;
  if (config.permission_hook && policy && !hooksBlocked(policy)) {
    const found = (opts.hookFiles ?? ((r, rev) => readRemoteHookFiles(r, rev, env)))(profile.repo, profile.revision);
    hookRules = found.status === 'found' ? hookSnapshot(found.files, opts.now) : null;
  }
  const forge = opts.forge ?? ghForge(realGh(env));
  // One read of the branch serves both, so what they write is one commit on top of one tip.
  let snapped: Outcome<{ snapshot: RepoSnapshot }> | null = null;
  const snapshot = () => (snapped ??= forge.snapshot(profile.repo, profile.revision, (all) => selectForLaunch(all, config.preflight_auto, setupOn)));
  const auto = config.preflight_auto && policy ? planAuto(paths, config, profile, instruction, policy, snapshot, opts.now) : null;
  const setup = setupOn && policy ? planSetup(profile, policy, snapshot, forge, auto && 'files' in auto ? auto.files : [], saved) : null;
  const repoAsk = recentRepoRules(paths, profile.repo, profile.revision, opts.now);

  // A queued launch is fired later from a headless Claude Code in auto mode, where Claude Code's classifier approves the fire.
  // So is a launch for another account than the one in use, whose own Claude Code fires it.
  const autoOff = opts.queue || opts.account?.elsewhere ? autoModeRefusal(readAccountPolicy(paths, env)) : null;
  if (autoOff && opts.account?.elsewhere) {
    throw new LaunchError([`${autoOff[0]?.toUpperCase()}${autoOff.slice(1)}: a launch for another account is fired by a headless Claude Code of that account in auto mode, so it could not be approved.`, 'Launch it from a Claude Code of that account.']);
  }
  const prepared = updateRegistry(paths, (reg) => {
    // Each launch also deletes what sessions closed more than 14 days ago left on disk.
    collectGarbage(paths, reg, opts.now);
    const ahead = queuedLaunches(Object.values(reg.sessions));
    const full = activeCount(reg) + ahead.length >= config.watch.max_open;
    if (full && !opts.queue) {
      throw new LaunchError([
        `There are ${activeCount(reg)} sessions open, and watch.max_open is ${config.watch.max_open}: ${slotHolders(reg)}.${ahead.length ? ` ${ahead.length} queued launch(es) wait for a slot before any new one: ${ahead.map((s) => s.id).join(', ')}.` : ''}`,
        `Close finished ones with /kharos:close, answer the ones that wait on you, or raise watch.max_open in ${paths.config}.`,
        `Raising it: ${MAX_OPEN_TRADEOFF}.`,
        'Or queue it with --queue: kharos fires it by itself when a slot frees, a paid action with nobody present.',
      ]);
    }
    if (full && autoOff) {
      throw new LaunchError([
        `Every watch.max_open slot is taken (${slotHolders(reg)}), and ${autoOff}: a queued launch is fired in auto mode, so it could not be approved with nobody present.`,
        'Launch it later, once a slot is free.',
      ]);
    }
    const id = formatId(reg.next_seq, opts.account?.name);
    reg.next_seq++;
    const body = buildCreateBody({ id, title, instruction, profile, model, footerLines: opts.footer_lines ?? [], push: !opts.no_push, now: opts.now });
    writeJsonAtomic(bodyPath(paths, id), body);
    const s: Session = {
      id,
      title,
      profile: profileName,
      account: auth.account as string,
      ...(opts.account ? { config_dir: opts.account.config_dir, ...(opts.account.name ? { account_name: opts.account.name } : {}) } : {}),
      repo: profile.repo,
      revision: profile.revision,
      model,
      environment: profile.environment,
      instruction_sha256: sha256(instruction),
      launched_by: opts.claude_session,
      trigger_id: null,
      session_id: null,
      url: null,
      created_at: createdAt,
      fired_at: null,
      runs_seen_empty_at: null,
      step: full ? 'queued' : 'prepared',
      state: 'launching',
      state_since: createdAt,
      pending_state: null,
      last_event_at: null,
      last_read_at: null,
      reads: 0,
      read_failures: 0,
      closed_turns: 0,
      notice: null,
      last_notice: null,
      permission: null,
      result: { status: null, pr: null, branch: null, summary: null, question: null },
      pending_cursor: null,
      seen_start: false,
      extra_outputs: opts.extra_outputs ?? [],
      cursor_reads: 0,
      closed_at: null,
      error: null,
      permission_hook: hookRules,
      repo_ask: repoAsk,
      ...(opts.no_push ? { no_push: true } : {}),
      ...(full ? { queue: { queued_at: createdAt, tries: 0, next_try_at: null, blocked: null, fired_by_queue_at: null } } : {}),
      preflight: auto === null ? null : 'skipped' in auto ? { status: 'skipped', reason: auto.skipped } : { status: 'creating', branch: `kharos/${id}`, base: profile.revision, applied: auto.patterns },
      ...(setup === null ? {} : { session_setup: 'skipped' in setup ? { status: 'skipped', reason: setup.skipped } : { status: 'creating', branch: `kharos/${id}`, base: profile.revision, script: setup.spec.script, ...(setup.local ? { local: setup.local } : {}) } }),
    };
    reg.sessions[id] = s;
    if (full) enqueue(paths, [buildEvent(s, 'session.queued', 'launching', `every watch.max_open slot is taken (${activeCount(reg)} of ${config.watch.max_open}); it fires by itself when one frees`, opts.now)]);
    return s;
  });
  const rules = auto && 'files' in auto ? auto : null;
  const script = setup && 'files' in setup ? setup : null;
  const base = rules?.base ?? script?.base;
  if (!base) return prepared;

  // The side branch is made outside the registry lock: it is a few calls to GitHub.
  const id = prepared.id;
  const branch = `kharos/${id}`;
  const adds = listed([
    ...(rules ? ['the kharos permission hook'] : []),
    ...(script ? [script.local ? 'the kharos in-session setup hook with the environment declaration kharos keeps for this repository' : 'the kharos in-session setup hook'] : []),
    'the kharos guard',
  ]);
  const why = [...(rules ? ['Automatic permission preflight'] : []), ...(script ? ['In-session setup'] : [])].join(' and ');
  const files = new Map([...(rules?.files ?? []), ...(script?.files ?? [])].map((f) => [f.path, f]));
  // What this launch writes belongs to it alone: the rules name it and expire with it, and so does the guard.
  const expires = launchExpiry(opts.now);
  const rulesFile = files.get(HOOK_RULES_PATH);
  if (rulesFile) files.set(HOOK_RULES_PATH, { ...rulesFile, content: stampRules(rulesFile.content, id, expires) });
  // The read the plans made; TypeScript cannot see the closure set it.
  const read = snapped as Outcome<{ snapshot: RepoSnapshot }> | null;
  const settingsSoFar = files.get(SETTINGS_PATH)?.content ?? (read?.ok ? (read.snapshot.files.get(SETTINGS_PATH) ?? null) : null);
  for (const c of planGuard(settingsSoFar, { launch: id, base: profile.revision, baseCommit: base.commit, expires })) files.set(c.path, { path: c.path, content: c.after as string });
  const made = forge.createBranch(profile.repo, branch, base, [...files.values()], `chore: add ${adds} for cloud session ${id}\n\n${why}; kharos deletes this branch when the session is closed.`);
  return updateRegistry(paths, (reg) => {
    const s = reg.sessions[id] as Session;
    if (!made.ok) {
      const failed = `the side branch ${branch} could not be created (${made.error}); the session starts on ${profile.revision} without`;
      if (rules) s.preflight = { status: 'skipped', reason: `${failed} the suggested rules` };
      if (script) s.session_setup = { status: 'skipped', reason: `${failed} the in-session setup of ${script.spec.script}` };
      return s;
    }
    const body = buildCreateBody({
      id,
      title,
      instruction,
      profile: { ...profile, revision: branch },
      model,
      footerLines: [...(opts.footer_lines ?? []), ...sideBranchLines(branch, profile.revision, made.commit, adds)],
      push: !opts.no_push,
      now: opts.now,
    });
    writeJsonAtomic(bodyPath(paths, id), body);
    s.revision = branch;
    if (script) s.session_setup = { status: 'applied', branch, base: profile.revision, commit: made.commit, script: script.spec.script, deleted_at: null, ...(script.local ? { local: script.local } : {}) };
    if (!rules) return s;
    const stamped = parseRulesText(files.get(HOOK_RULES_PATH)?.content ?? '');
    s.permission_hook = 'error' in stamped ? null : stamped;
    s.preflight = { status: 'applied', branch, base: profile.revision, commit: made.commit, applied: rules.patterns, mirrored: rules.mirrored, unblock: rules.unblock, note: rules.note, deleted_at: null };
    appendLine(paths.preflight, JSON.stringify({ at: new Date(opts.now).toISOString(), kharos: id, repo: profile.repo, base: profile.revision, branch, commit: made.commit, applied: rules.patterns, mirrored: rules.mirrored, unblock: rules.unblock }));
    return s;
  });
}

type AutoPlan = { patterns: string[]; mirrored: string[]; unblock: boolean; note: string | null; files: { path: string; content: string }[]; base: { commit: string; tree: string } } | { skipped: string };

/** Items as a sentence lists them: `a`, `a and b`, `a, b and c`. */
function listed(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/**
 * What a person must hear when the launch branch itself carries the permission hook's files, which kharos
 * only ever writes to a side branch: they reached it in a merged pull request, or by hand, and every cloud
 * session on it runs them. Null when it carries none.
 */
export function baseHookNote(files: HookFiles, label: string, now: number): string | null {
  if (!carriesHook(files)) return null;
  let what = 'its files';
  let acts = 'every cloud session on it, of anyone, runs that hook';
  try {
    const st = hookState(files);
    const r = st.rules && !('error' in st.rules) ? st.rules : null;
    if (r?.launch) what = `written for launch ${r.launch}`;
    if (!st.installed || st.script === 'missing') acts = 'the hook is not whole there, so it answers no prompt';
    else if (r && !rulesActive(r, now, st.script)) acts = r.expires ? `its rules expired at ${r.expires}, so it answers no prompt any more` : 'its rules file has no expiry, so the script this kharos ships answers no prompt with it';
    else if (r?.unblock) acts = 'every cloud session on it, of anyone, runs that hook with the unblock preset, which allows every permission prompt';
    else if (r?.expires) acts = `every cloud session on it, of anyone, runs that hook until ${r.expires}`;
  } catch (err) {
    if (!(err instanceof SettingsError)) throw err;
  }
  return (
    `${label} itself carries the kharos permission hook (${what}), which kharos only ever writes to a side branch, so it likely came in with a merged pull request: ${acts}. ` +
    `Remove ${HOOK_SCRIPT_PATH}, ${HOOK_RULES_PATH} and the hook's entry in ${SETTINGS_PATH} from it`
  );
}

/**
 * What automatic permission preflight writes for this launch: the suggested allow patterns and prefix rules, through
 * the hook's plan and filters, with no broad pattern of its own, and the unblock preset while it is confirmed.
 */
function planAuto(paths: Paths, config: Config, profile: Profile, instruction: string, policy: ManagedPolicy, snapshot: () => Outcome<{ snapshot: RepoSnapshot }>, now: number): AutoPlan {
  if (!config.permission_hook) return { skipped: 'preflight_auto is on, but permission_hook is off, so nothing was applied' };
  const blocked = hooksBlocked(policy);
  if (blocked) return { skipped: `${blocked}; nothing was applied` };
  const read = snapshot();
  if (!read.ok) return { skipped: `${repoSlug(profile.repo)}@${profile.revision} could not be read with gh (${read.error}); nothing was applied` };
  const snap = read.snapshot;
  const ask = snapshotAsk(snap);
  if (ask) recordRepoRules(paths, profile.repo, profile.revision, ask, now);
  if (!snap.base) return { skipped: `${snap.label} has no commit to start a side branch from; nothing was applied` };
  const unreadable = [SETTINGS_PATH, HOOK_SCRIPT_PATH, HOOK_RULES_PATH].filter((p) => snap.unreadable.has(p));
  if (unreadable.length) return { skipped: `${unreadable.join(', ')} could not be read as text; nothing was applied` };
  const baseFiles = hookFilesOf(snap);
  const onBase = baseHookNote(baseFiles, snap.label, now);
  const history = readHistory(paths, profile.repo);
  const report = buildPreflight({ snapshot: snap, repo: profile.repo, policy, history: history.prompts, sessionsRead: history.sessions, instruction, decisions: loadRuleDecisions(paths, profile.repo) });
  const suggested = applicable(report);
  const confirmed = confirmedPrefixes(report);
  const patterns = [...suggested.allow, ...suggested.prefix];
  // The unblock preset, with permission_unblock, only while the person's remembered confirmation matches
  // the organization's managed settings; it also mirrors the organization's Bash ask rules.
  const unblockState = config.permission_unblock ? confirmationState(loadConfirmation(paths, 'unblock'), policy) : null;
  const unblock = unblockState !== null && unblockApplies(unblockState, policy);
  const notes: string[] = [];
  if (unblockState && !unblock) {
    const refusal = mirrorRefusal(policy);
    notes.push(
      refusal
        ? `the unblock preset was not applied: ${refusal}`
        : `the unblock preset was not applied: ${unblockState.state === 'changed' ? describeConfirmation(unblockState, 'unblock') : 'it is not confirmed'}; /kharos:permissions lists what it opens and confirms it again, in one step`,
    );
  }
  const noteWith = (base: string | null) => {
    const all = base ? [...notes, base] : notes;
    return all.length ? all.join('; ') : null;
  };
  const skipNote = noteWith(onBase);
  // A launch branch whose hook still answers gets a side branch anyway: the session's hook then has this launch's rules, never the branch's.
  // A lapsed or partial hook answers no prompt there, so it is left as it is, never stamped with a new expiry.
  const baseAnswers = onBase !== null && hookSnapshot(baseFiles, now) !== null;
  if (patterns.length === 0 && !unblock && !baseAnswers) return { skipped: `the preflight found no narrow rule to apply${skipNote ? `; ${skipNote}` : ''}` };
  let changes: FileChange[];
  let rulesText: string;
  let mirrored: string[] = [];
  try {
    assertGuardable(baseFiles.settings);
    const plan = planHook(baseFiles, { allow: suggested.allow, prefix: suggested.prefix, confirmed, unblock }, policy);
    changes = plan.changes;
    rulesText = plan.rules;
    mirrored = plan.mirror?.converted ?? [];
  } catch (err) {
    if (err instanceof HookError || err instanceof SettingsError) return { skipped: `${err.message}; nothing was applied${onBase ? `; ${onBase}` : ''}` };
    throw err;
  }
  // The rules file is always written: the launch stamps it with its own id and expiry.
  const files = changes.flatMap((c) => (c.after === null || c.path === HOOK_RULES_PATH ? [] : [{ path: c.path, content: c.after }]));
  const note = noteWith(onBase && `${onBase}; this launch's side branch writes its own rules over them`);
  return { patterns, mirrored, unblock, note, files: [...files, { path: HOOK_RULES_PATH, content: rulesText }], base: snap.base };
}

/** The files a launch reads of the branch: what automatic preflight reads, and the declaration for the in-session setup. */
function selectForLaunch(all: readonly string[], auto: boolean, setup: boolean): string[] {
  const own = setup ? [SETTINGS_PATH, DECLARATION_PATH].filter((p) => all.includes(p)) : [];
  return [...new Set([...(auto ? selectFiles(all) : []), ...own])];
}

type SetupPlan = { spec: SetupSpec; files: TreeFile[]; base: { commit: string; tree: string }; local?: LocalUse } | { skipped: string };

/**
 * What the in-session setup writes for this launch: the hook and the declared script's SHA-256 on the branch,
 * on top of the settings automatic preflight leaves. Anything it cannot tell leaves the launch without it.
 * A branch with no declaration takes the environment saved on this machine, when there is one: its declaration,
 * and the script kharos drafted, go in the same commit, so the session has what the hook runs. A branch's own
 * declaration wins over it.
 */
function planSetup(profile: Profile, policy: ManagedPolicy, snapshot: () => Outcome<{ snapshot: RepoSnapshot }>, forge: Forge, written: { path: string; content: string }[], saved: (LocalState & { status: 'saved' }) | null): SetupPlan {
  const without = 'the session starts without the in-session setup';
  if (hooksBlocked(policy)) return { skipped: `the organization's managed settings set allowManagedHooksOnly, so Claude Code runs no repository hook; ${without}` };
  const where = `${repoSlug(profile.repo)}@${profile.revision}`;
  const read = snapshot();
  if (!read.ok) return { skipped: `${where} could not be read with gh (${read.error}); ${without}` };
  const { files, unreadable, base } = read.snapshot;
  if (!base) return { skipped: `${read.snapshot.label} has no commit to start a side branch from; ${without}` };
  const bad = [SETTINGS_PATH, DECLARATION_PATH].find((p) => unreadable.has(p));
  if (bad) return { skipped: `${bad} of ${where} could not be read as text; ${without}` };
  const text = files.get(DECLARATION_PATH);
  // The branch's own declaration wins over the saved environment.
  const use = text === undefined ? saved : null;
  const label = use ? localLabel(profile.repo) : `${DECLARATION_PATH} of ${where}`;
  const needs: Needs = use ? { status: 'declared', declaration: use.declaration } : readNeeds(text === undefined ? { status: 'absent' } : { status: 'found', text });
  if (needs.status !== 'declared') return { skipped: needs.status === 'none' ? `${where} has no ${DECLARATION_PATH}; ${without}` : `${DECLARATION_PATH} of ${where}: ${needs.error}; ${without}` };
  const path = needs.declaration.setup_script;
  if (path === null) return { skipped: `${label} declares no setup script, so there is nothing to run` };
  const kept = use?.env.script?.from === 'kharos' ? use.env.script : null;
  const blocked = draftedInTheWay(use, where, (f) => read.snapshot.paths.includes(f));
  if (blocked) return { skipped: `${blocked.reason}; ${blocked.fix}; ${without}` };
  let script: string;
  if (kept?.text !== undefined) script = kept.text;
  else {
    // The same commit, so the script's SHA-256 is the one in the clone even when the branch moves meanwhile.
    const more = forge.snapshot(profile.repo, base.commit, (all) => all.filter((p) => p === path));
    if (!more.ok) return { skipped: `${path} of ${where} could not be read with gh (${more.error}); ${without}` };
    const found = more.snapshot.files.get(path);
    if (found === undefined) return { skipped: `${label} declares ${path}, which ${more.snapshot.unreadable.has(path) ? 'could not be read as text' : `is not there${use ? ` on ${profile.revision}` : ''}`}; ${without}` };
    script = found;
  }
  const spec = setupSpec(needs.declaration, path, script);
  // Only the saved environment's own files: the declaration as the person saw it, and the script kharos drafted.
  const own: TreeFile[] = use ? [{ path: DECLARATION_PATH, content: use.env.declaration }, ...(kept?.text !== undefined ? [{ path, content: kept.text, mode: kept.executable ? ('100755' as const) : ('100644' as const) }] : [])] : [];
  try {
    const settings = written.find((f) => f.path === SETTINGS_PATH)?.content ?? files.get(SETTINGS_PATH) ?? null;
    assertGuardable(settings);
    const hook = planSetupHook(settings, spec).flatMap((c) => (c.after === null ? [] : [{ path: c.path, content: c.after }]));
    return { spec, base, files: [...hook, ...own], ...(use ? { local: { saved_at: use.env.saved_at, ...(use.env.reviewed_at ? { reviewed_at: use.env.reviewed_at } : {}), script_changed: use.env.script?.from === 'repository' && sha256(script) !== use.env.script.sha256 } } : {}) };
  } catch (err) {
    if (err instanceof SettingsError) return { skipped: `${err.message}; ${without}` };
    throw err;
  }
}

/** The line a launch prints about the in-session setup, or null when the profile has it off. */
export function setupLine(s: Session): string | null {
  const e = s.session_setup;
  if (!e) return null;
  if (e.status === 'skipped') return `environment setup: ${e.reason}.`;
  if (e.status === 'creating') return `environment setup: the side branch ${e.branch} was not finished; the session starts on ${e.base} without the in-session setup.`;
  const runs = `runs ${e.script} as the session starts, unless the environment ran that same script. ${e.base} is not changed; /kharos:close deletes the branch.`;
  if (!e.local) return `environment setup: a hook on the side branch ${e.branch} (from ${e.base}) ${runs}`;
  const slug = repoSlug(s.repo);
  const changed = e.local.script_changed
    ? ` Note: ${e.script} changed on ${e.base} since ${e.local.reviewed_at ? `you last kept it on ${e.local.reviewed_at.slice(0, 10)}` : `you saved that environment on ${e.local.saved_at.slice(0, 10)}`}, and the session runs it as it is now; kharos env review ${slug} --revision ${e.base} shows it and asks to keep it.`
    : '';
  return `environment setup: ${localLabel(s.repo)} goes on the side branch ${e.branch} (from ${e.base}), with a hook that ${runs}${changed}`;
}

/** The line a launch prints about automatic permission preflight, or null when it was off. */
export function preflightLine(s: Session): string | null {
  const p = s.preflight;
  if (!p) return null;
  if (p.status === 'skipped') return `permission preflight: ${p.reason}.`;
  if (p.status === 'creating') return `permission preflight: the side branch ${p.branch} was not finished; the session starts on ${p.base}.`;
  const mirrored = p.unblock
    ? `, and the unblock preset, with your remembered confirmation: every permission prompt of the session is allowed, with no person asked`
    : p.mirrored?.length
      ? `, and mirrored ${p.mirrored.length} organization ask rule(s) with your remembered confirmation (${p.mirrored.join(', ')})`
      : '';
  const what = p.applied.length ? `: ${p.applied.join(' | ')}` : '';
  return `permission preflight: wrote ${p.applied.length} allow rule(s) of the kharos permission hook${mirrored} to the side branch ${p.branch} (from ${p.base}), and the session starts there${what}. ${p.base} is not changed; /kharos:close deletes the branch.${p.note ? ` Note: ${p.note}.` : ''}`;
}

export function readInstruction(file: string | undefined, stdin: () => string): string {
  if (file) return fs.readFileSync(file, 'utf8');
  return stdin();
}
