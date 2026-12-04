import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reportAsk } from '../src/body.ts';
import { LIST_OPTIONS, LIST_TEXT_ROWS, listRows, listTextRows, TERMINAL_ROWS, type ListOption } from '../src/question.ts';
import { resolvePaths, type Paths } from '../src/paths.ts';
import type { Ctx } from '../src/hook.ts';
import type { RemoteHeads } from '../src/repo.ts';
import { painter, type Look } from '../src/render.ts';

export const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

export function fixture(name: string): string {
  return fs.readFileSync(path.join(FIXTURES, name), 'utf8');
}

export interface Sandbox {
  dir: string;
  env: NodeJS.ProcessEnv;
  paths: Paths;
  ctx: (now: number) => Ctx;
}

/**
 * A KHAROS_HOME in a temporary folder, with a fake `claude` binary that answers `auth status` and
 * `-p --cloud` the way the real one does.
 */
export function sandbox(opts: { auth?: Record<string, unknown>; send?: Record<string, unknown> } = {}): Sandbox {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-test-'));
  const auth = opts.auth ?? { loggedIn: true, authMethod: 'claude.ai', orgId: 'org-test', email: 'person@example.com', subscriptionType: 'max' };
  const send = opts.send ?? { ok: true, session_id: 'cse_01TESTSESSIONAAAAAAAAAAA', url: 'https://claude.ai/code/session_01TESTSESSIONAAAAAAAAAAA' };
  const bin = path.join(dir, 'claude');
  fs.writeFileSync(
    bin,
    [
      '#!/bin/sh',
      `if [ "$1" = auth ]; then printf '%s\\n' '${JSON.stringify(auth)}'; exit 0; fi`,
      `if [ "$1" = --version ]; then echo '2.1.332 (Claude Code)'; exit 0; fi`,
      `if [ "$1" = -p ]; then cat > "${dir}/sent.txt"; printf '%s\\n' '${JSON.stringify(send)}'; exit 0; fi`,
      'exit 1',
    ].join('\n'),
    { mode: 0o755 },
  );
  const env: NodeJS.ProcessEnv = { HOME: dir, KHAROS_HOME: path.join(dir, 'kharos'), KHAROS_CLAUDE_BIN: bin, KHAROS_RELEASES_API: 'off', PATH: process.env.PATH ?? '' };
  const paths = resolvePaths(env);
  return { dir, env, paths, ctx: (now: number) => ({ paths, now, env, ownerType: () => null }) };
}

export const HEADS_OK: RemoteHeads = { readable: true, empty: false, defaultBranch: 'main', hasRevision: true, error: null };
export const HEADS_EMPTY: RemoteHeads = { readable: true, empty: true, defaultBranch: null, hasRevision: false, error: null };

export function writeConfig(sb: Sandbox, extra: Record<string, unknown> = {}): void {
  fs.mkdirSync(path.dirname(sb.paths.config), { recursive: true });
  fs.writeFileSync(
    sb.paths.config,
    JSON.stringify({
      version: 1,
      default_profile: 'demo',
      profiles: { demo: { repo: 'https://github.com/example/demo', environment: 'env_01TESTENVIRONMENT' } },
      outputs: [],
      ...extra,
    }),
  );
}

/** A RemoteTrigger answer as hooks receive it. */
export function response(status: number, json: unknown, summary = ''): Record<string, unknown> {
  const out: Record<string, unknown> = { status, json: typeof json === 'string' ? json : JSON.stringify(json) };
  if (summary) out.summary = summary;
  return out;
}

export const T0 = Date.parse('2026-11-25T18:57:30Z');

/** Runs `fn` with stdout and stderr captured, the way a hook or command prints them. */
export async function captured<T>(fn: () => T | Promise<T>): Promise<{ value: T; stdout: string; stderr: string }> {
  const out = process.stdout.write;
  const err = process.stderr.write;
  const outs: string[] = [];
  const errs: string[] = [];
  // Only text is captured: the test runner's own messages are buffers and go through.
  const capture = (stream: NodeJS.WriteStream, real: typeof process.stdout.write, into: string[]) =>
    ((c: string | Uint8Array, ...rest: unknown[]) => {
      if (typeof c !== 'string') return (real as (...a: unknown[]) => boolean).call(stream, c, ...rest);
      into.push(c);
      const done = rest.find((r) => typeof r === 'function') as (() => void) | undefined;
      done?.();
      return true;
    }) as typeof process.stdout.write;
  process.stdout.write = capture(process.stdout, out, outs);
  process.stderr.write = capture(process.stderr, err, errs);
  try {
    const value = await fn();
    return { value, stdout: outs.join(''), stderr: errs.join('') };
  } finally {
    process.stdout.write = out;
    process.stderr.write = err;
  }
}

/**
 * The lines a session's log gains when it answers kharos's request for one part of its final report: the
 * request, then, after it thought, the part as the only message of a turn. The request shows at `at` ms.
 */
export function partTurn(at: number, ask: string, part: string): string[] {
  const line = (ms: number, text: string) => `[${new Date(at + ms).toISOString()}] ${text}`;
  return [
    line(0, `user: ${ask}`),
    line(1_000, 'init: model=claude-opus-5-5 cwd=/home/user/demo'),
    line(3_000, 'assistant: [thinking]'),
    line(6_000, `assistant: ${part}`),
    line(6_100, `result: success is_error=false turns=1 duration=6s — ${part}`),
  ];
}

/**
 * A send for `kharos wait` on a fake clock: the session answers each request for a part of its final
 * report with that part of `parts`, two seconds after the request, and says nothing to any other message.
 */
export function reportAnswers(log: { text: string }, now: () => number, parts: readonly string[] = ['Done.'], sent: string[] = []) {
  return (_paths: unknown, _id: string, text: string): void => {
    sent.push(text);
    const n = Number(/^kharos: send part (\d+)/.exec(text)?.[1]);
    if (!n || n > parts.length) return;
    log.text = [log.text.trimEnd(), ...partTurn(now() + 2_000, text, `KHAROS-PART ${n}/${parts.length} ${parts[n - 1]}`)].join('\n');
  };
}

/** A log that ends with the end mark, followed by the one-part final report kharos asked for 5 seconds later. */
export function withReport(log: string, text = 'Done.'): string {
  const stamps = [...log.matchAll(/^\[(\d{4}-[^\]]+Z)\]/gm)];
  const last = Date.parse(stamps.at(-1)?.[1] ?? '');
  return [log.trimEnd(), ...partTurn(last + 5_000, reportAsk(1, null), `KHAROS-PART 1/1 ${text}`)].join('\n');
}

/** The key/value pairs of a SKILL.md frontmatter block, the part Claude Code reads. */
export function frontmatter(text: string): Record<string, string> {
  const lines = text.split('\n');
  assert.equal(lines[0], '---');
  const end = lines.indexOf('---', 1);
  assert.ok(end > 0, 'the frontmatter is closed');
  const out: Record<string, string> = {};
  for (const line of lines.slice(1, end)) {
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

/** A question drawn as a list, as kharos prints it: its own text, its options in order with what each runs, and the details. */
export interface ListQuestion {
  header: string;
  question: string;
  options: Array<ListOption & { recommended: boolean }>;
  details: string | null;
  /** The line before the details: whether they are written before the question too, and why. */
  detailsLine: string | null;
}

const ASK = /^Ask one AskUserQuestion call with this one question alone, single-select, header "([^"]+)", and no preview on any option/m;

/** One list question, from the text of its call. */
function parseList(text: string): ListQuestion {
  const header = ASK.exec(text)?.[1];
  assert.ok(header, `a list question is printed:\n${text}`);
  const question = /^The question, its own text: "(.*)"$/m.exec(text)?.[1] ?? '';
  const options = [...text.matchAll(/^--- option (\d+): "([^"]+)"( \(recommended\))?; it runs ([^\n]*) ---\n([\s\S]*?)\n--- end of option \1 ---$/gm)].map((m) => ({
    label: m[2] as string,
    recommended: !!m[3],
    runs: m[4] as string,
    description: m[5] as string,
  }));
  const details = /^--- details ---\n([\s\S]*?)\n--- end of details ---$/m.exec(text)?.[1] ?? null;
  const detailsLine = /^(The details, which .*)$/m.exec(text)?.[1] ?? null;
  return { header, question, options, details, detailsLine };
}

/** Every list question printed in the text, in order: the one asked first, then those "Choose one by one" asks. */
export function listsOf(text: string): ListQuestion[] {
  const lines = text.split('\n');
  const starts = lines.flatMap((l, i) => (ASK.test(l) ? [i] : []));
  return starts.map((from, k) => parseList(lines.slice(from, starts[k + 1] ?? lines.length).join('\n')));
}

/** The first list question printed in the text, the one asked first. */
export function listOf(text: string): ListQuestion {
  const all = listsOf(text);
  assert.ok(all.length > 0, `a list question is printed:\n${text}`);
  return all[0] as ListQuestion;
}

/** One list question fits: the rows of a terminal of 100 by TERMINAL_ROWS, and 2 to 4 options of one paragraph each. */
export function assertQuestionFits(q: ListQuestion): void {
  const text = [q.question, ...q.options.map((o) => `${o.label}: ${o.description}`)].join('\n');
  assert.ok(q.header.length <= 12, `a header of at most 12 characters: ${q.header}`);
  assert.ok(q.options.length >= 2 && q.options.length <= LIST_OPTIONS, `2 to ${LIST_OPTIONS} options: ${q.options.map((o) => o.label).join(', ')}`);
  for (const o of q.options) assert.ok(o.description && !o.description.includes('\n'), `${o.label}: one paragraph`);
  assert.ok(listRows(q.question, q.options) <= TERMINAL_ROWS, `${listRows(q.question, q.options)} rows on screen, over ${TERMINAL_ROWS}:\n${text}`);
  assert.ok(listTextRows(q.question, q.options) <= LIST_TEXT_ROWS, `${listTextRows(q.question, q.options)} rows of text, over ${LIST_TEXT_ROWS}:\n${text}`);
}

/**
 * Every list question in the text fits a terminal of 100 columns by TERMINAL_ROWS rows, every row of its frame
 * counted, and its own text with the descriptions takes at most LIST_TEXT_ROWS rows; each is the only question of its
 * call, with 2 to 4 options, each described in one paragraph, and no page or preview. Returns the first.
 */
export function assertListFits(text: string): ListQuestion {
  const all = listsOf(text);
  assert.ok(all.length > 0, `a list question is printed:\n${text}`);
  for (const q of all) assertQuestionFits(q);
  assert.doesNotMatch(text, /^--- page \d+ of \d+ ---$|^Question \d+ \(header|preview:/m, 'no other question, no page and no preview');
  return all[0] as ListQuestion;
}

/** No color and no width: every line whole, for a test of what a line says rather than of where it breaks. */
export const WIDE: Look = { paint: painter(false), width: Infinity };
