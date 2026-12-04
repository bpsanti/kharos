// The questions kharos asks through AskUserQuestion, in one form: one single-select question alone in its call,
// drawn as a list with no preview, each option with what picking it does in plain words, and the whole text behind
// a "See ... first" option that answers nothing and asks again. And the room kharos counts on in a terminal.

/**
 * The room kharos counts on in an AskUserQuestion question. Claude Code draws the question in the terminal's rows,
 * with no scroll. The budget is for a terminal of 100 columns by 30 rows, a size many terminals open at, so a larger
 * one shows the same with room to spare; the question's own text wraps at QUESTION_COLUMNS, a little under the width
 * it gets, so a word that moves to the next row is counted too.
 */
export const TERMINAL_ROWS = 30;
export const QUESTION_COLUMNS = 96;

/**
 * The rows one line takes wrapped at a width, as a terminal wraps it: at the spaces between words, a word longer
 * than a row broken where the row ends. An empty line takes a row.
 */
export function wrappedRows(line: string, width: number): number {
  let rows = 1;
  let col = 0;
  let first = true;
  for (const word of line.split(' ')) {
    const n = [...word].length;
    if (first) col = n;
    else if (col + 1 + n <= width) col += 1 + n;
    else {
      rows++;
      col = n;
    }
    first = false;
    for (; col > width; col -= width) rows++;
  }
  return rows;
}

/** The rows a question's own text takes, wrapped at QUESTION_COLUMNS. */
export function questionRows(text: string): number {
  return text.split('\n').reduce((n, l) => n + wrappedRows(l, QUESTION_COLUMNS), 0);
}

/** A fence longer than any run of backticks in the text, so the text cannot close it. */
export function fenceFor(text: string): string {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  return '`'.repeat(Math.max(3, longest + 1));
}

/** A file whole, under its name, in a code block its own text cannot close: how the details hold a file. */
export function fencedFile(name: string, text: string): string[] {
  const body = text.replace(/\n$/, '');
  const fence = fenceFor(body);
  return [`${name}:`, fence, body, fence];
}

/**
 * Items in one line of at most `columns` columns: as many as fit, then how many it leaves out ("and 3 more");
 * the details hold them all.
 */
export function cappedList(items: readonly string[], columns: number): string {
  if (items.length === 0) return 'none';
  for (let n = items.length; n > 0; n--) {
    const rest = items.length - n;
    const line = `${items.slice(0, n).join(', ')}${rest ? `, and ${rest} more` : ''}`;
    if ([...line].length <= columns) return line;
  }
  return `${items.length}`;
}

/**
 * A question drawn as a list, with no preview: Claude Code then shows every option's label with its description under
 * it, all at once, and a single-select question that is the only one of its call is answered by the pick itself, with
 * no tabs and no Submit step. Its frame (the rules, the header, the blank rows, "Type something.", "Chat about this"
 * and the footer) takes LIST_FRAME_ROWS rows; the question's own text wraps at QUESTION_COLUMNS, and each label and
 * description under its indent at LIST_COLUMNS (a little under the width it gets). The whole list fits TERMINAL_ROWS
 * when every row is counted, and the question with the descriptions takes at most LIST_TEXT_ROWS.
 */
export const LIST_FRAME_ROWS = 9;
export const LIST_COLUMNS = 93;
export const LIST_TEXT_ROWS = 20;
/** AskUserQuestion takes at most this many options in a question. */
export const LIST_OPTIONS = 4;

export interface ListOption {
  label: string;
  recommended?: boolean;
  /** What the skill runs when it is picked, or what it does. */
  runs: string;
  /** One paragraph: the consequence of picking it, in plain words. */
  description: string;
}

/** What the "See ... first" option runs: it answers nothing, and the question comes again. */
export const DETAILS_RUNS = 'nothing: write the details below as the last message of this turn, with no tool call after it, and ask this question again once the person answers';

/** The whole text behind a question, and the option that shows it. */
export interface ListDetails {
  /** The label of the option that shows them, which answers nothing and asks again. */
  option: string;
  text: string;
  /**
   * Why they are written before the question as well, when they must be: a setup script kharos drafted is new code
   * that runs in every session, so it is shown whole before the yes that saves or shares it.
   */
  before?: string;
}

/** The rows a list question takes on screen, its frame included: at most TERMINAL_ROWS. */
export function listRows(question: string, options: readonly ListOption[]): number {
  return LIST_FRAME_ROWS + questionRows(question) + options.reduce((n, o) => n + wrappedRows(o.label, LIST_COLUMNS) + wrappedRows(o.description, LIST_COLUMNS), 0);
}

/** The rows of the question's own text and of the descriptions alone: at most LIST_TEXT_ROWS. */
export function listTextRows(question: string, options: readonly ListOption[]): number {
  return questionRows(question) + options.reduce((n, o) => n + wrappedRows(o.description, LIST_COLUMNS), 0);
}

/**
 * One AskUserQuestion call of one single-select question drawn as a list: each option with its label and its
 * description between markers, and, after them, the details its "See ... first" option shows, which are written
 * only when the person picks it (and before the question too, when `before` says why).
 */
export function listCall(question: string, options: readonly ListOption[], details: ListDetails | null, header: string): string[] {
  const out = [
    `Ask one AskUserQuestion call with this one question alone, single-select, header "${header}", and no preview on any option (with previews no description is drawn, and a second question brings tabs and a Submit step): its own text, then its options in this order, each with its label and its description exactly as printed between its markers.`,
    `The question, its own text: "${question}"`,
  ];
  options.forEach((o, i) => out.push(`--- option ${i + 1}: "${o.label}"${o.recommended ? ' (recommended)' : ''}; it runs ${o.runs} ---`, o.description, `--- end of option ${i + 1} ---`));
  if (details !== null) {
    out.push(
      details.before
        ? `The details, which "${details.option}" shows: write them, as printed, in the message before the AskUserQuestion call too, since ${details.before}; and again as the last message of the turn when "${details.option}" is picked.`
        : `The details, which "${details.option}" shows: write them, as printed, only when it is picked.`,
      '--- details ---',
      details.text,
      '--- end of details ---',
    );
  }
  return out;
}

/** The option that asks about each item in turn, in a question about several. */
export const ONE_BY_ONE = 'Choose one by one';

/**
 * The questions ONE_BY_ONE asks: one call per item, in turn, each a list question of its own, and what to run once
 * every one is answered.
 */
export function oneByOneCalls(calls: readonly string[][], then: string): string[] {
  return [
    `Only on "${ONE_BY_ONE}": ask the ${calls.length} questions below in turn, one call each and never two in one call; ${then}`,
    ...calls.flatMap((c, i) => [`--- one by one, ${i + 1} of ${calls.length} ---`, ...c]),
  ];
}
