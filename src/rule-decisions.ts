// The person's answer to each wide rule automatic preflight found, remembered by repository so each is asked once.
// A wide rule is a prefix rule for a program off the hook's short list, or an allow pattern with a `*`: either
// can be made to run any command, so automatic preflight applies one only after the person confirmed it:
//   confirmed  applied at each launch of the repository from then on, and marked confirmed in the rules file,
//              so the hook counts it;
//   declined   listed for review and never applied, and not asked again.
// `kharos permissions rules` lists both, and `revoke` forgets an answer, so the rule is asked again at the next
// launch. Only a person's explicit command records an answer: no launch, headless or not, ever does.

import crypto from 'node:crypto';
import { normalizeRepo, repoSlug } from './config.ts';
import { CommandError } from './commands.ts';
import { isObject, readState, withLock, writeJsonAtomic } from './fsutil.ts';
import type { Paths } from './paths.ts';

export type RuleDecision = 'confirmed' | 'declined';

export interface RuleAnswer {
  decision: RuleDecision;
  at: string;
}

/** The answers for one repository, by rule. */
export type RepoDecisions = Record<string, RuleAnswer>;

type Book = Record<string, RepoDecisions>;

function oneAnswer(v: unknown): boolean {
  return isObject(v) && (v.decision === 'confirmed' || v.decision === 'declined') && typeof v.at === 'string';
}

function loadBook(paths: Paths): Book {
  const valid = (v: unknown) => isObject(v) && Object.values(v).every((r) => isObject(r) && Object.values(r).every(oneAnswer));
  return readState<Book>(paths.ruleDecisions, valid, 'answers by repository and rule (decision, at)') ?? {};
}

/** The answers the person gave for a repository's wide rules. */
export function loadRuleDecisions(paths: Paths, repo: string): RepoDecisions {
  return loadBook(paths)[normalizeRepo(repo)] ?? {};
}

/** The token that names one wide rule of one repository, so a command records the answer to the rule the person saw. */
export function ruleToken(repo: string, rule: string): string {
  return crypto.createHash('sha256').update(`${normalizeRepo(repo)}\u0000${rule}`).digest('hex').slice(0, 12);
}

function shellQuote(s: string): string {
  return /^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}

/** ` --account <name>` when the answer belongs to a declared account other than the one in use, else nothing. */
function onAccount(account: string | undefined): string {
  return account === undefined ? '' : ` --account ${shellQuote(account)}`;
}

/** The command that records an answer, as the preflight prints it, on the account whose launches read it. */
export function answerCommand(decision: 'confirm' | 'decline', repo: string, rule: string, account?: string): string {
  return `kharos permissions rules ${decision} ${shellQuote(rule)} --repo ${repoSlug(repo)}${onAccount(account)} --expect ${ruleToken(repo, rule)}`;
}

/** Records the person's answer for a wide rule; the token must be the one the preflight printed for it. */
export function answerRule(paths: Paths, repo: string, rule: string, decision: RuleDecision, expect: string | undefined, now: number, account?: string): string {
  if (!expect) throw new CommandError(`--expect needs the token the permission preflight printed for ${rule}, so only the rule the person saw is answered`);
  if (expect !== ruleToken(repo, rule)) throw new CommandError(`the token ${expect} is not the one for ${rule} on ${repoSlug(repo)}: run the command the permission preflight printed, exactly`);
  const key = normalizeRepo(repo);
  withLock(paths.ruleDecisions, () => {
    const book = loadBook(paths);
    writeJsonAtomic(paths.ruleDecisions, { ...book, [key]: { ...(book[key] ?? {}), [rule]: { decision, at: new Date(now).toISOString() } } });
  });
  const revoke = `kharos permissions rules revoke ${shellQuote(rule)} --repo ${repoSlug(repo)}${onAccount(account)}`;
  return decision === 'confirmed'
    ? `confirmed ${rule} for ${repoSlug(repo)}: automatic preflight applies it at each launch from now on, and it allows any command it covers in this repository's cloud sessions; \`${revoke}\` takes it back`
    : `declined ${rule} for ${repoSlug(repo)}: it stays listed for review, is never applied, and is not asked again; \`${revoke}\` forgets the answer`;
}

/** Forgets the answer for a rule, so the next launch asks again; true when there was one. */
export function revokeRule(paths: Paths, repo: string, rule: string): boolean {
  const key = normalizeRepo(repo);
  return withLock(paths.ruleDecisions, () => {
    const book = loadBook(paths);
    if (!book[key]?.[rule]) return false;
    const rest = { ...book[key] };
    delete rest[rule];
    const next = { ...book, [key]: rest };
    if (Object.keys(rest).length === 0) delete next[key];
    writeJsonAtomic(paths.ruleDecisions, next);
    return true;
  });
}

/** The answers recorded, for one repository or all of them. */
export function formatRuleDecisions(paths: Paths, repo: string | null): string {
  const book = loadBook(paths);
  const keys = repo === null ? Object.keys(book).sort() : [normalizeRepo(repo)].filter((k) => book[k]);
  const lines: string[] = [];
  for (const k of keys) {
    const answers = Object.entries(book[k] ?? {}).sort(([a], [b]) => a.localeCompare(b));
    if (answers.length === 0) continue;
    lines.push(`${repoSlug(k)}:`);
    for (const [rule, a] of answers) lines.push(`  ${a.decision === 'confirmed' ? 'confirmed' : 'declined '}  ${rule}  (${a.at.slice(0, 10)})`);
  }
  if (lines.length === 0) return `no wide rule was confirmed or declined${repo === null ? '' : ` for ${repoSlug(repo)}`}; a launch with automatic preflight asks about each one it finds`;
  lines.push('confirmed rules are applied at each launch and allow any command they cover; `kharos permissions rules revoke <rule> --repo <owner/name>` forgets an answer, and the next launch asks again');
  return lines.join('\n');
}
