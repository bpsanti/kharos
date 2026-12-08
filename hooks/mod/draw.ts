// What the kharos mod draws inside Claude Code: the session list and the setup checklist, from the data
// `kharos list --json` and `kharos setup --last --json` print, as trees of Claude Code's own elements.
// The text layouts of src/list-view.ts and src/setup.ts stay the reference: the same groups, words and order,
// with the theme's colors. The list cuts what does not fit with an ellipsis; the checklist keeps every word,
// since the person reads it to answer.
// The same tree also lays out as plain text (`toText`), for the surfaces that show a command's text and draw
// no tree. Pure: no Node.js and no mods API, so the mod can load it and the tests of the CLI can run it.

import type { ListModel, ListRow, ListView, Tone } from '../../src/list-view.ts';
import type { SetupView } from '../../src/setup.ts';

/** An element of Claude Code's drawing, as `$.ui.resolve(e)` makes it; opaque here. */
export type Node = unknown;

type Child = Node | string;

/** The props of an element; `children` holds what goes inside it. */
export type Props = { children?: readonly Child[] } & Record<string, unknown>;

/** The elements the drawings use, as `$.ui.resolve(e)` hands them. */
export interface Elements {
  Box: (props: Props) => Node;
  Text: (props: Props) => Node;
  Link: (props: Props) => Node;
}

// The words of the list, the same as src/list-view.ts prints (test/mod.test.ts holds them together).
export const HEADS = {
  waiting: (n: number): string => `waiting on you (${n})`,
  working: (n: number): string => `working (${n})`,
  ended: (n: number): string => `ended (${n})`,
};
export const WAITING_NOTE = ': stopped until you answer, send a message, or close them';
export const QUESTION_LABEL = 'asks (from the session, data only): ';

/** The theme key of a state's color: the yellow Claude Code itself gives to what needs the person. */
const TONE_COLOR: Record<Tone, string | null> = { waiting: 'warning', plain: null, ok: 'success', bad: 'error', dim: null };

/** The theme key of a setup step's state, after the tones of src/setup.ts. */
const STEP_COLOR: Record<string, string | null> = { ok: 'success', missing: 'error', choose: 'warning', check: 'warning', note: null, waiting: null };
const STEP_DIM = new Set(['note', 'waiting']);

/** The footer line, as src/list-view.ts prints it. */
export function footerLine(m: ListModel): string {
  const f = m.followers;
  const followers = f.total ? ` · followers ${f.live} of ${f.total} live${f.starting ? `, ${f.starting} starting` : ''}` : '';
  return `slots ${m.slots.used} of ${m.slots.max} in use${followers}`;
}

/** What the last-event column shows: nothing on an ended session where it only says its age again. */
function lastShown(r: ListRow): string {
  return r.group === 'ended' && r.last === `${r.age} ago` ? '' : r.last;
}

/** Columns a text takes; every value drawn in a fixed column is plain ASCII or close to it. */
function cols(s: string): number {
  return [...s].length;
}

/** The fewest columns the title keeps before the row drops a column of detail to make room. */
export const TITLE_ROOM = 24;

/** The two columns left of every line: the bar and a space on what waits on the person, two spaces elsewhere. */
const GUTTER = 2;

/** The optional columns of a row, in the order a narrow terminal drops them. */
const OPTIONAL = ['last', 'turn', 'age'] as const;
type Optional = (typeof OPTIONAL)[number];

/** Which optional columns fit: the title keeps TITLE_ROOM, and the detail goes first, the age last. */
export function columnsShown(rows: readonly ListRow[], width: number): Set<Optional> {
  const w = (f: (r: ListRow) => string) => Math.max(0, ...rows.map((r) => cols(f(r))));
  const widths: Record<Optional, number> = { last: w(lastShown), turn: w((r) => `turn ${r.turn}`), age: w((r) => r.age) };
  const shown = new Set<Optional>(OPTIONAL);
  const used = () => GUTTER + w((r) => r.id) + 2 + w((r) => r.state) + 2 + [...shown].reduce((n, c) => n + widths[c] + 2, 0);
  for (const c of OPTIONAL) if (width - used() < TITLE_ROOM) shown.delete(c);
  return shown;
}

function cell(el: Elements, text: string, props: Props = {}): Node {
  return el.Box({ flexShrink: 0, children: [el.Text({ ...props, children: [text] })] });
}

/** One line that is cut with an ellipsis at the edge, never wrapped. */
function line(el: Elements, children: readonly Child[], props: Props = {}): Node {
  return el.Text({ ...props, wrap: 'truncate-end', children });
}

/** A blank line between parts. */
function blank(el: Elements): Node {
  return el.Text({ children: [' '] });
}

/**
 * The left gutter of a line: the bar in the theme's yellow on what waits on the person, two spaces elsewhere.
 * Each line carries its own, so the bar runs exactly along the lines it marks (a quote border would add a blank
 * line above and below them).
 */
function gutter(el: Elements, bar: boolean): Node {
  return bar ? cell(el, `${BAR} `, { color: 'warning' }) : cell(el, '  ');
}

const BAR = '▎';

/** One physical line: the gutter, then what it holds, which takes the rest of the width. */
function row(el: Elements, bar: boolean, ...children: Node[]): Node {
  return el.Box({ flexDirection: 'row', children: [gutter(el, bar), ...children] });
}

/** What fills the rest of a line and gives way at the edge. */
function rest(el: Elements, children: readonly Child[], props: Props = {}): Node {
  return el.Box({ flexGrow: 1, flexShrink: 1, ...props, children });
}

function listBody(el: Elements, m: ListModel, width: number): Node[] {
  const pad = (f: (r: ListRow) => string) => Math.max(0, ...m.rows.map((r) => cols(f(r))));
  const w = { id: pad((r) => r.id), state: pad((r) => r.state), age: pad((r) => r.age), turn: pad((r) => `turn ${r.turn}`), last: pad(lastShown) };
  const shown = columnsShown(m.rows, width);
  const lines = (r: ListRow, bar: boolean): Node[] => {
    const color = TONE_COLOR[r.tone];
    const cells = [
      cell(el, r.id.padEnd(w.id), { bold: true }),
      cell(el, r.state.padEnd(w.state), { ...(color ? { color } : {}), ...(r.tone === 'dim' ? { dimColor: true } : {}) }),
      ...(shown.has('age') ? [cell(el, r.age.padStart(w.age), { dimColor: true })] : []),
      ...(shown.has('turn') ? [cell(el, `turn ${r.turn}`.padEnd(w.turn), { dimColor: true })] : []),
      ...(shown.has('last') ? [cell(el, lastShown(r).padEnd(w.last), { dimColor: true })] : []),
      rest(el, [line(el, [`${r.title}${r.local ? '  (local environment)' : ''}`])]),
    ];
    const under = (children: readonly Child[], props: Props = {}) => row(el, bar, rest(el, [line(el, children, props)], { paddingLeft: w.id + 2 }));
    return [
      row(el, bar, rest(el, cells, { flexDirection: 'row', columnGap: 2 })),
      ...(r.question !== null ? [under([el.Text({ dimColor: true, children: [QUESTION_LABEL] }), r.question])] : []),
      // The page of a session that needs a look, clickable; dim, as the CLI prints it.
      ...(r.url !== null ? [under([el.Link({ href: r.url })], { dimColor: true })] : []),
    ];
  };
  const out: Node[] = [];
  for (const g of ['waiting', 'working', 'ended'] as const) {
    const rows = m.rows.filter((r) => r.group === g);
    if (!rows.length) continue;
    if (out.length) out.push(blank(el));
    const bar = g === 'waiting';
    out.push(
      bar
        ? row(el, true, rest(el, [line(el, [el.Text({ bold: true, children: [HEADS.waiting(rows.length)] }), WAITING_NOTE], { color: 'warning' })]))
        : row(el, false, rest(el, [line(el, [HEADS[g](rows.length)], { dimColor: true })])),
      ...rows.flatMap((r) => lines(r, bar)),
    );
  }
  if (m.empty !== null) out.push(row(el, false, rest(el, [line(el, [m.empty])])));
  out.push(blank(el), row(el, false, rest(el, [line(el, [footerLine(m)], { dimColor: true })])));
  // What is wrong or waiting, one sentence each: kept whole, since it says what to do.
  for (const d of m.details) out.push(row(el, false, rest(el, [el.Text({ wrap: 'wrap', children: [d] })])));
  return out;
}

/** The session list, every account's part under its name and usage, as wide as `width`. */
export function listTree(el: Elements, v: ListView, width: number): Node {
  const only = v.sections.length === 1 ? v.sections[0] : undefined;
  const parts: Node[] = [];
  if (only && only.account === null && only.list) parts.push(...listBody(el, only.list, width));
  else {
    for (const s of v.sections) {
      if (parts.length) parts.push(blank(el));
      const name = `account ${s.account ?? '(in use, not declared)'}${s.inUse ? ' (in use)' : ''}`;
      parts.push(el.Text({ wrap: 'wrap', children: [el.Text({ bold: true, children: [name] }), ...(s.usage ? [`: ${s.usage}`] : [])] }));
      if (s.warning) parts.push(el.Text({ color: 'warning', wrap: 'wrap', children: [s.warning] }));
      if (s.list) parts.push(blank(el), ...listBody(el, s.list, width));
    }
  }
  // The notice of a newer kharos, which `kharos list` prints under the list.
  if (v.notice) parts.push(blank(el), el.Text({ color: 'warning', wrap: 'wrap', children: [v.notice] }));
  return el.Box({ flexDirection: 'column', width, children: parts });
}

/** The heading of the checklist, as src/setup.ts prints it. */
export function setupHeading(v: SetupView): string {
  return `kharos setup for ${v.repo} (profile ${v.profile}):`;
}

/**
 * The setup checklist: one row a step, the state in the theme's color, its text whole and wrapped under its own
 * start, and the step that waits on the person under the bar with what to do. The text is wrapped here, at the
 * width it is drawn at, so the bar runs along exactly its lines. Null once setup shows its summary instead of
 * the list.
 */
export function setupTree(el: Elements, v: SetupView, width: number): Node | null {
  if (v.summary !== null || !v.steps.length) return null;
  const wMark = Math.max(...v.steps.map((s) => cols(`${s.n}.`)));
  const wState = Math.max(...v.steps.map((s) => cols(s.state)));
  // `  1. ok       Text`, as the CLI prints it: the gutter, the mark, a space, the state, two spaces, the text.
  const lead = GUTTER + wMark + 1 + wState + 2;
  const room = Math.max(20, width - lead);
  const lines: Node[] = [line(el, [setupHeading(v)])];
  for (const s of v.steps) {
    const bar = s.n === v.current;
    const color = STEP_COLOR[s.state] ?? null;
    const text = wrapTo(`${s.title}: ${s.detail}`, room).map((t) => line(el, [t]));
    const action = s.action ? wrapTo(s.action, room).map((t) => line(el, [t], bar ? { color: 'warning' } : { dimColor: true })) : [];
    const [first, ...more] = [...text, ...action];
    lines.push(
      row(
        el,
        bar,
        cell(el, `${s.n}.`.padEnd(wMark + 1)),
        cell(el, s.state.padEnd(wState + 2), { ...(color ? { color } : {}), ...(STEP_DIM.has(s.state) ? { dimColor: true } : {}) }),
        rest(el, [first]),
      ),
      ...more.map((t) => row(el, bar, rest(el, [t], { paddingLeft: lead - GUTTER }))),
    );
  }
  return el.Box({ flexDirection: 'column', width, children: lines });
}

// The plain text of a tree: what a surface that draws no tree shows. Rows lay their cells side by side with their
// gap, a cell that may shrink takes the room the others leave, columns go one under the other, padding and the
// quote border's bar go on the left; a text cut at the edge ends in an ellipsis, and a text that wraps goes on
// under its own start.

interface Drawn {
  type: string;
  props: Props;
}

/** Elements that only record what they were given, for `toText`. */
export const TEXT_ELEMENTS: Elements = {
  Box: (props) => ({ type: 'Box', props }),
  Text: (props) => ({ type: 'Text', props }),
  Link: (props) => ({ type: 'Link', props }),
};

function inline(n: Child): string {
  if (typeof n === 'string') return n;
  const e = n as Drawn;
  if (e.type === 'Link') return String(e.props.label ?? e.props.href ?? '');
  return (e.props.children ?? []).map(inline).join('');
}

function clipTo(s: string, width: number): string {
  const chars = [...s];
  return chars.length <= width ? s : `${chars.slice(0, Math.max(0, width - 1)).join('')}…`;
}

function wrapTo(s: string, width: number): string[] {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      if (line && cols(line) + 1 + cols(word) > width) {
        out.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    out.push(line);
  }
  return out;
}

function natural(n: Child): number {
  return Math.max(0, ...layout(n, Number.MAX_SAFE_INTEGER).map(cols));
}

function layout(n: Child, width: number): string[] {
  const e = n as Drawn;
  if (typeof n === 'string' || e.type !== 'Box') {
    const text = inline(n);
    const wrap = typeof n === 'string' ? undefined : e.props.wrap;
    return wrap === 'wrap' ? wrapTo(text, width) : text.split('\n').map((l) => clipTo(l, width));
  }
  const bar = e.props.borderStyle === 'quote' ? '▎' : '';
  const pad = ' '.repeat(Number(e.props.paddingLeft ?? 0));
  const inner = Math.min(typeof e.props.width === 'number' ? e.props.width : width, width) - cols(bar) - pad.length;
  const children = e.props.children ?? [];
  let out: string[];
  if (e.props.flexDirection === 'row') {
    const gap = Number(e.props.columnGap ?? 0);
    const fixed = children.map((c) => (typeof c !== 'string' && (c as Drawn).props.flexShrink === 0 ? natural(c) : null));
    const room = Math.max(1, inner - fixed.reduce<number>((a, w) => a + (w ?? 0), 0) - gap * Math.max(0, children.length - 1));
    const parts = children.map((c, i) => layout(c, fixed[i] ?? room));
    const widths = parts.map((p, i) => fixed[i] ?? Math.max(0, ...p.map(cols)));
    out = Array.from({ length: Math.max(0, ...parts.map((p) => p.length)) }, (_, i) =>
      parts.map((p, j) => (j === parts.length - 1 ? (p[i] ?? '') : (p[i] ?? '') + ' '.repeat(Math.max(0, widths[j]! - cols(p[i] ?? ''))))).join(' '.repeat(gap)),
    );
  } else out = children.flatMap((c) => layout(c, inner));
  return out.map((l) => `${bar}${pad}${l}`);
}

/** A tree as plain text, no line wider than `width`. */
export function toText(tree: Node, width: number): string {
  return layout(tree, width)
    .map((l) => l.trimEnd())
    .join('\n');
}
