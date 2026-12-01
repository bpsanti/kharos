import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reportAsk } from '../src/body.ts';
import { resolvePaths, type Paths } from '../src/paths.ts';
import type { Ctx } from '../src/hook.ts';
import type { RemoteHeads } from '../src/repo.ts';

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

/** The options of a question as setup prints them: label, recommended or not, and the preview between the markers. */
export function optionsOf(text: string): Array<{ label: string; recommended: boolean; preview: string[] }> {
  return [...text.matchAll(/^--- option (\d+): "([^"]+)"( \(recommended\))?; [^\n]* ---\n([\s\S]*?)\n--- end of option \1 ---$/gm)].map((m) => ({
    label: m[2] as string,
    recommended: !!m[3],
    preview: (m[4] as string).split('\n'),
  }));
}

/** The pages printed between `--- page i of n ---` markers, in order. */
export function pagesOf(text: string): string[] {
  return [...text.matchAll(/^--- page (\d+) of \d+ ---\n([\s\S]*?)\n--- end of page \1 ---$/gm)].map((m) => m[2] as string);
}

/**
 * The text a set of confirm pages holds, each page's title and fences taken off: what the pages put back together.
 * Each page must be its title, then one fence, the text, and the same fence, longer than any run of backticks in it.
 */
export function confirmTextOf(pages: readonly string[]): string {
  return pages
    .flatMap((p) => {
      const lines = p.split('\n');
      const fence = lines[1] as string;
      if (!/^`{3,}$/.test(fence) || lines.at(-1) !== fence) throw new Error(`a confirm page is not fenced:\n${p}`);
      const inside = lines.slice(2, -1);
      const longest = Math.max(0, ...inside.flatMap((l) => [...l.matchAll(/`+/g)].map((m) => m[0].length)));
      if (fence.length <= longest) throw new Error(`the fence of a confirm page is not longer than a run of backticks in it:\n${p}`);
      return inside;
    })
    .join('\n');
}
