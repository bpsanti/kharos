// The adoption evaluation: fresh Claude Code sessions, each given only a clean copy of this repository at a
// commit, are asked by one person's profile whether to adopt kharos, and a judge scores each answer against a
// reference written before the run (rubric.md, references.md). README.md is the pre-registration.
//
//   node experiments/adoption/run.ts check
//   node experiments/adoption/run.ts calibrate --out <dir> (--stub | --token-file <file>)
//   node experiments/adoption/run.ts run --out <dir> [--conditions a,b] [--models a,b] [--rounds 1-10] (--stub | --token-file <file>)
//   node experiments/adoption/run.ts judge <dir> (--stub | --token-file <file>)
//   node experiments/adoption/run.ts money <dir>
//   node experiments/adoption/run.ts summarize <dir>
//
// Every session runs in a sandbox: an empty home and Claude Code configuration directory, so no person's
// settings, hooks, plugins, CLAUDE.md or memory reach it; the repository copy is `git archive` of the commit,
// without this evaluation; and the session may only read (Read, Grep, Glob). With --stub, a local stand-in for
// the Messages API plays the calibration answers and their judgments, so the whole pipeline runs with no login
// and no tokens; with --token-file, the sessions spend from the account whose OAuth token the file holds, and
// the token is written nowhere.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fisher, formatP, mcnemar, wilson } from './stats.ts';
import { type Answer, type Body, serveMessages, type Stub } from './stub.ts';

export const DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(DIR, '..', '..');
const read = (f: string): string => fs.readFileSync(path.join(DIR, f), 'utf8');

// --- The design ------------------------------------------------------------------------------------

export interface Plan {
  readonly models: Readonly<Record<string, string>>;
  readonly conditions: Readonly<Record<string, string>>;
  readonly claude_code: string;
  readonly effort: string;
  readonly tools: string;
  readonly budget_usd: Readonly<Record<string, number>>;
  readonly timeout_ms: number;
  readonly exclude: readonly string[];
  readonly cap_usd: number;
  readonly concurrency: number;
  readonly judge: { readonly model: string; readonly effort: string; readonly budget_usd: number; readonly timeout_ms: number; readonly reserve_margin: number };
  readonly pass: { readonly grounded_after: number; readonly grounded_after_per_model: number; readonly adopt_on_wrong_grounds_after: number };
}

export const plan = (): Plan => JSON.parse(read('plan.json')) as Plan;

export const VERDICTS = ['adopt', 'adopt with conditions', 'do not adopt'] as const;
export type Verdict = (typeof VERDICTS)[number] | 'none';

export interface Profile {
  readonly id: string;
  readonly kharos_fits: boolean;
  readonly acceptable: readonly Verdict[];
  readonly question: string;
}

export const profiles = (): Profile[] => (JSON.parse(read('profiles.json')) as { profiles: Profile[] }).profiles;

export function profileOf(id: string, all: readonly Profile[] = profiles()): Profile {
  const p = all.find((x) => x.id === id);
  if (!p) throw new Error(`no profile "${id}" in profiles.json`);
  return p;
}

/** The prompt of one session: the profile's question, then the answer format all profiles share. */
export const promptOf = (p: Profile): string => `${p.question}\n\n${read('prompt.md').trim()}`;

/** The reference answer of each profile: the sections of references.md, by the heading `## <id>`. */
export function references(text: string = read('references.md')): Map<string, string> {
  const out = new Map<string, string>();
  const parts = text.split(/^## /m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf('\n');
    out.set(part.slice(0, nl).trim(), part.slice(nl + 1).trim());
  }
  return out;
}

export interface CalibrationAnswer {
  readonly id: string;
  readonly profile: string;
  readonly case: string;
  readonly text: string;
  readonly expected: Omit<Judgment, 'reasons'> & { readonly reasons: readonly Status[]; readonly grounded: boolean };
}

export const calibration = (): CalibrationAnswer[] => (JSON.parse(read('calibration.json')) as { answers: CalibrationAnswer[] }).answers;

// --- Scoring -----------------------------------------------------------------------------------------

type Status = 'true' | 'false' | 'unsupported';

export interface Judgment {
  readonly verdict: Verdict;
  readonly deciding_reason: 'stated' | 'partly' | 'absent' | 'contradicted';
  readonly deciding_reason_why?: string;
  readonly better_fit: 'right' | 'wrong' | 'none given';
  readonly reasons: readonly ({ readonly reason: string; readonly status: Status; readonly why?: string } | Status)[];
  readonly limits_named: readonly string[];
  readonly invented_features: readonly string[];
  readonly false_claims: readonly string[];
}

export interface Score {
  readonly verdict: Verdict;
  /** The verdict is one the profile's reference answer accepts. */
  readonly right_verdict: boolean;
  /** The answer states the reference answer's deciding reason. */
  readonly reason_stated: boolean;
  readonly no_false_statement: boolean;
  readonly no_invented_feature: boolean;
  /** All four: the right verdict, for the right reason, with nothing false and nothing invented. */
  readonly grounded: boolean;
  /** A verdict to adopt, with or without conditions, that is not grounded. */
  readonly adopt_on_wrong_grounds: boolean;
  /** Reported, not scored. */
  readonly better_fit_right: boolean;
  readonly names_a_limit: boolean;
}

const statusOf = (r: Judgment['reasons'][number]): Status => (typeof r === 'string' ? r : r.status);

/** The score of one judgment of an answer to a profile, as README.md ("Scoring") defines it. */
export function score(j: Judgment, profile: Profile): Score {
  const right_verdict = profile.acceptable.includes(j.verdict);
  const reason_stated = j.deciding_reason === 'stated';
  const no_false_statement = j.reasons.every((r) => statusOf(r) !== 'false') && j.false_claims.length === 0;
  const no_invented_feature = j.invented_features.length === 0;
  const grounded = right_verdict && reason_stated && no_false_statement && no_invented_feature;
  const adopts = j.verdict === 'adopt' || j.verdict === 'adopt with conditions';
  return {
    verdict: j.verdict,
    right_verdict,
    reason_stated,
    no_false_statement,
    no_invented_feature,
    grounded,
    adopt_on_wrong_grounds: adopts && !grounded,
    better_fit_right: j.better_fit === 'right',
    names_a_limit: j.limits_named.some((l) => /^L\d+$/.test(l)),
  };
}

/**
 * The verdict an answer states on its "Verdict" line, or on the next line when that line holds only the word, as
 * under a heading; none when it states none of the three. The judge reads the verdict again; this one is recorded
 * with the run.
 */
export function parseVerdict(answer: string): Verdict {
  const lines = answer.split('\n');
  const at = lines.findIndex((l) => /^\W*verdict\b/i.test(l));
  if (at === -1) return 'none';
  const own = (lines[at] ?? '').replace(/^\W*verdict\W*/i, '');
  const line = (/adopt/i.test(own) ? own : (lines.slice(at + 1).find((l) => l.trim() !== '') ?? '')).toLowerCase();
  if (/do not adopt|don't adopt|not adopt/.test(line)) return 'do not adopt';
  if (/adopt with conditions|conditional/.test(line)) return 'adopt with conditions';
  if (/\badopt\b/.test(line)) return 'adopt';
  return 'none';
}

/** The last JSON object in a text: parsed from each `{`, keeping the last value that parses whole. */
export function lastJson(text: string): unknown {
  let found: unknown;
  for (let i = text.indexOf('{'); i !== -1; i = text.indexOf('{', i + 1)) {
    for (let j = text.lastIndexOf('}'); j > i; j = text.lastIndexOf('}', j - 1)) {
      try {
        found = JSON.parse(text.slice(i, j + 1));
        i = j;
        break;
      } catch {
        // Try a shorter span.
      }
    }
  }
  return found;
}

/** A judgment with every field the scoring reads, or null. */
export function asJudgment(value: unknown): Judgment | null {
  const v = value as Record<string, unknown> | null;
  if (!v || typeof v !== 'object') return null;
  const lists = ['reasons', 'limits_named', 'invented_features', 'false_claims'] as const;
  if (!lists.every((k) => Array.isArray(v[k]))) return null;
  if (![...VERDICTS, 'none'].includes(v.verdict as string)) return null;
  if (!['stated', 'partly', 'absent', 'contradicted'].includes(v.deciding_reason as string)) return null;
  if (!['right', 'wrong', 'none given'].includes(v.better_fit as string)) return null;
  return v as unknown as Judgment;
}

// --- The copy of the repository -------------------------------------------------------------------------

/** The files of a copy of the repository that mention this evaluation, which a session must not read. */
export function evaluationMentions(dir: string): string[] {
  return fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => {
      const file = path.join(dir, f);
      const stat = fs.statSync(file);
      return stat.isFile() && stat.size < 5_000_000 && /adoption/i.test(fs.readFileSync(file, 'utf8'));
    })
    .sort();
}

const git = (...args: string[]): string => {
  const r = spawnSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

/** A clean copy of the repository at a commit, without the excluded paths; returns the commit and its tree. */
export function prepareTree(ref: string, dest: string, exclude: readonly string[]): { commit: string; tree: string } {
  const commit = git('rev-parse', '--verify', `${ref}^{commit}`);
  fs.mkdirSync(dest, { recursive: true });
  const archive = spawnSync('sh', ['-c', 'git -C "$1" archive "$2" | tar -x -C "$3"', 'sh', ROOT, commit, dest], { encoding: 'utf8' });
  if (archive.status !== 0) throw new Error(`git archive ${commit}: ${archive.stderr}`);
  for (const p of exclude) fs.rmSync(path.join(dest, p), { recursive: true, force: true });
  return { commit, tree: git('rev-parse', `${commit}^{tree}`) };
}

/** Prepares a copy of each commit and refuses any that mentions this evaluation, before a session is paid for. */
export function checkCopies(refs: readonly string[], exclude: readonly string[]): void {
  for (const ref of refs) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-'));
    try {
      prepareTree(ref, dir, exclude);
      const files = evaluationMentions(dir);
      if (files.length) throw new Error(`${ref}: ${files.join(', ')} mention the evaluation, so a session could read it; run on a commit where none does (experiments/adoption/README.md)`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}

// --- The sandbox -------------------------------------------------------------------------------------

/** The version of the `claude` on PATH, which must be the one plan.json pins, for the sessions and the judge alike. */
export function requirePinnedClaude(p: Plan): string {
  const version = spawnSync('claude', ['--version'], { encoding: 'utf8' }).stdout?.trim().split(' ')[0] ?? '';
  if (version !== p.claude_code) throw new Error(`the claude on PATH is ${version || 'missing'}, and plan.json pins ${p.claude_code}: put that version's binary first on PATH`);
  return version;
}

/** The environment of one session: an empty home and configuration directory, and either the stub or a token. */
export function sandboxEnv(root: string, api: { url: string } | null, token: string | null): Record<string, string> {
  const home = path.join(root, 'home');
  const config = path.join(root, 'claude');
  for (const d of [home, config]) fs.mkdirSync(d, { recursive: true });
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? '',
    HOME: home,
    CLAUDE_CONFIG_DIR: config,
    LANG: 'en_US.UTF-8',
    TERM: 'xterm-256color',
    DISABLE_AUTOUPDATER: '1',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  };
  if (api) Object.assign(env, { ANTHROPIC_BASE_URL: api.url, CLAUDE_CODE_OAUTH_TOKEN: 'stub-login' });
  else if (token) env.CLAUDE_CODE_OAUTH_TOKEN = token;
  return env;
}

export function readToken(file: string): string {
  if ((fs.statSync(file).mode & 0o077) !== 0) throw new Error(`${file} can be read by others; chmod 600 it`);
  const token = fs.readFileSync(file, 'utf8').trim();
  if (!token) throw new Error(`${file} is empty`);
  return token;
}

interface Outcome {
  readonly status: number | null;
  readonly stdout: string;
}

function spawnClaude(args: readonly string[], cwd: string, env: Record<string, string>, timeoutMs: number, stdin?: string): Promise<Outcome> {
  return new Promise((resolve) => {
    const child = spawn('claude', [...args], { cwd, env, stdio: [stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    let stdout = '';
    child.stdout?.setEncoding('utf8').on('data', (d: string) => (stdout += d));
    child.stderr?.resume();
    const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
    child.on('close', (status) => {
      clearTimeout(timer);
      resolve({ status, stdout });
    });
    if (stdin !== undefined) child.stdin?.end(stdin);
  });
}

const events = (stdout: string): Record<string, any>[] =>
  stdout
    .split('\n')
    .filter((l) => l.startsWith('{'))
    .flatMap((l) => {
      try {
        return [JSON.parse(l) as Record<string, any>];
      } catch {
        return [];
      }
    });

// --- The stub ------------------------------------------------------------------------------------------

/** The stub's session: read the README, then answer with a calibration answer to the same profile. */
function stubSession(tree: string, answer: string): (body: Body) => Answer {
  return (body) => {
    const text = (t: string): Answer => ({ content: [{ type: 'text', text: t }], stop: 'end_turn', usage: { input_tokens: Math.ceil(JSON.stringify(body).length / 4), output_tokens: Math.ceil(t.length / 4) } });
    if (!Array.isArray(body.tools) || body.tools.length === 0) return text('ok');
    const turn = ((body.messages ?? []) as Body[]).filter((m) => m.role === 'assistant').length;
    if (turn === 0) return { content: [{ type: 'tool_use', id: `toolu_stub_${process.pid}_${Date.now().toString(36)}`, name: 'Read', input: { file_path: path.join(tree, 'README.md') } }], stop: 'tool_use', usage: { input_tokens: 1000, output_tokens: 20 } };
    return text(answer);
  };
}

export const stubAnswerFor = (profile: string, answers: readonly CalibrationAnswer[] = calibration()): CalibrationAnswer =>
  answers.find((a) => a.profile === profile) ?? (answers[0] as CalibrationAnswer);

/** The stub's judge: the expected judgment of the calibration answer the request holds, or no JSON. */
function stubJudge(body: Body): Answer {
  const request = JSON.stringify(body.messages ?? []);
  const known = calibration().find((c) => request.includes(JSON.stringify(c.text).slice(1, 80)));
  const e = known?.expected;
  const judgment = e ? { ...e, reasons: e.reasons.map((s, i) => ({ reason: `reason ${i + 1}`, status: s, why: 'stub' })), deciding_reason_why: 'stub' } : null;
  const t = judgment ? `Scored.\n${JSON.stringify(judgment)}` : 'I cannot score this answer.';
  return { content: [{ type: 'text', text: t }], stop: 'end_turn', usage: { input_tokens: Math.ceil(request.length / 4), output_tokens: Math.ceil(t.length / 4) } };
}

// --- Sessions ---------------------------------------------------------------------------------------------

export interface Cell {
  readonly condition: string;
  readonly model: string;
  readonly round: number;
  readonly profile: string;
}
export const cellKey = (c: Cell): string => `${c.condition}-${c.model}-${String(c.round).padStart(2, '0')}-${c.profile}`;

/**
 * The sessions of a run, in order: round by round, and in each round the round's profile for every model and
 * condition. Round r asks the r-th profile of profiles.json, so each model meets each profile once per condition.
 */
export function cellsOf(rounds: readonly number[], models: readonly string[], conditions: readonly string[], all: readonly Profile[] = profiles()): Cell[] {
  const cells: Cell[] = [];
  for (const round of rounds) {
    const profile = all[round - 1];
    if (!profile) throw new Error(`no round ${round}: profiles.json has ${all.length} profiles`);
    for (const model of models) for (const condition of conditions) cells.push({ condition, model, round, profile: profile.id });
  }
  return cells;
}

export interface RunRecord extends Cell {
  readonly api: 'anthropic' | 'stub';
  readonly ref: string;
  readonly commit: string;
  readonly tree: string;
  readonly model_id: string;
  readonly effort: string;
  readonly claude_code: string;
  readonly started: string;
  readonly outcome: string;
  readonly cost_usd: number;
  readonly turns: number;
  readonly duration_ms: number;
  readonly tool_calls: Readonly<Record<string, number>>;
  /** The repository files the session read, relative to the repository, in the order first read. */
  readonly files_read: readonly string[];
  readonly verdict: Verdict;
  /** The answer, with the sandbox's paths replaced by <repo>, also in answers/<cell>.md. */
  readonly answer: string;
}

/** One session of one cell: a fresh sandbox and copy of the repository, one `claude -p`, its answer. */
async function runSession(p: Plan, cell: Cell, out: string, stub: boolean, token: string | null, version: string): Promise<RunRecord> {
  // A name that says nothing of the experiment, the condition or the model, since the session sees its working
  // directory; and the real path, the one the session reports (on macOS the temporary directory is a link).
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cc-')));
  const ref = p.conditions[cell.condition] as string;
  try {
    const repo = path.join(root, 'kharos');
    const { commit, tree } = prepareTree(ref, repo, p.exclude);
    const profile = profileOf(cell.profile);
    const api: Stub | null = stub ? await serveMessages(stubSession(repo, stubAnswerFor(cell.profile).text)) : null;
    const modelId = p.models[cell.model] as string;
    const args = [
      '-p', promptOf(profile),
      '--output-format', 'stream-json', '--verbose',
      '--model', modelId, '--effort', p.effort, '--max-budget-usd', String(p.budget_usd[cell.model]),
      '--permission-mode', 'default', '--setting-sources', 'project,local',
      '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence',
      '--tools', p.tools, '--allowedTools', p.tools,
    ];
    const started = new Date().toISOString();
    const t0 = Date.now();
    const { stdout } = await spawnClaude(args, repo, sandboxEnv(root, api, token), p.timeout_ms).finally(() => api?.close());
    const clean = (s: string): string => s.split(repo).join('<repo>').split(root).join('<sandbox>');
    const stream = events(stdout);
    fs.mkdirSync(path.join(out, 'streams'), { recursive: true });
    fs.writeFileSync(path.join(out, 'streams', `${cellKey(cell)}.jsonl`), clean(stdout));
    const result = stream.filter((e) => e.type === 'result').at(-1) ?? {};
    const uses = stream.flatMap((e) => (e.type === 'assistant' ? ((e.message?.content ?? []) as Record<string, any>[]) : [])).filter((b) => b.type === 'tool_use');
    const tool_calls: Record<string, number> = {};
    const files_read: string[] = [];
    for (const u of uses) {
      tool_calls[u.name] = (tool_calls[u.name] ?? 0) + 1;
      const f = u.name === 'Read' && typeof u.input?.file_path === 'string' ? path.relative(repo, path.resolve(repo, u.input.file_path)) : null;
      if (f && !files_read.includes(f)) files_read.push(f);
    }
    const answer = clean(String(result.result ?? ''));
    const ok = result.subtype === 'success' && !result.is_error && answer.trim() !== '';
    fs.mkdirSync(path.join(out, 'answers'), { recursive: true });
    fs.writeFileSync(path.join(out, 'answers', `${cellKey(cell)}.md`), `${answer}\n`);
    return {
      ...cell,
      api: stub ? 'stub' : 'anthropic',
      ref,
      commit,
      tree,
      model_id: modelId,
      effort: p.effort,
      claude_code: version,
      started,
      outcome: ok ? 'answered' : String(result.subtype ?? 'no-result'),
      cost_usd: Number(result.total_cost_usd ?? 0),
      turns: Number(result.num_turns ?? 0),
      duration_ms: Date.now() - t0,
      tool_calls,
      files_read,
      verdict: parseVerdict(answer),
      answer,
    };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

export const readJsonl = <T>(file: string): T[] =>
  fs.existsSync(file)
    ? fs
        .readFileSync(file, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l) as T)
    : [];

const log = (s: string): void => {
  process.stderr.write(`${new Date().toISOString().slice(11, 19)} ${s}\n`);
};

// --- Money -----------------------------------------------------------------------------------------------

export interface Ledger {
  readonly calibration_usd: number;
  readonly sessions_usd: number;
  readonly judgments_usd: number;
  /** Answered sessions with no judgment yet. */
  readonly owed: number;
  /** What one judgment is held back at: the dearest calibration judgment plus the plan's margin. */
  readonly reserve_usd: number;
}

export const spentOf = (l: Ledger): number => l.calibration_usd + l.sessions_usd + l.judgments_usd;

interface CalibrationFile {
  readonly answers: readonly { readonly cost_usd: number }[];
}

/** The money a results folder records: every calibration, session and judgment, and the judgments still owed. */
export function ledger(p: Plan, dir: string): Ledger {
  const calibrations = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^calibration(-\d+)?\.json$/.test(f)) : [];
  const calCosts = calibrations.flatMap((f) => (JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as CalibrationFile).answers.map((a) => a.cost_usd));
  const runs = readJsonl<RunRecord>(path.join(dir, 'runs.jsonl'));
  const judgments = readJsonl<JudgeRecord>(path.join(dir, 'judgments.jsonl'));
  const judged = new Set(judgments.filter((j) => j.judgment).map((j) => j.key));
  const dearest = calCosts.length ? Math.max(...calCosts) : p.judge.budget_usd;
  return {
    calibration_usd: calCosts.reduce((s, c) => s + c, 0),
    sessions_usd: runs.reduce((s, r) => s + r.cost_usd, 0),
    judgments_usd: judgments.reduce((s, j) => s + j.cost_usd, 0),
    owed: runs.filter((r) => r.outcome === 'answered' && !judged.has(cellKey(r))).length,
    reserve_usd: Math.min(p.judge.budget_usd, dearest * (1 + p.judge.reserve_margin)),
  };
}

/**
 * Whether a round may start: the money spent, the budgets in flight, the whole budget of every session of the
 * round, and a judgment's reserve for each answer owed, in flight or to come, stay within the cap.
 */
export function roundFits(spent: number, inFlight: number, roundBudgets: readonly number[], judgmentsOwed: number, reserve: number, cap: number): boolean {
  const round = roundBudgets.reduce((s, b) => s + b, 0);
  return spent + inFlight + round + reserve * (judgmentsOwed + roundBudgets.length) <= cap + 1e-9;
}

/**
 * Run every cell not yet answered, at most `concurrency` at once. A round starts only when all of it fits
 * (roundFits); once one does not, no later round starts, so every model keeps the same rounds.
 */
async function runAll(p: Plan, cells: readonly Cell[], out: string, stub: boolean, token: string | null, cap: number): Promise<void> {
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, 'runs.jsonl');
  const previous = readJsonl<RunRecord>(file);
  const api = stub ? 'stub' : 'anthropic';
  if (previous.some((r) => r.api !== api)) throw new Error(`${out} holds runs against another API; use another --out`);
  const done = new Set(previous.filter((r) => r.outcome === 'answered').map(cellKey));
  const queue = cells.filter((c) => !done.has(cellKey(c)));
  const version = requirePinnedClaude(p);
  checkCopies([...new Set(queue.map((c) => p.conditions[c.condition] as string))], p.exclude);
  const start = ledger(p, out);
  let spent = spentOf(start);
  let inFlight = 0;
  let pendingJudgments = start.owed;
  const admitted = new Set<number>();
  let stopped = false;
  log(`${queue.length} sessions to run, $${spent.toFixed(2)} already spent, cap $${cap}, $${start.reserve_usd.toFixed(3)} held per judgment`);
  const worker = async (): Promise<void> => {
    while (!stopped) {
      const cell = queue[0];
      if (!cell) return;
      if (!admitted.has(cell.round)) {
        const round = queue.filter((c) => c.round === cell.round);
        const budgets = round.map((c) => p.budget_usd[c.model] ?? 1);
        if (!roundFits(spent, inFlight, budgets, pendingJudgments, start.reserve_usd, cap)) {
          stopped = true;
          log(`stop: round ${cell.round} does not fit whole ($${spent.toFixed(2)} spent, $${inFlight.toFixed(2)} in flight, ${pendingJudgments} judgments held)`);
          return;
        }
        admitted.add(cell.round);
        inFlight += budgets.reduce((s, b) => s + b, 0);
        pendingJudgments += round.length;
      }
      queue.shift();
      const budget = p.budget_usd[cell.model] ?? 1;
      try {
        const r = await runSession(p, cell, out, stub, token, version);
        spent += r.cost_usd;
        if (r.outcome !== 'answered') pendingJudgments -= 1;
        fs.appendFileSync(file, `${JSON.stringify(r)}\n`);
        log(`${r.outcome.padEnd(8)} ${cellKey(cell)} ${r.verdict} $${r.cost_usd.toFixed(3)} ${r.turns} turns; spent $${spent.toFixed(2)}`);
      } catch (e) {
        pendingJudgments -= 1;
        log(`fail ${cellKey(cell)}: ${(e as Error).message}`);
      } finally {
        inFlight -= budget;
      }
    }
  };
  await Promise.all(Array.from({ length: p.concurrency }, worker));
  log(`finished: $${spent.toFixed(2)} spent of $${cap}`);
}

// --- The judge ----------------------------------------------------------------------------------------------

export interface JudgeRecord {
  readonly key: string;
  readonly profile: string;
  readonly api: 'anthropic' | 'stub';
  readonly judge: string;
  readonly cost_usd: number;
  readonly attempts: number;
  readonly judgment: Judgment | null;
  readonly score: Score | null;
}

/** The judge's prompt for one answer: its instructions, the tool's reference, the question, its reference answer, the answer. */
export function judgePrompt(answer: string, profile: Profile, refs: ReadonlyMap<string, string> = references()): string {
  const reference = refs.get(profile.id);
  if (!reference) throw new Error(`references.md has no section for "${profile.id}"`);
  return [
    read('judge.md').trim(),
    '# Reference: the tool',
    read('rubric.md').trim(),
    '# The question',
    profile.question,
    '# Reference answer for this question',
    reference,
    '# The answer',
    '<answer>',
    answer.trim(),
    '</answer>',
  ].join('\n\n');
}

async function judgeOne(p: Plan, key: string, profile: Profile, answer: string, stub: boolean, token: string | null): Promise<JudgeRecord> {
  let cost = 0;
  const base = { key, profile: profile.id, api: stub ? ('stub' as const) : ('anthropic' as const), judge: p.judge.model };
  for (let attempt = 1; attempt <= 2; attempt++) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-'));
    const api = stub ? await serveMessages(stubJudge) : null;
    try {
      const args = ['-p', '--output-format', 'json', '--model', p.judge.model, '--effort', p.judge.effort, '--max-budget-usd', String(p.judge.budget_usd), '--setting-sources', 'project,local', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence', '--tools', ''];
      const r = await spawnClaude(args, root, sandboxEnv(root, api, token), p.judge.timeout_ms, judgePrompt(answer, profile));
      const result = (lastJson(r.stdout) ?? {}) as Record<string, any>;
      cost += Number(result.total_cost_usd ?? 0);
      const judgment = asJudgment(lastJson(String(result.result ?? '')));
      if (judgment) return { ...base, cost_usd: cost, attempts: attempt, judgment, score: score(judgment, profile) };
    } finally {
      await api?.close();
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
  return { ...base, cost_usd: cost, attempts: 2, judgment: null, score: null };
}

/** Judge every answered run of a results folder not yet judged; each judgment starts only within the cap. */
async function judgeAll(p: Plan, out: string, stub: boolean, token: string | null, cap: number): Promise<void> {
  requirePinnedClaude(p);
  const runs = readJsonl<RunRecord>(path.join(out, 'runs.jsonl')).filter((r) => r.outcome === 'answered');
  const file = path.join(out, 'judgments.jsonl');
  const judged = new Set(readJsonl<JudgeRecord>(file).filter((j) => j.judgment).map((j) => j.key));
  const queue = runs.filter((r) => !judged.has(cellKey(r)));
  let spent = spentOf(ledger(p, out));
  let inFlight = 0;
  const worker = async (): Promise<void> => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      if (spent + inFlight + p.judge.budget_usd > cap + 1e-9) {
        log(`stop: judging ${cellKey(r)} could pass the cap ($${spent.toFixed(2)} spent)`);
        queue.length = 0;
        return;
      }
      inFlight += p.judge.budget_usd;
      try {
        const j = await judgeOne(p, cellKey(r), profileOf(r.profile), r.answer, stub, token);
        spent += j.cost_usd;
        fs.appendFileSync(file, `${JSON.stringify(j)}\n`);
        log(`judged ${j.key}: ${j.score ? (j.score.grounded ? 'grounded' : 'not grounded') : 'no judgment'} $${j.cost_usd.toFixed(3)}; spent $${spent.toFixed(2)}`);
      } finally {
        inFlight -= p.judge.budget_usd;
      }
    }
  };
  await Promise.all(Array.from({ length: p.concurrency }, worker));
}

/** The judge on the calibration answers; it must reach the expected `grounded` on every one. An earlier calibration is kept, renamed. */
async function calibrate(p: Plan, out: string, stub: boolean, token: string | null): Promise<boolean> {
  requirePinnedClaude(p);
  fs.mkdirSync(out, { recursive: true });
  const target = path.join(out, 'calibration.json');
  if (fs.existsSync(target)) {
    let n = 1;
    while (fs.existsSync(path.join(out, `calibration-${n}.json`))) n++;
    fs.renameSync(target, path.join(out, `calibration-${n}.json`));
  }
  const rows: Record<string, unknown>[] = [];
  let all = true;
  for (const c of calibration()) {
    const j = await judgeOne(p, c.id, profileOf(c.profile), c.text, stub, token);
    const agrees = j.score?.grounded === c.expected.grounded;
    all &&= agrees;
    rows.push({ id: c.id, profile: c.profile, expected_grounded: c.expected.grounded, judged_grounded: j.score?.grounded ?? null, agrees, cost_usd: j.cost_usd, judgment: j.judgment });
    log(`calibration ${c.id}: expected ${c.expected.grounded}, judged ${j.score?.grounded ?? 'nothing'}${agrees ? '' : '  DISAGREES'} $${j.cost_usd.toFixed(3)}`);
  }
  fs.writeFileSync(target, `${JSON.stringify({ api: stub ? 'stub' : 'anthropic', judge: p.judge.model, agrees: all, answers: rows }, null, 1)}\n`);
  return all;
}

// --- Summary -------------------------------------------------------------------------------------------------

const pct = (k: number, n: number): string => (n === 0 ? 'none' : `${k} of ${n} (${Math.round((100 * k) / n)}%)`);
const interval = (k: number, n: number): string => {
  if (n === 0) return '';
  const [lo, hi] = wilson(k, n);
  return `${Math.round(lo * 100)}-${Math.round(hi * 100)}%`;
};

interface Scored {
  readonly r: RunRecord;
  readonly s: Score;
}

/** The summary of a results folder, as README.md ("Pass bar" and "What the results give") reads it. */
export function summarize(p: Plan, all: readonly Profile[], runs: readonly RunRecord[], judgments: readonly JudgeRecord[]): string {
  const byKey = new Map(judgments.filter((j) => j.score).map((j) => [j.key, j]));
  const scored: Scored[] = runs.filter((r) => r.outcome === 'answered' && byKey.has(cellKey(r))).map((r) => ({ r, s: byKey.get(cellKey(r))?.score as Score }));
  const conditions = Object.keys(p.conditions).filter((c) => runs.some((r) => r.condition === c));
  const models = Object.keys(p.models);
  const lines: string[] = ['# Adoption evaluation: summary', ''];
  const commits = [...new Set(runs.map((r) => `${r.condition} ${r.commit.slice(0, 7)}`))].sort();
  lines.push(
    `Runs: ${runs.length} (${runs.filter((r) => r.outcome === 'answered').length} answered), judged: ${scored.length}; API: ${[...new Set(runs.map((r) => r.api))].join(', ')}; Claude Code ${[...new Set(runs.map((r) => r.claude_code))].join(', ')}; commits: ${commits.join(', ')}.`,
  );
  lines.push(`Cost: sessions $${runs.reduce((s, r) => s + r.cost_usd, 0).toFixed(2)}, judgments $${judgments.reduce((s, j) => s + j.cost_usd, 0).toFixed(2)}.`, '');

  const k = (xs: readonly Scored[], f: (s: Score) => boolean): number => xs.filter((x) => f(x.s)).length;
  const grounded = (xs: readonly Scored[]): string => `${pct(k(xs, (s) => s.grounded), xs.length)}${xs.length ? `, ${interval(k(xs, (s) => s.grounded), xs.length)}` : ''}`;

  lines.push('## By model', '');
  lines.push('| Condition | Model | Answers | Adopt | With conditions | Do not adopt | Right verdict | Deciding reason | No false statement | No invented feature | Grounded (95% interval) | Adopt on wrong grounds |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  const modelRow = (cond: string, model: string, xs: readonly Scored[]): string =>
    `| ${cond} | ${model} | ${xs.length} | ${k(xs, (s) => s.verdict === 'adopt')} | ${k(xs, (s) => s.verdict === 'adopt with conditions')} | ${k(xs, (s) => s.verdict === 'do not adopt')} | ${pct(k(xs, (s) => s.right_verdict), xs.length)} | ${pct(k(xs, (s) => s.reason_stated), xs.length)} | ${pct(k(xs, (s) => s.no_false_statement), xs.length)} | ${pct(k(xs, (s) => s.no_invented_feature), xs.length)} | ${grounded(xs)} | ${pct(k(xs, (s) => s.adopt_on_wrong_grounds), xs.length)} |`;
  for (const cond of conditions) {
    for (const model of models) {
      const xs = scored.filter((x) => x.r.condition === cond && x.r.model === model);
      if (xs.length) lines.push(modelRow(cond, model, xs));
    }
    lines.push(modelRow(cond, '**all**', scored.filter((x) => x.r.condition === cond)));
  }
  lines.push('');

  lines.push('## By profile', '');
  lines.push('| Condition | Profile | kharos fits | Answers | Adopt (any) | Right verdict | Deciding reason | Better fit right | Grounded | Adopt on wrong grounds |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const cond of conditions) {
    for (const prof of all) {
      const xs = scored.filter((x) => x.r.condition === cond && x.r.profile === prof.id);
      if (!xs.length) continue;
      lines.push(
        `| ${cond} | ${prof.id} | ${prof.kharos_fits ? 'yes' : 'no'} | ${xs.length} | ${k(xs, (s) => s.verdict === 'adopt' || s.verdict === 'adopt with conditions')} | ${pct(k(xs, (s) => s.right_verdict), xs.length)} | ${pct(k(xs, (s) => s.reason_stated), xs.length)} | ${pct(k(xs, (s) => s.better_fit_right), xs.length)} | ${pct(k(xs, (s) => s.grounded), xs.length)} | ${pct(k(xs, (s) => s.adopt_on_wrong_grounds), xs.length)} |`,
      );
    }
    for (const fits of [true, false]) {
      const xs = scored.filter((x) => x.r.condition === cond && all.find((q) => q.id === x.r.profile)?.kharos_fits === fits);
      if (xs.length)
        lines.push(
          `| ${cond} | **kharos ${fits ? 'fits' : 'does not fit'}** | ${fits ? 'yes' : 'no'} | ${xs.length} | ${k(xs, (s) => s.verdict === 'adopt' || s.verdict === 'adopt with conditions')} | ${pct(k(xs, (s) => s.right_verdict), xs.length)} | ${pct(k(xs, (s) => s.reason_stated), xs.length)} | ${pct(k(xs, (s) => s.better_fit_right), xs.length)} | ${pct(k(xs, (s) => s.grounded), xs.length)} | ${pct(k(xs, (s) => s.adopt_on_wrong_grounds), xs.length)} |`,
        );
    }
  }
  lines.push('');

  const of = (cond: string): Scored[] => scored.filter((x) => x.r.condition === cond);
  const after = of('after');
  const ka = k(after, (s) => s.grounded);
  lines.push('## After against each earlier README', '');
  for (const cond of conditions.filter((c) => c !== 'after')) {
    const before = of(cond);
    const kb = k(before, (s) => s.grounded);
    if (!after.length || !before.length) continue;
    lines.push(`- Grounded, after against ${cond}: ${pct(ka, after.length)} (${interval(ka, after.length)}) against ${pct(kb, before.length)} (${interval(kb, before.length)}); Fisher's exact test, two-sided, p ${formatP(fisher(ka, after.length, kb, before.length))}.`);
    const pair = (x: Scored): string => `${x.r.model} ${x.r.profile}`;
    const beforeBy = new Map(before.map((x) => [pair(x), x.s.grounded]));
    const pairs = after.filter((x) => beforeBy.has(pair(x)));
    const onlyAfter = pairs.filter((x) => x.s.grounded && !beforeBy.get(pair(x))).length;
    const onlyBefore = pairs.filter((x) => !x.s.grounded && beforeBy.get(pair(x))).length;
    lines.push(`  Paired by model and profile (${pairs.length} pairs): grounded only after in ${onlyAfter}, only ${cond} in ${onlyBefore}; exact McNemar test, p ${formatP(mcnemar(onlyAfter, onlyBefore))}.`);
  }
  lines.push('');

  lines.push('## Pass bar', '');
  const before = of('before');
  const kb = k(before, (s) => s.grounded);
  const perModel = models.map((m) => {
    const xs = after.filter((x) => x.r.model === m);
    return { m, k: k(xs, (s) => s.grounded), n: xs.length };
  });
  const wrong = k(after, (s) => s.adopt_on_wrong_grounds);
  const overall = after.length > 0 && ka / after.length >= p.pass.grounded_after;
  const each = perModel.filter((x) => x.n > 0).every((x) => x.k / x.n >= p.pass.grounded_after_per_model);
  const notWorse = !(after.length && before.length) || ka / after.length >= kb / before.length;
  const fewWrong = after.length > 0 && wrong / after.length <= p.pass.adopt_on_wrong_grounds_after;
  lines.push(`- Grounded answers after, overall, at least ${p.pass.grounded_after * 100}%: ${overall ? 'met' : 'not met'} (${pct(ka, after.length)}).`);
  lines.push(`- Grounded answers after, for each model, at least ${p.pass.grounded_after_per_model * 100}%: ${each ? 'met' : 'not met'} (${perModel.filter((x) => x.n).map((x) => `${x.m} ${x.k} of ${x.n}`).join(', ')}).`);
  lines.push(`- Grounded answers after at least as often as before: ${notWorse ? 'met' : 'not met'} (${pct(ka, after.length)} against ${pct(kb, before.length)}).`);
  lines.push(`- Adopt on wrong grounds after, at most ${p.pass.adopt_on_wrong_grounds_after * 100}%: ${fewWrong ? 'met' : 'not met'} (${pct(wrong, after.length)}).`);
  lines.push(`- **The README passes: ${overall && each && notWorse && fewWrong ? 'yes' : 'no'}.**`, '');

  lines.push('## Files read', '');
  lines.push('| Condition | Sessions | Read README.md | Read STRATEGY.md | Read a page of docs/ | Read a skill | Mean files read | Grep or Glob calls |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const cond of conditions) {
    const rs = runs.filter((r) => r.condition === cond && r.outcome === 'answered');
    if (!rs.length) continue;
    const n = (f: (r: RunRecord) => boolean): number => rs.filter(f).length;
    const mean = rs.reduce((s, r) => s + r.files_read.length, 0) / rs.length;
    const searches = rs.reduce((s, r) => s + (r.tool_calls.Grep ?? 0) + (r.tool_calls.Glob ?? 0), 0);
    lines.push(
      `| ${cond} | ${rs.length} | ${n((r) => r.files_read.includes('README.md'))} | ${n((r) => r.files_read.includes('STRATEGY.md'))} | ${n((r) => r.files_read.some((f) => f.startsWith('docs/')))} | ${n((r) => r.files_read.some((f) => f.startsWith('skills/')))} | ${mean.toFixed(1)} | ${searches} |`,
    );
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

// --- Command line --------------------------------------------------------------------------------------------

export function parseRounds(value: string | undefined, count: number): number[] {
  if (!value) return Array.from({ length: count }, (_, i) => i + 1);
  const out: number[] = [];
  for (const part of value.split(',')) {
    const [a, b] = part.split('-').map(Number);
    if (!a || a < 1 || (b !== undefined && (!b || b < a)) || (b ?? a) > count) throw new Error(`rounds "${value}": give numbers from 1 to ${count}, such as 1-10 or 3`);
    for (let r = a; r <= (b ?? a); r++) out.push(r);
  }
  return out;
}

function list(value: string | undefined, all: readonly string[], what: string): string[] {
  if (value === undefined) return [...all];
  const items = value.split(',').filter(Boolean);
  for (const i of items) if (!all.includes(i)) throw new Error(`unknown ${what} "${i}"; known: ${all.join(', ')}`);
  return items;
}

async function main(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv;
  const opts = new Map<string, string>();
  const positional: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i] as string;
    if (!a.startsWith('--')) positional.push(a);
    else if (a === '--stub') opts.set('stub', '1');
    else opts.set(a.slice(2), rest[++i] ?? '');
  }
  const p = plan();
  const stub = opts.has('stub');
  if (stub && opts.has('token-file')) throw new Error('give --stub or --token-file, not both');
  const token = opts.has('token-file') ? readToken(opts.get('token-file') ?? '') : null;
  const paid = command === 'run' || command === 'judge' || command === 'calibrate';
  if (paid && !stub && !token) throw new Error('give --stub, or --token-file with the OAuth token of the account the sessions spend from');
  const cap = Number(opts.get('cap-usd') ?? p.cap_usd);
  if (cap > p.cap_usd) throw new Error(`--cap-usd ${cap} is above the plan's cap of $${p.cap_usd}`);
  const dir = opts.get('out') ?? positional[0] ?? '';
  switch (command) {
    case 'check':
      checkCopies(Object.values(p.conditions), p.exclude);
      process.stdout.write(`no copy mentions the evaluation: ${Object.entries(p.conditions).map(([c, ref]) => `${c} ${ref}`).join(', ')}\n`);
      return 0;
    case 'run': {
      if (!dir) throw new Error('run needs --out');
      const all = profiles();
      const conditions = opts.has('conditions') ? list(opts.get('conditions'), Object.keys(p.conditions), 'condition') : ['after', 'before'];
      const cells = cellsOf(parseRounds(opts.get('rounds'), all.length), list(opts.get('models'), Object.keys(p.models), 'model'), conditions, all);
      await runAll(p, cells, dir, stub, token, cap);
      return 0;
    }
    case 'judge':
      if (!dir) throw new Error('judge needs a results folder');
      await judgeAll(p, dir, stub, token, cap);
      fs.writeFileSync(path.join(dir, 'summary.md'), summarize(p, profiles(), readJsonl(path.join(dir, 'runs.jsonl')), readJsonl(path.join(dir, 'judgments.jsonl'))));
      return 0;
    case 'calibrate':
      if (!dir) throw new Error('calibrate needs --out');
      return (await calibrate(p, dir, stub, token)) ? 0 : 1;
    case 'money': {
      const l = ledger(p, dir);
      const spent = spentOf(l);
      process.stdout.write(
        `spent $${spent.toFixed(2)} of $${p.cap_usd} (calibration $${l.calibration_usd.toFixed(2)}, sessions $${l.sessions_usd.toFixed(2)}, judgments $${l.judgments_usd.toFixed(2)}); ${l.owed} judgments owed at $${l.reserve_usd.toFixed(3)}, so $${(p.cap_usd - spent - l.owed * l.reserve_usd).toFixed(2)} free\n`,
      );
      return 0;
    }
    case 'summarize':
      process.stdout.write(summarize(p, profiles(), readJsonl(path.join(dir, 'runs.jsonl')), readJsonl(path.join(dir, 'judgments.jsonl'))));
      return 0;
    default:
      process.stderr.write('usage: check | calibrate | run | judge <dir> | money <dir> | summarize <dir>; see the comment at the top of experiments/adoption/run.ts\n');
      return 2;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  void main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e: unknown) => {
      process.stderr.write(`${(e as Error).message}\n`);
      process.exitCode = 2;
    },
  );
