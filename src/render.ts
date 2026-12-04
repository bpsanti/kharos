// How kharos lays out what a person reads in a terminal: the session list, the setup checklist and the doctor's
// checks. The layout is the same with color and without it; color is added only when the output is a terminal
// that takes it, so the text that reaches a model, a pipe or a file never holds an escape code.

import { styleText } from 'node:util';

/**
 * The widest line the layouts write. Claude Code indents a reply by two columns, so a line of 98 stays whole
 * when the model shows it in a 100-column terminal.
 */
export const WIDTH = 98;

/** The fewest columns a wrapped text keeps, however wide its prefix is. */
const MIN_TEXT = 24;

/** The mark in the left gutter of what waits on the person: a group of sessions, a step to choose, a check to fix. */
export const BAR = '▎';

/** The gutter of a line that carries no bar: as wide as the bar and its space. */
export const GUTTER = '  ';

export type Style = 'accent' | 'bold' | 'dim' | 'ok' | 'bad';

const FORMATS: Record<Style, 'yellow' | 'bold' | 'dim' | 'green' | 'red'> = {
  accent: 'yellow',
  bold: 'bold',
  dim: 'dim',
  ok: 'green',
  bad: 'red',
};

/** Paints a text with styles, or returns it as it is when color is off. */
export type Paint = (styles: Style | readonly Style[] | null, text: string) => string;

export interface Look {
  paint: Paint;
  width: number;
}

/**
 * Whether to color: only on a terminal, never when NO_COLOR is set to anything (https://no-color.org), and never
 * on a terminal that says it cannot (TERM=dumb).
 */
export function colorWanted(stream: { isTTY?: boolean }, env: NodeJS.ProcessEnv): boolean {
  return stream.isTTY === true && !env.NO_COLOR && env.TERM !== 'dumb';
}

export function painter(color: boolean): Paint {
  if (!color) return (_styles, text) => text;
  return (styles, text) => {
    if (styles === null || text === '') return text;
    const list = (typeof styles === 'string' ? [styles] : styles).map((s) => FORMATS[s]);
    return list.length ? styleText(list, text, { validateStream: false }) : text;
  };
}

/** The plain look: no color, the full width. What every caller gets unless it writes to a terminal. */
export const PLAIN: Look = { paint: painter(false), width: WIDTH };

/** The look for a stream: color on a terminal that takes it, and no wider than that terminal. */
export function lookFor(stream: { isTTY?: boolean; columns?: number }, env: NodeJS.ProcessEnv): Look {
  const color = colorWanted(stream, env);
  const cols = stream.isTTY && stream.columns && stream.columns > 0 ? stream.columns : WIDTH;
  return { paint: painter(color), width: Math.max(MIN_TEXT * 2, Math.min(WIDTH, cols)) };
}

/** The columns a text takes: one per code point, which holds for the text kharos writes. */
export function cols(text: string): number {
  let n = 0;
  for (const _ of text) n++;
  return n;
}

export function padEnd(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - cols(text)));
}

export function padStart(text: string, width: number): string {
  return ' '.repeat(Math.max(0, width - cols(text))) + text;
}

/** A text cut to `width` columns, with an ellipsis where it was cut. */
export function clip(text: string, width: number): string {
  const chars = [...text];
  if (chars.length <= width) return text;
  return chars.slice(0, Math.max(0, width - 1)).join('') + '…';
}

/**
 * A text broken at its spaces into lines of at most `width` columns. A word is never cut unless `cut` asks for it:
 * one longer than a line, such as a link, a path or a branch name, goes on a line of its own, whole, and runs past
 * the width. Every word is kept, in order, so nothing of the text is lost to the layout.
 */
export function wrap(text: string, width: number, cut = false): string[] {
  const w = Math.max(1, width);
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line !== '' && cols(line) + 1 + cols(word) <= w) {
      line = `${line} ${word}`;
      continue;
    }
    if (line !== '') out.push(line.trimEnd());
    let rest = [...word];
    while (cut && rest.length > w) {
      out.push(rest.slice(0, w).join(''));
      rest = rest.slice(w);
    }
    line = rest.join('');
  }
  out.push(line.trimEnd());
  return out;
}

export interface HangOptions {
  /** Cut a word longer than the room, for text from a session, where one run of characters can be any length. */
  cut?: boolean;
  /** The fewest columns the text may have after the prefix; with less, the prefix goes on a line of its own. */
  minRoom?: number;
  /** The prefix of the text's lines when the prefix goes on a line of its own: two columns in by default. */
  narrow?: string;
}

/**
 * A text after a prefix: `first` starts the first line and `next` the others, so the continuation lines sit
 * under the text when both are as wide, or hang further in when `next` is wider. When the prefix leaves the text
 * less than `minRoom` columns, the prefix is a line of its own and the text goes under it, `narrow` in, so a wide
 * label never squeezes the text into a strip. No line passes `width`, but for a word longer than a line when
 * `cut` is off.
 */
export function hang(first: string, next: string, text: string, width: number, opts: HangOptions = {}): string[] {
  const room = width - Math.max(cols(stripAnsi(first)), cols(stripAnsi(next)));
  if (room >= (opts.minRoom ?? MIN_TEXT)) return wrap(text, room, opts.cut).map((line, i) => `${i === 0 ? first : next}${line}`);
  const narrow = opts.narrow ?? '  ';
  const body = wrap(text, width - cols(stripAnsi(narrow)), opts.cut).map((line) => `${narrow}${line}`);
  const label = first.replace(/ +$/, '');
  return stripAnsi(label).replace(BAR, '').trim() === '' ? body : [label, ...body];
}

// An escape sequence: a CSI (ESC [ ... final byte), an OSC (ESC ] ... BEL or ESC \), or a lone ESC with one character.
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?|\u001b[@-_]?|\u009b[0-?]*[ -/]*[@-~]/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI, '');
}

/** A line of a checklist: its number, if any, its state, its text, and the lines under it. */
export interface CheckRow {
  mark: string;
  state: string;
  tone: Style | null;
  text: string;
  /** Lines under the text, such as what fixes it, each wrapped under the text. */
  more: string[];
  /** Waits on the person: the bar marks it. */
  bar: boolean;
}

/**
 * A checklist: numbers and states in columns as wide as the widest, each text wrapped under its own first
 * character, so a long line keeps every word and the states stay readable down the left.
 */
export function renderChecklist(rows: readonly CheckRow[], look: Look): string[] {
  const { paint, width } = look;
  const wMark = Math.max(0, ...rows.map((r) => cols(r.mark)));
  const wState = Math.max(0, ...rows.map((r) => cols(r.state)));
  const lines: string[] = [];
  for (const r of rows) {
    const gutter = r.bar ? `${paint('accent', BAR)} ` : GUTTER;
    const mark = wMark ? `${padEnd(r.mark, wMark)} ` : '';
    const lead = `${gutter}${mark}${paint(r.tone, padEnd(r.state, wState))}  `;
    const under = `${gutter}${' '.repeat(cols(mark) + wState + 2)}`;
    const narrow = `${gutter}    `;
    lines.push(...hang(lead, under, r.text, width, { narrow }));
    for (const m of r.more) {
      const pad = /^ */.exec(m)![0];
      const marker = /^\d+\. /.exec(m.slice(pad.length))?.[0] ?? '';
      lines.push(...hang(under + pad, under + pad + ' '.repeat(marker.length), m.slice(pad.length), width, { narrow: narrow + pad }));
    }
  }
  return lines;
}
