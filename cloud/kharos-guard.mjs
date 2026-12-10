#!/usr/bin/env node
// kharos guard, version 1. kharos writes this file as .claude/hooks/kharos-guard.mjs on the side branch
// of each launch, in the same commit as the hooks it puts in the session: do not edit it there.
//
// That commit belongs to one session and must never reach the branch the launch started from: merged, its
// hooks would run in every cloud session on that branch, for anyone. The session is told to take it out
// before it opens a pull request; this hook makes sure it did. Claude Code runs it as a PreToolUse hook
// before each Bash call and each pull request tool of a GitHub connector, and only in cloud sessions
// (CLAUDE_CODE_REMOTE=true). It refuses, with what to do instead:
//
// - a pull request whose head carries a commit that changes kharos's hook files (`gh pr create`,
//   `gh api` posting to a repository's pulls, `hub pull-request`, a connector tool that creates one);
// - a `git push` into the launch branch that carries one.
//
// A push of any other branch goes through, so the session can save its work in progress while kharos's
// hooks stay in its working tree. Everything else says nothing. It also says nothing once the launch's
// time is over (`--expires`), so a copy that reached another branch stops acting by itself.
//
// No dependency, Node.js 18 or newer. The functions are exported so kharos tests them.

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const GUARD_VERSION = 1;

/** The start of every refusal, so a reader of the session log can tell them apart. */
export const GUARD_PREFIX = 'Refused by the kharos guard';

/**
 * The files kharos writes for one session, as git pathspecs: a commit that changes one of them is kharos's
 * own, or carries its content.
 */
export const KHAROS_PATHSPECS = [':(glob).claude/hooks/kharos-*.mjs', '.claude/kharos-permissions.json', '.claude/kharos-setup.json'];

/**
 * @typedef {{ launch: string, base: string, baseCommit: string, expires: string }} GuardConfig
 * @typedef {(args: string[]) => { status: number | null, stdout: string }} Git
 * @typedef {{ kind: 'push' | 'pr', what: string, refs: string[], dir: string | null }} Action
 * @typedef {{ sha: string, subject: string, side: boolean }} Found
 */

/**
 * The guard's settings, from the arguments kharos writes in the hook's command; null when they are not whole.
 * @param {string[]} argv
 * @returns {GuardConfig | null}
 */
export function parseArgs(argv) {
  /** @type {Record<string, string>} */
  const o = {};
  for (let i = 0; i + 1 < argv.length; i += 2) {
    const k = /** @type {string} */ (argv[i]);
    if (!k.startsWith('--')) return null;
    o[k.slice(2)] = /** @type {string} */ (argv[i + 1]);
  }
  const { launch, base, expires } = o;
  const baseCommit = o['base-commit'];
  if (!launch || !base || !baseCommit || !expires || !/^[0-9a-f]{40}$/.test(baseCommit) || Number.isNaN(Date.parse(expires))) return null;
  return { launch, base, baseCommit, expires };
}

/**
 * The simple commands of a shell line, each as its words, cut at chaining, pipes, background marks and
 * parentheses; quotes are taken off. Rough on purpose: it only has to find git, gh and hub calls.
 * @param {string} line
 * @returns {string[][]}
 */
export function shellCommands(line) {
  /** @type {string[][]} */
  const out = [];
  /** @type {string[]} */
  let words = [];
  let word = '';
  let started = false;
  const endWord = () => {
    if (started) words.push(word);
    word = '';
    started = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length) out.push(words);
    words = [];
  };
  for (let i = 0; i < line.length; i++) {
    const c = /** @type {string} */ (line[i]);
    if (c === "'" || c === '"') {
      const close = line.indexOf(c, i + 1);
      word += line.slice(i + 1, close < 0 ? line.length : close);
      started = true;
      i = close < 0 ? line.length : close;
    } else if (c === '\\' && i + 1 < line.length) {
      word += line[i + 1];
      started = true;
      i++;
    } else if (c === ' ' || c === '\t') endWord();
    else if (c === ';' || c === '&' || c === '|' || c === '\n' || c === '(' || c === ')') endCommand();
    else {
      word += c;
      started = true;
    }
  }
  endCommand();
  return out;
}

const WRAPPERS = new Set(['env', 'command', 'sudo', 'time', 'nohup', 'exec']);
const GIT_VALUE_OPTIONS = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--config-env', '--exec-path']);
const PUSH_VALUE_OPTIONS = new Set(['-o', '--push-option', '--repo', '--receive-pack', '--exec']);

/** A command's words without variables set in front of it and the wrappers that run it. @param {string[]} words */
function program(words) {
  let i = 0;
  while (i < words.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(/** @type {string} */ (words[i])) || WRAPPERS.has(/** @type {string} */ (words[i])))) i++;
  return words.slice(i);
}

/** @param {string} w */
const branchName = (w) => w.replace(/^\+/, '').replace(/^refs\/heads\//, '');

/**
 * What a `git push` sends where: each source with its destination branch; `HEAD` with no destination is the
 * branch checked out. `--all`, `--branches` and `--mirror` push every local branch to its own name.
 * @param {string[]} args the words after `push`
 * @returns {{ every: boolean, pairs: { src: string, dst: string | null }[] }}
 */
export function pushTargets(args) {
  /** @type {string[]} */
  const positional = [];
  let every = false;
  for (let i = 0; i < args.length; i++) {
    const w = /** @type {string} */ (args[i]);
    if (w === '--') continue;
    if (w === '--all' || w === '--branches' || w === '--mirror') every = true;
    else if (PUSH_VALUE_OPTIONS.has(w)) i++;
    else if (!w.startsWith('-')) positional.push(w);
  }
  const specs = positional.slice(1);
  if (specs.length === 0) return { every, pairs: every ? [] : [{ src: 'HEAD', dst: null }] };
  return {
    every,
    pairs: specs.map((spec) => {
      const colon = spec.indexOf(':');
      const src = branchName(colon < 0 ? spec : spec.slice(0, colon));
      const dst = colon < 0 ? (src === 'HEAD' ? null : src) : branchName(spec.slice(colon + 1));
      return { src, dst };
    }),
  };
}

/** The value of an option, given as `--name value`, `--name=value` or `-x value`. @param {string[]} args @param {string[]} names */
function optionValue(args, names) {
  for (let i = 0; i < args.length; i++) {
    const w = /** @type {string} */ (args[i]);
    if (names.includes(w)) return args[i + 1] ?? null;
    const eq = names.find((n) => n.startsWith('--') && w.startsWith(`${n}=`));
    if (eq) return w.slice(eq.length + 1);
  }
  return null;
}

/** A pull request head as a branch name: `owner:branch` names a branch of a fork, taken by its branch name. @param {string} head */
const headBranch = (head) => head.slice(head.indexOf(':') + 1);

/**
 * The refs a push or a pull request of a Bash call carries, to check; the branch checked out stands for
 * HEAD. A push only counts when it goes into the launch branch.
 * @param {string} command
 * @param {GuardConfig} cfg
 * @param {string | null} current the branch checked out, or null when HEAD is detached
 * @returns {Action[]}
 */
export function bashActions(command, cfg, current) {
  /** @type {Action[]} */
  const out = [];
  for (const raw of shellCommands(command)) {
    const words = program(raw);
    const name = path.basename(words[0] ?? '');
    if (name === 'git') {
      let i = 1;
      let dir = null;
      while (i < words.length && /** @type {string} */ (words[i]).startsWith('-')) {
        const w = /** @type {string} */ (words[i]);
        if (GIT_VALUE_OPTIONS.has(w)) {
          if (w === '-C') dir = words[i + 1] ?? null;
          i += 2;
        } else i++;
      }
      if (words[i] !== 'push') continue;
      const { every, pairs } = pushTargets(words.slice(i + 1));
      const refs = [];
      if (every) refs.push(`refs/heads/${cfg.base}`);
      for (const p of pairs) {
        const dst = p.dst ?? current;
        if (dst === cfg.base) refs.push(p.src);
      }
      if (refs.length) out.push({ kind: 'push', what: `this push into ${cfg.base}`, refs, dir });
    } else if (name === 'gh') {
      const rest = words.slice(1);
      const at = rest.findIndex((w) => !w.startsWith('-'));
      const sub = rest.slice(at);
      if (sub[0] === 'pr' && sub[1] === 'create') {
        const head = optionValue(sub, ['--head', '-H']);
        out.push({ kind: 'pr', what: 'this pull request', refs: [head ? headBranch(head) : 'HEAD'], dir: null });
      } else if (sub[0] === 'api' && sub.some((w) => /(^|\/)pulls\/?$/.test(w))) {
        const method = optionValue(sub, ['--method', '-X']);
        const fields = sub.some((w) => ['-f', '-F', '--field', '--raw-field', '--input'].includes(w) || /^--(raw-)?field=/.test(w));
        if ((method ?? (fields ? 'POST' : 'GET')).toUpperCase() !== 'POST') continue;
        const field = sub.find((w, k) => k > 0 && ['-f', '-F', '--field', '--raw-field'].includes(/** @type {string} */ (sub[k - 1])) && w.startsWith('head='));
        out.push({ kind: 'pr', what: 'this pull request', refs: [field ? headBranch(field.slice(5)) : 'HEAD'], dir: null });
      }
    } else if (name === 'hub' && words[1] === 'pull-request') {
      const head = optionValue(words, ['--head', '-h']);
      out.push({ kind: 'pr', what: 'this pull request', refs: [head ? headBranch(head) : 'HEAD'], dir: null });
    }
  }
  return out;
}

/** A connector tool that creates a pull request, with the head it names. @param {string} tool @param {Record<string, unknown>} input @returns {Action[]} */
export function toolActions(tool, input) {
  if (!/^mcp__.+__create_pull_request/.test(tool)) return [];
  const head = typeof input.head === 'string' && input.head !== '' ? headBranch(input.head) : null;
  return head ? [{ kind: 'pr', what: 'this pull request', refs: [head], dir: null }] : [];
}

/**
 * The commits a ref carries that add or change kharos's files, newest first (one that only removes them carries none): those it has beyond the commit the
 * launch started from and beyond the launch branch as this clone knows it. `side` marks kharos's own commit
 * for this launch. A ref git cannot resolve carries nothing it can tell.
 * @param {Git} git
 * @param {string} ref
 * @param {GuardConfig} cfg
 * @returns {Found[]}
 */
export function kharosCommits(git, ref, cfg) {
  const candidates = ref === 'HEAD' || ref.startsWith('refs/') ? [ref] : [`refs/heads/${ref}`, `refs/remotes/origin/${ref}`, ref];
  const tip = candidates.map((c) => git(['rev-parse', '--verify', '-q', `${c}^{commit}`])).find((r) => r.status === 0)?.stdout.trim();
  if (!tip) return [];
  const not = [cfg.baseCommit, `refs/remotes/origin/${cfg.base}`].filter((r) => git(['rev-parse', '--verify', '-q', `${r}^{commit}`]).status === 0);
  // Every kind of change but a deletion, spelled out: with git 2.43, `git log --diff-filter=d` in this call prints
  // nothing and exits 0, so the guard would find no commit and refuse nothing.
  const log = git(['log', '--no-renames', '--diff-filter=ACMRTUXB', '--format=%H%x09%s', tip, ...(not.length ? ['--not', ...not] : []), '--', ...KHAROS_PATHSPECS]);
  if (log.status !== 0) return [];
  return log.stdout
    .split('\n')
    .filter((l) => l !== '')
    .map((l) => {
      const tab = l.indexOf('\t');
      const subject = l.slice(tab + 1);
      return { sha: l.slice(0, tab), subject, side: subject.endsWith(`for cloud session ${cfg.launch}`) };
    });
}

/**
 * The refusal of an action that carries kharos's files, with the commands that take them out.
 * @param {Action} a
 * @param {Found[]} found
 * @param {GuardConfig} cfg
 */
export function refusal(a, found, cfg) {
  const side = found.find((f) => f.side);
  const again = a.kind === 'pr' ? 'then open the pull request' : 'then push';
  if (side) {
    return (
      `${GUARD_PREFIX}: ${a.what} would carry commit ${side.sha}, which only adds kharos's hooks for this cloud session; merged, they would run in every cloud session on ${cfg.base}. ` +
      `Take it out of your branch first: run \`git fetch origin ${cfg.base}\` and then \`git rebase --onto FETCH_HEAD ${side.sha}\`, push the branch again with --force-with-lease, ${again}.`
    );
  }
  const shas = found.map((f) => f.sha.slice(0, 12)).join(', ');
  return (
    `${GUARD_PREFIX}: ${a.what} would carry kharos's hook files (.claude/hooks/kharos-*.mjs, .claude/kharos-permissions.json or .claude/kharos-setup.json), changed by commit(s) ${shas}; they belong to this cloud session only. ` +
    `Take those changes out of your branch's history first, ${again}; never commit those files.`
  );
}

/**
 * What the guard answers to one tool call: a refusal, or null to say nothing.
 * @param {{ tool_name?: unknown, tool_input?: unknown, cwd?: unknown }} input
 * @param {GuardConfig} cfg
 * @param {(dir: string) => Git} gitAt
 * @param {string} root the folder git runs in when the call names none
 * @param {number} now
 * @returns {string | null}
 */
export function check(input, cfg, gitAt, root, now) {
  if (!(Date.parse(cfg.expires) > now)) return null;
  const tool = typeof input.tool_name === 'string' ? input.tool_name : '';
  const toolInput = typeof input.tool_input === 'object' && input.tool_input !== null ? /** @type {Record<string, unknown>} */ (input.tool_input) : {};
  const cwd = typeof input.cwd === 'string' && input.cwd !== '' ? input.cwd : root;
  let actions;
  if (tool === 'Bash') {
    const command = typeof toolInput.command === 'string' ? toolInput.command : '';
    if (!/\b(?:git|gh|hub)\b/.test(command)) return null;
    const head = gitAt(cwd)(['symbolic-ref', '-q', '--short', 'HEAD']);
    actions = bashActions(command, cfg, head.status === 0 ? head.stdout.trim() : null);
  } else actions = toolActions(tool, toolInput);
  for (const a of actions) {
    const git = gitAt(a.dir === null ? cwd : path.resolve(cwd, a.dir));
    const found = a.refs.flatMap((r) => kharosCommits(git, r, cfg));
    if (found.length) return refusal(a, found, cfg);
  }
  return null;
}

/** The hook's JSON answer for a refusal. @param {string} reason */
export function guardOutput(reason) {
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } };
}

/** @param {string} dir @returns {Git} */
function realGit(dir) {
  return (args) => {
    const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', timeout: 5000 });
    return { status: r.error ? null : r.status, stdout: r.stdout ?? '' };
  };
}

async function main() {
  if (process.env.CLAUDE_CODE_REMOTE !== 'true') return;
  const cfg = parseArgs(process.argv.slice(2));
  if (!cfg) return;
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  /** @type {unknown} */
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return;
  }
  if (typeof input !== 'object' || input === null) return;
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const reason = check(/** @type {Record<string, unknown>} */ (input), cfg, realGit, root, Date.now());
  if (reason) process.stdout.write(JSON.stringify(guardOutput(reason)) + '\n');
}

/** Whether Node.js runs this file itself (not an import); the main module's URL has its links resolved. */
function isMain() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) await main();
