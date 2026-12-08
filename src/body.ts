// The routine body sent to RemoteTrigger `create`, and the protocol footer appended to the instruction.
// The body shape is not in the public tool reference; it is kept here, in one place, and matches what
// the service accepted in practice (name, enabled and run_once_at at the top level).

import crypto from 'node:crypto';
import type { Profile } from './config.ts';
import { clip, stripAnsi } from './render.ts';

export const DONE_MARK = 'KHAROS-DONE';
export const QUESTION_MARK = 'KHAROS-QUESTION';
/** The mark of a stop that is not the end: something the session started, or an event it follows, will wake it. */
export const WAIT_MARK = 'KHAROS-WAIT';

/** The whole line of each mark with its object, as the footer and the question whether it finished show it. */
const DONE_LINE = `${DONE_MARK} {"status":"ok|failed","pr":"<url or null>","branch":"<name or null>","summary":"<up to 200 characters>"}`;
const WAIT_LINE = `${WAIT_MARK} {"for":"<up to 100 characters>"}`;

/** Local guard on the instruction size; the service limit is not published. */
export const MAX_INSTRUCTION_CHARS = 50_000;

/**
 * A run date one year ahead: the routine is created disabled, so it never fires by itself, and a date
 * in the near years is one the service accepts.
 */
export function parkedRunAt(now: number): string {
  const d = new Date(now + 365 * 24 * 3600_000);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString().replace('.000Z', 'Z');
}

/** The mark that starts each part of a final report; /kharos:result puts the parts together. */
export const PART_MARK = 'KHAROS-PART';

/** The most characters a report part should have: under the about 2000 the log keeps of a message. */
export const PART_MAX = 1500;

/** How the message starts that asks a session for one part of its final report; the log shows it so. */
export const REPORT_ASK_MARK = 'kharos: send part';

/**
 * The service cuts each message of the log the monitor reads to about 2000 characters, and the log never
 * shows what a session only thought. A session that sends its report in parts by itself, with a call
 * between them, can write a part while it thinks, and that part never shows. The last message of a turn is
 * visible text, so the report is collected after the end mark, one part per turn, and, when the session
 * pushes, it also goes where it stays whole.
 */
export function reportLines(push: boolean): string[] {
  return [
    `- The monitor reads a log that keeps about 2000 characters of each message and never shows what you only thought, so it collects your final report after your end mark, one part per turn. It asks for each part in a message that starts with "${REPORT_ASK_MARK}". Answer each one with a single message that starts with the line ${PART_MARK} <i>/<n>, where <n> is how many parts the report has, and holds that part: at most ${PART_MAX} characters of plain text, nothing else, and no tool call after it. A short report is one part, ${PART_MARK} 1/1. Keep the report at hand, in a file for example, until every part was asked for.`,
    ...(push ? ['- Also put the whole report in the pull request description or in a file on your branch, where it stays whole.'] : []),
  ];
}

/**
 * The message that asks a session that wrote its end mark for one part of its final report. `total` is
 * null while no part reached the log, so the answer to the first one says how many there are.
 */
export function reportAsk(part: number, total: number | null): string {
  const rest = `at most ${PART_MAX} characters of plain text, nothing else, and no tool call after it.`;
  if (total === null) return `${REPORT_ASK_MARK} ${part} of your final report now. Answer with a single message that starts with the line ${PART_MARK} ${part}/<n>, where <n> is how many parts the report has, and holds that part: ${rest}`;
  return `${REPORT_ASK_MARK} ${part}/${total} of your final report now. Answer with a single message that starts with the line ${PART_MARK} ${part}/${total} and holds that part: ${rest}`;
}

/** How the message starts that asks a session whose turn closed without the end mark whether it finished; the log shows it so. */
export const END_PROBE_MARK = 'kharos: your turn closed without the end mark.';

/**
 * The one message kharos sends about a turn that closed without a declaration: only the session knows whether
 * it finished, so it is asked to say so, to say it waits for something that will wake it, or to go on. The
 * message shows both lines whole, since the session may not have them: its footer is from an earlier version,
 * or its context lost it.
 */
export function endProbe(): string {
  return [
    `${END_PROBE_MARK} If you have finished, send this line as your last message, with any other field your instructions asked it to have:`,
    DONE_LINE,
    'If you stopped to wait for something that will wake you, send this line as your last message:',
    WAIT_LINE,
    'If not, go on with your work.',
  ].join('\n');
}

/** The footer line a `--no-push` launch leaves out. */
export const PUSH_LINE = '- Commit and push work in progress at least every 30 minutes: an idle cloud machine can be paused and reclaimed.';

/** The protocol footer; `push` false leaves out the line that asks the session to push work in progress. */
export function footer(extraLines: readonly string[] = [], push = true): string {
  return [
    '',
    '---',
    'Protocol of the session monitor that follows this session (it reads your log):',
    `- When the work is truly finished and nothing runs in the background, send one last message that contains only this line, with no other text:`,
    DONE_LINE,
    `- If you need an answer to go on, send one last message that contains only this line, then stop and wait for the reply:`,
    `${QUESTION_MARK} {"question":"<up to 300 characters>"}`,
    `- If you stop while something you started or follow will wake you (a background command, a CI run you wait on), send one last message that contains only this line:`,
    WAIT_LINE,
    ...reportLines(push),
    ...(push ? [PUSH_LINE] : []),
    ...extraLines,
  ].join('\n');
}

/**
 * What a session that starts on a per-launch side branch must know: the branch is the base plus one
 * commit that only adds what kharos puts in the session, it goes away at close, and no pull request may carry it.
 */
export function sideBranchLines(branch: string, base: string, commit: string, adds = 'the kharos permission hook'): string[] {
  return [
    `- This session starts on branch ${branch}: ${base} plus one commit, ${commit}, that only adds ${adds} for this session. kharos deletes ${branch} when the session is closed, so never push to it.`,
    `- Do the work on a branch of your own. Before you open a pull request, take that commit out of your branch: run \`git fetch origin ${base}\` and then \`git rebase --onto FETCH_HEAD ${commit}\`, push the branch again with --force-with-lease, and open the pull request against ${base}. A kharos hook refuses a pull request, or a push into ${base}, that still carries that commit; a push of your own branch goes through.`,
  ];
}

export interface BodyInput {
  id: string;
  title: string;
  instruction: string;
  profile: Profile;
  model: string;
  /** Extra protocol lines, such as the session sheet a dedicated firstmate task needs. */
  footerLines?: readonly string[];
  /** false leaves out the footer line that asks the session to push work in progress (`--no-push`). */
  push?: boolean;
  uuid?: string;
  now: number;
}

export function buildCreateBody(input: BodyInput): Record<string, unknown> {
  const { profile } = input;
  const body: Record<string, unknown> = {
    name: `kharos ${input.id}: ${input.title}`.slice(0, 200),
    enabled: false,
    run_once_at: parkedRunAt(input.now),
    job_config: {
      ccr: {
        environment_id: profile.environment,
        session_context: {
          model: input.model,
          allowed_tools: profile.allowed_tools,
          sources: [{ git_repository: { url: profile.repo, revision: profile.revision } }],
        },
        events: [
          {
            data: {
              uuid: input.uuid ?? crypto.randomUUID(),
              session_id: '',
              type: 'user',
              parent_tool_use_id: null,
              message: { role: 'user', content: input.instruction + '\n' + footer(input.footerLines ?? [], input.push ?? true) },
            },
          },
        ],
      },
    },
  };
  if (!profile.connectors) body.clear_mcp_connections = true;
  return body;
}

export function sha256(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

/**
 * A remote string made safe to show on one line before it reaches an event or a person: escape sequences and
 * control characters (bidirectional overrides included) are taken out, runs of space become one, and it is cut
 * to `max` columns.
 */
export function clean(text: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  const flat = stripAnsi(text).replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim();
  return clip(flat, max);
}

/** Extracts the JSON object that follows a mark in a text, or null when there is none or it is cut. */
export function parseMark(text: string, mark: string): Record<string, unknown> | null {
  const at = text.lastIndexOf(mark + ' {');
  if (at < 0) return null;
  const start = at + mark.length + 1;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        try {
          const v = JSON.parse(text.slice(start, i + 1)) as unknown;
          return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function nullableString(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = clean(v, max);
  if (t === '' || t === 'null') return null;
  return t;
}

/** A branch name safe to show inside a git command: a plain ref name, or null. */
export function gitBranch(b: string | null): string | null {
  if (!b || !/^[A-Za-z0-9._/-]{1,200}$/.test(b)) return null;
  if (b.startsWith('-') || b.includes('..') || b.endsWith('.lock') || b.endsWith('/')) return null;
  return b;
}

/** The longest session sheet kept: a longer one is treated as missing, never cut, since firstmate parses it. */
export const SHEET_MAX = 600;

export interface DoneMark {
  status: 'ok' | 'failed';
  pr: string | null;
  branch: string | null;
  summary: string | null;
  /** Only asked of launches reported to a dedicated firstmate task. */
  sheet: string | null;
}

function wholeSheet(sheet: string | null): string | null {
  return sheet !== null && sheet.length <= SHEET_MAX ? sheet : null;
}

export function readDoneMark(text: string): DoneMark | null {
  const m = parseMark(text, DONE_MARK);
  if (!m) return null;
  const status = m.status === 'ok' || m.status === 'failed' ? m.status : null;
  if (!status) return null;
  const pr = nullableString(m.pr, 300);
  return {
    status,
    pr: pr && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(pr) ? pr : null,
    branch: gitBranch(nullableString(m.branch, 200)),
    summary: nullableString(m.summary, 200),
    sheet: wholeSheet(nullableString(m.sheet, Infinity)),
  };
}

export function readQuestionMark(text: string): string | null {
  const m = parseMark(text, QUESTION_MARK);
  if (!m) return null;
  return nullableString(m.question, 300);
}

/**
 * The wait mark in a text: what the session waits for (possibly null), or undefined when there is no whole mark.
 * A text that is only the mark, with no object, is one too; the mark with no object among other words is not.
 */
export function readWaitMark(text: string): { for: string | null } | undefined {
  if (text.trim() === WAIT_MARK) return { for: null };
  const m = parseMark(text, WAIT_MARK);
  if (!m) return undefined;
  return { for: nullableString(m.for, 100) };
}
