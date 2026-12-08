// The session list as data (what `kharos list --json` prints) and as the text a person reads.

import { BAR, clip, cols, GUTTER, hang, padEnd, padStart, PLAIN, type Look, type Style } from './render.ts';

/** The groups of the list, in the order they are shown: what waits on the person first. */
export type Group = 'waiting' | 'working' | 'ended';

/** How a row's state is drawn: as waiting on the person, as an end that went well or not, or plainly. */
export type Tone = 'waiting' | 'plain' | 'ok' | 'bad' | 'dim';

export interface ListRow {
  id: string;
  group: Group;
  /** The state as words, as the person reads it. */
  state: string;
  tone: Tone;
  age: string;
  turn: number;
  /** How long ago the last event came, or `no event`. */
  last: string;
  title: string;
  /** The launch carried the environment saved on this machine. */
  local: boolean;
  /** The session page, shown under the row while the session needs a look; null otherwise. */
  url: string | null;
  /** The question of a session that waits on an answer: text from the session, data only, already made one safe line. */
  question: string | null;
}

export interface ListModel {
  rows: ListRow[];
  /** What the list says when it has no row. */
  empty: string | null;
  slots: { used: number; max: number };
  /** The open sessions' followers: those that read now, those starting, and how many sessions should have one. */
  followers: { live: number; starting: number; total: number };
  /** What is wrong or waiting, one sentence each: shown under the footer, and only when there is something. */
  details: string[];
}

/** One account's part of the list; `list` is null when its sessions were shown under an account before it. */
export interface ListSection {
  account: string | null;
  inUse: boolean;
  usage: string | null;
  warning: string | null;
  list: ListModel | null;
}

export interface ListView {
  sections: ListSection[];
  /** The notice of a newer kharos that `kharos list` prints under the list; `--json` carries it here, once a day like the text. */
  notice?: string | null;
  /** The plain text `kharos list` prints, the notice included; `--json` carries it for where the list is not drawn. */
  text?: string;
}

const HEADS: Record<Group, (n: number) => string> = {
  waiting: (n) => `waiting on you (${n})`,
  working: (n) => `working (${n})`,
  ended: (n) => `ended (${n})`,
};

const WAITING_NOTE = ': stopped until you answer, send a message, or close them';

/** The style of each tone of a state. */
export const TONES: Record<Tone, Style | null> = { waiting: 'accent', plain: null, ok: 'ok', bad: 'bad', dim: 'dim' };

/** The label that says the question is the session's text, not kharos's. */
export const QUESTION_LABEL = 'asks (from the session, data only): ';

/** The one footer line: the slots in use and, while sessions are open, how many of their followers read them. */
export function footerLine(m: ListModel): string {
  const f = m.followers;
  const followers = f.total ? ` · followers ${f.live} of ${f.total} live${f.starting ? `, ${f.starting} starting` : ''}` : '';
  return `slots ${m.slots.used} of ${m.slots.max} in use${followers}`;
}

/**
 * The fewest columns a title keeps beside its row. With less (long ids, long states), every title goes on the
 * line under its row, where the question and the link go, so no title is squeezed into a narrow strip.
 */
const TITLE_ROOM = 40;

/** What the last-event column shows: nothing on an ended session where it only says its age again. */
function lastShown(r: ListRow): string {
  return r.group === 'ended' && r.last === `${r.age} ago` ? '' : r.last;
}

export function renderList(m: ListModel, look: Look = PLAIN): string {
  const { paint, width } = look;
  const groups = (['waiting', 'working', 'ended'] as const).map((g) => ({ g, rows: m.rows.filter((r) => r.group === g) })).filter((x) => x.rows.length);
  const w = {
    id: Math.max(0, ...m.rows.map((r) => cols(r.id))),
    state: Math.max(0, ...m.rows.map((r) => cols(r.state))),
    age: Math.max(0, ...m.rows.map((r) => cols(r.age))),
    turn: Math.max(0, ...m.rows.map((r) => cols(`turn ${r.turn}`))),
    last: Math.max(0, ...m.rows.map((r) => cols(lastShown(r)))),
  };
  const prefix = cols(GUTTER) + w.id + 2 + w.state + 2 + w.age + 2 + w.turn + 2 + w.last + 2;
  const stacked = width - prefix < TITLE_ROOM;
  const lines: string[] = [];
  for (const { g, rows } of groups) {
    if (lines.length) lines.push('');
    const gutter = g === 'waiting' ? `${paint('accent', BAR)} ` : GUTTER;
    lines.push(
      g === 'waiting'
        ? `${gutter}${paint(['accent', 'bold'], HEADS[g](rows.length))}${paint('accent', WAITING_NOTE)}`
        : `${gutter}${paint('dim', HEADS[g](rows.length))}`,
    );
    const sub = `${gutter}${' '.repeat(w.id + 2)}`;
    const narrow = `${gutter}  `;
    for (const r of rows) {
      const cells = [
        paint('bold', padEnd(r.id, w.id)),
        paint(TONES[r.tone], padEnd(r.state, w.state)),
        paint('dim', padStart(r.age, w.age)),
        paint('dim', padEnd(`turn ${r.turn}`, w.turn)),
        paint('dim', stacked ? lastShown(r) : padEnd(lastShown(r), w.last)),
      ];
      const title = `${r.title}${r.local ? '  (local environment)' : ''}`;
      if (stacked) {
        lines.push(`${gutter}${cells.join('  ')}`.replace(/ +$/, ''));
        lines.push(...hang(sub, sub, title, width, { narrow }));
      } else {
        const under = `${gutter}${' '.repeat(prefix - cols(GUTTER))}`;
        lines.push(...hang(`${gutter}${cells.join('  ')}  `, under, title, width));
      }
      if (r.question !== null) {
        const room = width - cols(GUTTER) - w.id - 2 - cols(QUESTION_LABEL);
        if (room >= 20) lines.push(`${sub}${paint('dim', QUESTION_LABEL)}${clip(r.question, room)}`);
        else lines.push(`${sub}${paint('dim', QUESTION_LABEL.trimEnd())}`, `${sub}${clip(r.question, width - cols(GUTTER) - w.id - 2)}`);
      }
      if (r.url !== null) lines.push(`${cols(GUTTER) + w.id + 2 + cols(r.url) <= width ? sub : narrow}${paint('dim', r.url)}`);
    }
  }
  if (m.empty !== null) lines.push(`${GUTTER}${m.empty}`);
  lines.push('', `${GUTTER}${paint('dim', footerLine(m))}`);
  for (const d of m.details) lines.push(...hang(GUTTER, `${GUTTER}  `, d, width));
  return lines.join('\n');
}

/** Every account's part, each under its name and usage; one account with no name is its list alone. */
export function renderListView(v: ListView, look: Look = PLAIN): string {
  const { paint } = look;
  const only = v.sections.length === 1 ? v.sections[0] : undefined;
  if (only && only.account === null && only.list) return renderList(only.list, look);
  return v.sections
    .map((s) => {
      const name = `account ${s.account ?? '(in use, not declared)'}${s.inUse ? ' (in use)' : ''}`;
      // The name and the usage wrap like any sentence, the name in bold; a blank line parts them from the list.
      const head = hang('', '  ', `${name}${s.usage ? `: ${s.usage}` : ''}`, look.width);
      const lines = [paint('bold', name) + (head[0] ?? '').slice(name.length), ...head.slice(1)];
      if (s.warning) lines.push(...hang('', '  ', s.warning, look.width).map((l) => paint('accent', l)));
      if (s.list) lines.push('', renderList(s.list, look));
      return lines.join('\n');
    })
    .join('\n\n');
}
