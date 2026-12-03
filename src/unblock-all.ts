// `kharos permissions unblock-all`: everything kharos can free for this Claude account, in one step, after
// one confirmation. It is three parts, each with the guards it has on its own:
//   1. confirm   the unblock preset, confirmed for the organization's managed settings as they are now
//                (their fingerprint), refused when bypass mode is disabled or no copy of them can be read;
//   2. auto      automatic unblock: the side branch of each launch gets the preset (permission_hook,
//                preflight_auto and permission_unblock in this account's kharos configuration);
//   3. account   this account's sessions start in auto mode (permissions.defaultMode "auto" in its own user
//                settings), unavailable when the organization turns auto mode off.
// `show` says what they free and where each one stands, with the token of that exact change; `on` and `off`
// apply it only with that token, part by part in that order, skip what is on (or off) already, and stop at the
// first part that fails, saying which parts are on then. `on` records which parts it turned on, and the switches
// as they were, so `off` takes back only those and leaves what the person had set before as it was.
// With no copy of the organization's managed settings, parts 1 and 2 are not available, and `show` says why and the
// one check to make; it also offers a second token, for the same change with the person's statement that this account
// has no organization settings (--no-org-settings). With it the settings read as empty, with a fingerprint of their own,
// so a copy that appears later stops the preset until the person confirms again. kharos never fetches them itself.
// On a Pro or Max plan, which has no organization settings, the question offers unblock all with that statement,
// as a fact the plan settles; on any other plan, or one that cannot be read, the statement stays an option of its own.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ACCOUNT_AUTO_CAVEAT, ACCOUNT_AUTO_EFFECT, applyAccountMode, approveAccountMode, autoModeRefusal, planAccountMode, readAccountMode } from './account-mode.ts';
import { CommandError } from './commands.ts';
import { ConfigError, loadConfig, saveConfig, type Config } from './config.ts';
import { isObject, readState, writeJsonAtomic } from './fsutil.ts';
import { declaredEmpty, hooksBlocked, mirrorRefusal, noCopyText, type ManagedPolicy } from './managed-policy.ts';
import { confirmationState, describeConfirmation, forgetConfirmation, loadConfirmation, policyFingerprint, readAccountPolicy, saveConfirmation } from './org-confirmations.ts';
import { unblockOpens } from './permission-hook.ts';
import { listCall, type ListOption } from './preview.ts';
import { individualPlan, planName, type IndividualPlan } from './account.ts';
import { unifiedDiff } from './settings.ts';
import type { Paths } from './paths.ts';

export type PartId = 'confirm' | 'auto' | 'account';
export type UnblockTarget = 'on' | 'off';

export const UNBLOCK_ALL_SHOW = 'kharos permissions unblock-all show';
export const UNBLOCK_ALL_UNDO = 'kharos permissions unblock-all show off';
/** The short command a person types in Claude Code. */
export const UNBLOCK_ALL_SKILL = '/kharos:permissions';

/** The label of the option that shows the details and asks again: it is not an answer. */
export const DETAILS_LABEL = 'See the details first';
/** What the skill does when "See the details first" is picked. */
export const DETAILS_RUNS = 'nothing: write the details below as the last message of this turn, with no tool call after it, and ask this question again once the person answers';
/** The question setup and /kharos:permissions ask to turn unblock all on. */
export const UNBLOCK_ALL_QUESTION = 'How should cloud sessions handle permission prompts on this Claude account?';
/** What unblock all does on this computer, said word for word in the description of unblock all wherever it holds. */
export const ACCOUNT_AUTO_SENTENCE = 'every Claude Code session of this account on this computer starts in auto mode, not only kharos launches';

export interface Part {
  id: PartId;
  title: string;
  /** In effect as set now: the confirmation matches, the three switches are on, the account starts in auto mode. */
  on: boolean;
  /** `unblock-all on` turned it on and something of it is still set, which `off` takes back. */
  set: boolean;
  /** Why it cannot be on here, or null. */
  unavailable: string | null;
  /** Why it is off although it was set, such as managed settings that changed since the confirmation. */
  note: string | null;
}

const TITLE: Record<PartId, string> = {
  confirm: "the unblock preset, confirmed for the organization's managed settings as they are now",
  auto: 'automatic unblock: the side branch of each launch gets the unblock preset',
  account: "this account's sessions start in auto mode",
};

const SHORT: Record<PartId, string> = { confirm: 'the confirmation of the unblock preset', auto: 'automatic unblock', account: 'auto mode for the account' };

export interface UnblockAllState {
  policy: ManagedPolicy;
  config: Config;
  /** The account's user settings file, where auto mode is set. */
  accountFile: string;
  parts: Part[];
}

interface Switches {
  permission_hook: boolean;
  preflight_auto: boolean;
  permission_unblock: boolean;
}

/** The parts `unblock-all on` turned on, and the switches as they were before it, so `off` takes back only those. */
interface Before {
  parts: PartId[];
  /** Present while `auto` is among the parts. */
  config?: Switches;
}

const PART_IDS: readonly PartId[] = ['confirm', 'auto', 'account'];

function beforePath(paths: Paths): string {
  return path.join(paths.state, 'unblock-all.json');
}

function isSwitches(v: unknown): v is Switches {
  return isObject(v) && typeof v.permission_hook === 'boolean' && typeof v.preflight_auto === 'boolean' && typeof v.permission_unblock === 'boolean';
}

/** The record of the first builds of `unblock-all on`: the two switches it found, before it recorded the parts it turned on. */
interface EarlierBefore {
  permission_hook: boolean;
  preflight_auto: boolean;
}

function isEarlier(v: unknown): v is EarlierBefore {
  return isObject(v) && !('parts' in v) && typeof v.permission_hook === 'boolean' && typeof v.preflight_auto === 'boolean';
}

function readBefore(paths: Paths): Before | null {
  const v = readState<Before | EarlierBefore>(
    beforePath(paths),
    (v) =>
      isEarlier(v) ||
      (isObject(v) &&
        Array.isArray(v.parts) &&
        v.parts.every((id) => (PART_IDS as readonly unknown[]).includes(id)) &&
        (v.parts.includes('auto') ? isSwitches(v.config) : v.config === undefined)),
    'the parts unblock-all on turned on',
  );
  if (!v) return null;
  return isEarlier(v) ? { parts: ['auto'], config: { permission_hook: v.permission_hook, preflight_auto: v.preflight_auto, permission_unblock: false } } : v;
}

/** Records that `on` turned a part on (or that `off` took it back); the record goes once no part is left. */
function record(paths: Paths, id: PartId, turnedOn: boolean, config?: Switches): void {
  const b = readBefore(paths);
  const parts = PART_IDS.filter((p) => (p === id ? turnedOn : (b?.parts.includes(p) ?? false)));
  if (!parts.length) {
    fs.rmSync(beforePath(paths), { force: true });
    return;
  }
  const kept = parts.includes('auto') ? (b?.config ?? config) : undefined;
  writeJsonAtomic(beforePath(paths), { parts, ...(kept ? { config: kept } : {}) } satisfies Before);
}

/** Why the unblock preset is not available under this policy, or null. */
function presetRefusal(policy: ManagedPolicy): string | null {
  if (policy.status === 'absent') return "there is no copy of the organization's settings for this account, and kharos never guesses them";
  const refusal = mirrorRefusal(policy)?.replace(/^(mirroring is unavailable|refused): /, '') ?? null;
  return refusal ?? hooksBlocked(policy) ?? (policy.status === 'found' ? null : "the organization's managed settings cannot be read");
}

/** This account's kharos configuration, the defaults while it has none yet: the switches are written to it then. */
function loadedConfig(paths: Paths): Config {
  try {
    return loadConfig(paths).config;
  } catch (err) {
    if (err instanceof ConfigError) throw new CommandError(err.message);
    throw err;
  }
}

/** Where each of the three parts stands for this account now. */
export function readUnblockAll(paths: Paths, env: NodeJS.ProcessEnv, policy: ManagedPolicy = readAccountPolicy(paths, env), config: Config = loadedConfig(paths)): UnblockAllState {
  const preset = presetRefusal(policy);
  const turned = readBefore(paths)?.parts ?? [];
  const saved = loadConfirmation(paths, 'unblock');
  const undeclared = policy.status === 'found' && policy.noCopy && !loadConfirmation(paths, 'no-org-settings');
  const confirmed = undeclared ? ({ state: 'none' } as const) : confirmationState(saved, policy);
  const auto = config.permission_hook && config.preflight_auto && config.permission_unblock;
  const acct = readAccountMode(env);
  const acctAuto = !('error' in acct) && acct.mode === 'auto';
  const parts: Part[] = [
    {
      id: 'confirm',
      title: TITLE.confirm,
      on: confirmed.state === 'valid',
      set: turned.includes('confirm') && saved !== null,
      unavailable: preset,
      note: confirmed.state === 'changed' ? describeConfirmation(confirmed, 'unblock') : null,
    },
    {
      id: 'auto',
      title: TITLE.auto,
      on: auto,
      set: turned.includes('auto'),
      unavailable: preset,
      note: config.permission_unblock && !auto ? 'permission_unblock is on, but it does nothing until permission_hook and preflight_auto are on too' : null,
    },
    {
      id: 'account',
      title: TITLE.account,
      on: acctAuto,
      set: turned.includes('account') && acctAuto,
      unavailable: autoModeRefusal(policy) ?? ('error' in acct ? `${acct.file} cannot be read (${acct.error})` : null),
      note: null,
    },
  ];
  return { policy, config, accountFile: acct.file, parts };
}

export type Overall = 'on' | 'partly' | 'off';

/** All on, partly on, or off, in one line that names what is missing and why. */
export function describeUnblockAll(parts: readonly Part[]): { overall: Overall; text: string } {
  const working = parts.filter((p) => p.on && !p.unavailable);
  if (working.length === parts.length) return { overall: 'on', text: 'on: all three parts (the unblock preset confirmed, automatic unblock, auto mode for the account)' };
  const inert = parts.filter((p) => p.on && p.unavailable);
  const missing = parts.filter((p) => !p.on);
  const why = (p: Part) => (p.unavailable ? ` (not available: ${p.unavailable})` : p.note ? ` (${p.note})` : '');
  if (working.length === 0 && inert.length === 0) {
    const out = missing.filter((p) => p.unavailable);
    return { overall: 'off', text: `off: none of the three parts is on${out.length ? `; not available here: ${out.map((p) => `${SHORT[p.id]} (${p.unavailable})`).join('; ')}` : ''}` };
  }
  return {
    overall: 'partly',
    text: [
      `partly on: on: ${working.map((p) => SHORT[p.id]).join(', ') || 'nothing in effect'}`,
      ...(inert.length ? [`set but without effect: ${inert.map((p) => `${SHORT[p.id]}${why(p)}`).join('; ')}`] : []),
      ...(missing.length ? [`missing: ${missing.map((p) => `${SHORT[p.id]}${why(p)}`).join('; ')}`] : []),
    ].join('; '),
  };
}

interface Plan {
  target: UnblockTarget;
  state: UnblockAllState;
  /** The parts this change turns on (or takes back), in order. */
  todo: PartId[];
  account: { file: string; before: string | null; after: string; token: string; summary: string } | null;
  /** Why the account part cannot be taken back here, for off. */
  accountProblem: string | null;
  before: Before | null;
  token: string | null;
}

/**
 * The policy for a change made with the person's statement that this account has no organization settings: empty,
 * with a fingerprint of the absent copy. Refused when there is a copy, which kharos reads instead.
 */
export function withNoOrgSettings(policy: ManagedPolicy, declared: boolean): ManagedPolicy {
  if (!declared || (policy.status === 'found' && policy.noCopy)) return policy;
  if (policy.status === 'absent') return declaredEmpty(policy.file);
  throw new CommandError(
    `--no-org-settings is only for an account with no copy of the organization's settings, and there is one at ${policy.file}${policy.status === 'unreadable' ? ` (it cannot be read: ${policy.error})` : ', which kharos reads instead'}; nothing was changed`,
  );
}

/** The check to make, and what the statement means, while there is no copy of the organization's settings. */
function noCopyLines(file: string): string[] {
  return [
    `No copy of the organization's settings: ${noCopyText(file)}.`,
    '  Check first: open an interactive Claude Code session with this account (it downloads the organization\'s settings when it starts, and keeps a copy there when there are any), then show this again.',
  ];
}

function token(fields: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(fields)).digest('hex').slice(0, 12);
}

function plan(paths: Paths, env: NodeJS.ProcessEnv, target: UnblockTarget, policy: ManagedPolicy): Plan {
  const state = readUnblockAll(paths, env, policy);
  const { config, parts } = state;
  const before = readBefore(paths);
  let todo: PartId[];
  let account: Plan['account'] = null;
  let accountProblem: string | null = null;
  if (target === 'on') {
    todo = parts.filter((p) => !p.on && !p.unavailable).map((p) => p.id);
    if (todo.includes('account')) {
      const a = planAccountMode(paths, env, 'auto', policy);
      if (a.after && a.token) account = { file: a.file, before: a.before, after: a.after, token: a.token, summary: a.summary };
    }
  } else {
    todo = parts.filter((p) => p.set).map((p) => p.id);
    if (todo.includes('account')) {
      try {
        const a = planAccountMode(paths, env, 'off', policy);
        if (a.after !== null && a.token) account = { file: a.file, before: a.before, after: a.after, token: a.token, summary: a.summary };
      } catch (err) {
        if (!(err instanceof CommandError)) throw err;
        accountProblem = err.message;
        todo = todo.filter((id) => id !== 'account');
      }
    }
  }
  const t = todo.length
    ? token({
        target,
        todo,
        fingerprint: policy.status === 'found' ? policyFingerprint(policy) : null,
        account: account?.token ?? null,
        config: [config.permission_hook, config.preflight_auto, config.permission_unblock],
        before,
      })
    : null;
  return { target, state, todo, account, accountProblem, before, token: t };
}

function stateWord(p: Part, todo: readonly PartId[], target: UnblockTarget): string {
  if (target === 'on') {
    if (p.on && p.unavailable) return `set, but without effect: ${p.unavailable}`;
    if (p.on) return 'on already';
    if (p.unavailable) return `not available here: ${p.unavailable}; it stays off`;
    return `off now${p.note ? ` (${p.note})` : ''}; this turns it on`;
  }
  if (todo.includes(p.id)) return 'set now; this takes it back';
  return p.on ? 'not turned on by `kharos permissions unblock-all on`; it stays as it is' : 'off already';
}

function onLines(p: Plan, paths: Paths): string[] {
  const { policy, parts } = p.state;
  const [confirm, auto, account] = parts as [Part, Part, Part];
  const fp = policy.status === 'found' ? ` (fingerprint ${policyFingerprint(policy)})` : '';
  const declared = policy.status === 'found' && policy.noCopy ? loadConfirmation(paths, 'no-org-settings') : null;
  const lines = [
    `kharos permissions unblock-all: frees every permission prompt kharos can free for this Claude account, in one step, after you confirm once.`,
    `now ${describeUnblockAll(parts).text}`,
    ...(policy.status === 'absent' ? noCopyLines(policy.file) : []),
    ...(policy.status === 'found' && policy.noCopy
      ? [
          declared
            ? `The organization's settings: none for this account, as you confirmed on ${declared.confirmed_at.slice(0, 10)}; there is no copy at ${policy.file}, so kharos reads them as empty (0 ask rules, 0 deny rules) and asks again when a copy appears.`
            : `With your statement that this account has no organization settings: there is no copy at ${policy.file}, so kharos reads them as empty (0 ask rules, 0 deny rules) from now on, and when a copy appears there it stops applying the preset until you confirm again.`,
        ]
      : []),
    'In this order:',
    `  1. ${confirm.title}${fp}: ${stateWord(confirm, p.todo, 'on')}`,
    `  2. ${auto.title} (permission_hook, preflight_auto and permission_unblock in ${paths.config}): ${stateWord(auto, p.todo, 'on')}`,
    `  3. ${account.title} (permissions.defaultMode "auto" in ${p.state.accountFile}): ${stateWord(account, p.todo, 'on')}`,
  ];
  if (p.todo.includes('confirm') || p.todo.includes('auto')) {
    lines.push(
      'What the unblock preset frees, in every cloud session kharos launches:',
      ...unblockOpens(policy).map((l) => `  ${l}`),
      "  at each launch kharos writes the preset to a side branch kharos/<id>, made from the branch the profile launches from, and the session starts there; that branch never changes, and /kharos:close deletes the side branch",
      "  when the organization's managed settings change, kharos stops applying the preset until you confirm again, with this same command",
    );
  }
  if (p.todo.includes('account')) {
    lines.push(`What auto mode for the account frees: ${ACCOUNT_AUTO_EFFECT}; launches need no approval prompt, ${ACCOUNT_AUTO_CAVEAT}.`);
    if (p.account) lines.push(`The change to ${p.account.file}:`, unifiedDiff(p.account.before, p.account.after, path.basename(p.account.file)));
  }
  return lines;
}

function switchesText(s: Switches): string {
  const w = (v: boolean) => (v ? 'on' : 'off');
  return `permission_hook ${w(s.permission_hook)}, preflight_auto ${w(s.preflight_auto)} and permission_unblock ${w(s.permission_unblock)}`;
}

function offLines(p: Plan, paths: Paths): string[] {
  const [confirm, auto, account] = p.state.parts as [Part, Part, Part];
  const b = p.before?.config;
  const restore = b ? `; ${switchesText(b)}, as they were before \`kharos permissions unblock-all on\`` : '';
  const lines = [
    'kharos permissions unblock-all off: takes back what `kharos permissions unblock-all on` turned on, and leaves what was set before it as it is, in this order:',
    `  1. forgets your confirmation of the unblock preset${loadConfirmation(paths, 'no-org-settings') ? ', and your statement that this account has no organization settings' : ''}: ${stateWord(confirm, p.todo, 'off')}`,
    `  2. turns automatic unblock off (in ${paths.config}${restore}): ${stateWord(auto, p.todo, 'off')}`,
    `  3. this account's sessions start as before: ${p.accountProblem ? `cannot be taken back here: ${p.accountProblem}` : stateWord(account, p.todo, 'off')}`,
    'Afterwards cloud sessions wait at permission prompts until a person answers them, and each launch asks for your approval again.',
    'A branch that has the unblock preset committed in its own kharos permission hook keeps it until it is removed there; /kharos:doctor names such a branch.',
  ];
  if (p.account) lines.push(p.account.summary, unifiedDiff(p.account.before, p.account.after, path.basename(p.account.file)));
  return lines;
}

/** What `on` (or `off`) would change: the question that asks it, with every part in plain words in its details, and the command with the token of each change. */
export function showUnblockAll(paths: Paths, env: NodeJS.ProcessEnv, target: UnblockTarget, policy: ManagedPolicy = readAccountPolicy(paths, env), planId: string | null = null): string {
  const v = preview(paths, env, target, policy, planId);
  const question = permissionsQuestion(v, target);
  return question.length ? [...question, '', ...v.commands].join('\n') : [v.details, ...v.commands].join('\n');
}

/** Everything a question about unblock all needs: the details, the tokens, where each part stands, and the plan. */
export interface UnblockAllView {
  /** What "See the details first" shows: every part, where it stands, what it frees and what it writes. */
  details: string;
  /** The commands with the token of each change, which the person never needs to read. */
  commands: string[];
  /** The token of the change, or null when there is nothing to change. */
  token: string | null;
  /** The token of the same change with the statement that this account has no organization settings, offered while there is no copy of them. */
  noOrgSettings: string | null;
  parts: Part[];
  policy: ManagedPolicy;
  /** The parts this change turns on (or takes back). */
  todo: PartId[];
  /** Why the account part cannot be taken back here, for off. */
  accountProblem: string | null;
  /** The plan as `claude auth status` names it, or null when it cannot be read. */
  plan: string | null;
  /** The plan of one person this account is on, while the statement is offered: unblock all then makes the statement, which the plan settles. */
  planStatement: IndividualPlan | null;
}

/** Why the unblock preset is left out, as the end of "Cloud sessions still stop at prompts, because ...". */
function presetCause(policy: ManagedPolicy, again: string): string | null {
  if (policy.status === 'absent') return `kharos has no copy of your organization's settings on this computer: open Claude Code once in a terminal with this account, then ${again}`;
  if (policy.status === 'unreadable') return "the copy of your organization's settings on this computer cannot be read";
  if (policy.bypassDisabled) return 'your organization does not let its ask rules be skipped';
  if (policy.managedHooksOnly) return "your organization lets only its own hooks run, so kharos's hook never answers them";
  return null;
}

function count(n: number, what: string): string {
  return `${n} ${what}${n === 1 ? '' : 's'}`;
}

/** The organization's rules unblock all answers and leaves, after "with nobody asked". */
function rulesText(policy: ManagedPolicy): string {
  if (policy.status !== 'found' || policy.noCopy) return '';
  const ask = policy.ask.length ? `, including the ${count(policy.ask.length, 'ask rule')} of your organization` : '';
  const stay = policy.deny.length === 1 ? 'stays' : 'stay';
  const deny = policy.deny.length ? ` (${policy.ask.length ? 'its' : "your organization's"} ${count(policy.deny.length, 'deny rule')} ${stay})` : '';
  return `${ask}${deny}`;
}

/** What picking unblock all does, in plain words: in the cloud, on this computer, what the person says, and the undo. */
function unblockDescription(v: UnblockAllView, statement: boolean, again: string): string {
  const [confirm, , account] = v.parts as [Part, Part, Part];
  const undo = `Undo: ${UNBLOCK_ALL_SKILL} off.`;
  if (!statement && confirm.unavailable) {
    return `Here it does only part of it: ${ACCOUNT_AUTO_SENTENCE}, so launches need no approval prompt. Cloud sessions still stop at prompts, because ${presetCause(v.policy, again) ?? confirm.unavailable}. ${undo}`;
  }
  const out = [`Cloud sessions never stop at a permission prompt: every prompt is allowed, for any tool, with nobody asked${statement ? '' : rulesText(v.policy)}.`];
  if (account.unavailable) out.push(autoModeRefusal(v.policy) ? 'Your organization turns auto mode off, so sessions on this computer start as they do now.' : `Auto mode for this account is left out here: ${account.unavailable}.`);
  else out.push(account.on ? `As now, ${ACCOUNT_AUTO_SENTENCE}.` : `Also, ${ACCOUNT_AUTO_SENTENCE}.`);
  if (statement && v.planStatement) out.push(`Picking it also says no company manages this account, which matches its ${planName(v.planStatement)} plan.`);
  else if (v.policy.status === 'found' && v.policy.noCopy) out.push('kharos asks again if organization settings appear on this computer.');
  else if (v.policy.status === 'found') out.push('kharos asks again when your organization changes its rules.');
  out.push(undo);
  return out.join(' ');
}

/** The statement, as its own option, on a plan that does not settle it: the person's word, which kharos cannot check. */
function statementDescription(v: UnblockAllView, afterUnblock: boolean): string {
  const who = v.plan ? `this ${planName(v.plan)} account` : 'this account';
  return afterUnblock
    ? `Only when you know it. Does all of unblock all on your word that ${who} has no organization settings, which kharos cannot check. If such settings show up later, kharos stops and asks again.`
    : `Only when you know it: on your word that ${who} has no organization settings, which kharos cannot check, cloud sessions never stop at a permission prompt: every prompt is allowed, for any tool, with nobody asked. If such settings show up later, kharos stops and asks again. Undo: ${UNBLOCK_ALL_SKILL} off.`;
}

function keepDescription(parts: readonly Part[]): string {
  const [confirm, auto] = parts as [Part, Part, Part];
  return confirm.on && auto.on && !confirm.unavailable && !auto.unavailable
    ? 'Nothing changes: what is on now stays on.'
    : 'Nothing changes. A cloud session waits at each permission prompt until you answer on its page, and kharos tells you when one waits.';
}

/** How an option of the question to turn unblock all on runs, for setup or for /kharos:permissions. */
export interface UnblockAllRuns {
  unblock: (token: string, statement: boolean) => string;
  keep: string;
  /** What the person runs again once the organization's settings are on this computer. */
  again: string;
}

/**
 * The options of the question to turn unblock all on, as a list: unblock all first, recommended, whenever it has a
 * change of its own; on a plan of one person with no copy of the organization's settings it makes the statement that
 * the account has none, which the plan settles. Otherwise the statement is an option of its own, after the others and
 * never recommended, since kharos cannot check it. Keep prompts, then the details, which answer nothing. Empty when
 * there is nothing to change. `recommendKeep` labels keep prompts recommended when unblock all is not offered.
 */
export function unblockAllOptions(v: UnblockAllView, runs: UnblockAllRuns, recommendKeep: boolean): ListOption[] {
  if (!v.token && !v.noOrgSettings) return [];
  const first = v.planStatement && v.noOrgSettings ? { token: v.noOrgSettings, statement: true } : v.token ? { token: v.token, statement: false } : null;
  const options: ListOption[] = [];
  if (first) options.push({ label: 'Unblock all', recommended: true, runs: runs.unblock(first.token, first.statement), description: unblockDescription(v, first.statement, runs.again) });
  options.push({ label: 'Keep prompts', ...(!first && recommendKeep ? { recommended: true } : {}), runs: runs.keep, description: keepDescription(v.parts) });
  if (v.noOrgSettings && !v.planStatement) options.push({ label: 'No organization settings', runs: runs.unblock(v.noOrgSettings, true), description: statementDescription(v, !!first) });
  options.push({ label: DETAILS_LABEL, runs: DETAILS_RUNS, description: 'Not an answer. Shows every setting, rule and file behind unblock all, then asks this again.' });
  return options;
}

/** What taking unblock all back changes, in plain words. */
function offDescription(v: UnblockAllView): string {
  const changes = [
    ...(v.todo.includes('confirm') || v.todo.includes('auto') ? ['cloud sessions wait at each permission prompt again until you answer'] : []),
    ...(v.todo.includes('account') ? ['each launch asks for your approval again'] : []),
  ].join(', and ');
  return [
    ...(changes ? [`${changes.charAt(0).toUpperCase()}${changes.slice(1)}.`] : []),
    'Your settings go back to what they were before unblock all.',
    ...(v.accountProblem ? ['Auto mode for this account cannot be taken back here; the details say why.'] : []),
  ].join(' ');
}

/** The question /kharos:permissions asks, as `show` prints it for the skill to copy; empty when there is nothing to change. */
export function permissionsQuestion(v: UnblockAllView, target: UnblockTarget): string[] {
  if (target === 'off') {
    if (!v.token) return [];
    const options: ListOption[] = [
      { label: 'Yes, turn it off', runs: `kharos permissions unblock-all off --expect ${v.token}`, description: offDescription(v) },
      { label: 'Keep it on', runs: 'nothing: nothing changes', description: 'Nothing changes.' },
      { label: DETAILS_LABEL, runs: DETAILS_RUNS, description: 'Not an answer. Shows each setting that goes back, then asks this again.' },
    ];
    return listCall('Turn unblock all off for this Claude account?', options, v.details, 'Permissions');
  }
  const options = unblockAllOptions(v, { unblock: (t, s) => `kharos permissions unblock-all on${s ? ' --no-org-settings' : ''} --expect ${t}`, keep: 'nothing: nothing changes', again: `run ${UNBLOCK_ALL_SKILL} again` }, false);
  return options.length ? listCall(UNBLOCK_ALL_QUESTION, options, v.details, 'Permissions') : [];
}

/** The same change with the statement that this account has no organization settings: offered only while there is no copy of them. */
function noOrgSettings(paths: Paths, env: NodeJS.ProcessEnv, policy: ManagedPolicy, planStatement: IndividualPlan | null): { plan: Plan; lines: string[]; command: string } | null {
  if (policy.status !== 'absent') return null;
  const empty = declaredEmpty(policy.file);
  const p = plan(paths, env, 'on', empty);
  if (!p.token) return null;
  const lines = [
    '',
    `If there is still no copy after that check, and this account has no organization settings, say so in this same confirmation instead: kharos then reads them as empty (0 ask rules, 0 deny rules; fingerprint ${policyFingerprint(empty)}), so the unblock preset and automatic unblock are available too; if a copy appears at ${policy.file} later, kharos stops applying the preset until you confirm again. Choose this only when you know the account has no organization settings: kharos cannot check it.`,
  ];
  if (p.todo.includes('confirm') || p.todo.includes('auto')) {
    lines.push('With that statement, the unblock preset frees, in every cloud session kharos launches:', ...unblockOpens(empty).map((l) => `  ${l}`), '  at each launch kharos writes the preset to a side branch kharos/<id>, and /kharos:close deletes it');
  }
  if (p.todo.includes('account')) lines.push(`and this account's sessions start in auto mode, with the change to its settings shown above.`);
  const settled = planStatement ? `, which its ${planName(planStatement)} plan settles` : '';
  const command = `change ${p.token}, with the statement "this account has no organization settings"${settled}: nothing changes until the person confirms it, that statement included; then run \`kharos permissions unblock-all on --no-org-settings --expect ${p.token}\`. \`${UNBLOCK_ALL_UNDO}\` shows how to take back what it turns on, the statement included.`;
  return { plan: p, lines, command };
}

/**
 * What `show` says, with the token it names (null when there is nothing to change) and where each part stands;
 * `noOrgSettings` is the token of the same change with the statement that this account has no organization settings,
 * while there is no copy of them. On a plan of one person (`planId`, as `claude auth status` names it), the details
 * are those of that change, since unblock all makes the statement there.
 */
export function preview(paths: Paths, env: NodeJS.ProcessEnv, target: UnblockTarget, policy: ManagedPolicy = readAccountPolicy(paths, env), planId: string | null = null): UnblockAllView {
  const p = plan(paths, env, target, policy);
  const individual = target === 'on' ? individualPlan(planId) : null;
  const alt = target === 'on' ? noOrgSettings(paths, env, policy, individual) : null;
  const planStatement = alt ? individual : null;
  const commands: string[] = [];
  let lines: string[];
  if (alt && planStatement) {
    lines = [
      `This account is on the ${planName(planStatement)} plan, and only Team and Enterprise plans have organization settings, so unblock all here comes with the statement that this account has none.`,
      ...onLines(alt.plan, paths),
    ];
  } else {
    lines = target === 'on' ? onLines(p, paths) : offLines(p, paths);
    if (!p.token) {
      if (target === 'off') lines.push('nothing to take back.');
      else if (alt) lines.push('without that statement, nothing to change: every part that is available here is on already.');
      else if (describeUnblockAll(p.state.parts).overall === 'on') lines.push(`nothing to change: all of it is on. \`${UNBLOCK_ALL_UNDO}\` shows how to take back what \`kharos permissions unblock-all on\` turned on.`);
      else lines.push(`nothing to change: every part that is available here is on already. \`${UNBLOCK_ALL_UNDO}\` shows how to take back what \`kharos permissions unblock-all on\` turned on.`);
    } else {
      commands.push(
        target === 'on'
          ? `change ${p.token}: nothing changes until the person confirms it; then run \`kharos permissions unblock-all on --expect ${p.token}\`. \`${UNBLOCK_ALL_UNDO}\` shows how to take back what it turns on.`
          : `change ${p.token}: nothing changes until the person confirms it; then run \`kharos permissions unblock-all off --expect ${p.token}\`.`,
      );
    }
    if (alt) lines.push(...alt.lines);
  }
  if (alt) commands.push(alt.command);
  return {
    details: lines.join('\n'),
    commands,
    token: p.token,
    noOrgSettings: alt?.plan.token ?? null,
    parts: p.state.parts,
    policy,
    todo: p.todo,
    accountProblem: p.accountProblem,
    plan: planId,
    planStatement,
  };
}

/** The token a `show` printed, checked against everything as it is now; throws, having changed nothing, when it no longer matches. */
export function approveUnblockAll(paths: Paths, env: NodeJS.ProcessEnv, target: UnblockTarget, expect: string | undefined, policy: ManagedPolicy = readAccountPolicy(paths, env)): Plan {
  if (!expect) throw new CommandError(`--expect needs the change token that \`kharos permissions unblock-all show${target === 'off' ? ' off' : ''}\` printed, so only what the person confirmed changes`);
  const p = plan(paths, env, target, policy);
  if (p.token !== null && p.token !== expect) {
    throw new CommandError(
      `this is not what that token was made from (the organization's managed settings, the kharos configuration or the account's settings changed, or the token was for another change); nothing was changed. Run \`kharos permissions unblock-all show${target === 'off' ? ' off' : ''}\` again.`,
    );
  }
  return p;
}

/** Turns on, or takes back, every part in order; each part that fails stops the rest, and the error says which parts are on. */
export function applyUnblockAll(paths: Paths, env: NodeJS.ProcessEnv, target: UnblockTarget, expect: string | undefined, now: number, policy: ManagedPolicy = readAccountPolicy(paths, env)): string {
  const p = approveUnblockAll(paths, env, target, expect, policy);
  const out: string[] = [];
  const steps: Record<PartId, () => string> =
    target === 'on'
      ? {
          confirm: () => {
            const policy = p.state.policy;
            if (policy.status !== 'found') throw new CommandError("the organization's managed settings cannot be read");
            if (policy.noCopy && !loadConfirmation(paths, 'no-org-settings')) saveConfirmation(paths, 'no-org-settings', policy, now);
            const c = saveConfirmation(paths, 'unblock', policy, now);
            record(paths, 'confirm', true);
            return policy.noCopy
              ? `confirmed that this account has no organization settings, read as empty while there is no copy at ${policy.file}, and the unblock preset for them, with fingerprint ${c.fingerprint}; kharos asks again when a copy appears`
              : `confirmed the unblock preset for the organization's managed settings with fingerprint ${c.fingerprint}; kharos asks again when they change`;
          },
          auto: () => {
            const c = loadedConfig(paths);
            record(paths, 'auto', true, { permission_hook: c.permission_hook, preflight_auto: c.preflight_auto, permission_unblock: c.permission_unblock });
            saveConfig(paths, { ...c, permission_hook: true, preflight_auto: true, permission_unblock: true });
            return `permission_hook, preflight_auto and permission_unblock are on in ${paths.config}: each launch gets the unblock preset on a side branch kharos/<id>, while your confirmation matches the organization's managed settings`;
          },
          account: () => {
            const done = applyAccountMode(paths, env, approveAccountMode(paths, env, 'auto', p.account?.token, p.state.policy), `\`${UNBLOCK_ALL_UNDO}\``);
            record(paths, 'account', true);
            return done;
          },
        }
      : {
          confirm: () => {
            const forgot = forgetConfirmation(paths, 'unblock');
            const statement = forgetConfirmation(paths, 'no-org-settings') ? ', and your statement that this account has no organization settings' : '';
            const done = forgot ? `forgot your confirmation of the unblock preset${statement}` : `no confirmation of the unblock preset was remembered${statement ? `; forgot your statement that this account has no organization settings` : ''}`;
            record(paths, 'confirm', false);
            return done;
          },
          auto: () => {
            const b = p.before?.config as Switches;
            saveConfig(paths, { ...loadedConfig(paths), ...b });
            record(paths, 'auto', false);
            return `${switchesText(b)} in ${paths.config} again, as before`;
          },
          account: () => {
            const done = applyAccountMode(paths, env, approveAccountMode(paths, env, 'off', p.account?.token, p.state.policy), `\`${UNBLOCK_ALL_UNDO}\``);
            record(paths, 'account', false);
            return done;
          },
        };
  const parts = p.state.parts;
  for (const [i, part] of parts.entries()) {
    const n = `${i + 1}. ${SHORT[part.id]}`;
    if (!p.todo.includes(part.id)) {
      if (target === 'off' && part.id === 'account' && p.accountProblem) out.push(`${n}: not taken back: ${p.accountProblem}`);
      else if (target === 'on' && part.unavailable && !part.on) out.push(`${n}: skipped, not available here: ${part.unavailable}`);
      else if (target === 'off' && part.on) out.push(`${n}: left as it is: \`kharos permissions unblock-all on\` did not turn it on`);
      else out.push(`${n}: ${target === 'on' ? 'on already' : 'off already'}`);
      continue;
    }
    try {
      out.push(`${n}: ${steps[part.id]()}`);
    } catch (err) {
      if (!(err instanceof Error)) throw err;
      const now2 = describeUnblockAll(readUnblockAll(paths, env, policy).parts).text;
      throw new CommandError(
        [
          ...out,
          `${n}: failed: ${(err as Error).message}`,
          `stopped there; the parts after it were not touched. Now ${now2}.`,
          `Fix what failed, then run \`kharos permissions unblock-all show${target === 'off' ? ' off' : ''}\` again${target === 'on' ? `, or \`${UNBLOCK_ALL_UNDO}\` to take back what is on` : ''}.`,
        ].join('\n'),
      );
    }
  }
  if (p.todo.length === 0) out.push(target === 'on' ? 'nothing to change.' : 'nothing to take back.');
  const after = describeUnblockAll(readUnblockAll(paths, env, policy).parts).text;
  out.push(`now ${after}.`);
  if (target === 'on') out.push(`\`kharos permissions approvals\` lists what the preset allowed; \`${UNBLOCK_ALL_UNDO}\` shows how to take back what it turned on.`);
  return out.join('\n');
}
