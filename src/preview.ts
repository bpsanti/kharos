// The previews of AskUserQuestion options: the room kharos counts on in one, the pages that long text is spread
// over, and the questions that carry those pages, for the drafted files. And the question drawn as a list, with no
// preview, which the permission question of setup and /kharos:permissions is.

/**
 * The room kharos counts on in an AskUserQuestion question. Claude Code draws the question in the terminal's rows,
 * with no scroll: its frame (the headers, the borders of the preview, the notes line, the footer) takes DIALOG_ROWS
 * rows, its own text wraps over rows of its own, and the preview of the option in focus gets the rest, beside the
 * labels of the options; a longer preview is cut, with "N lines hidden", and a much longer one is not drawn at all
 * ("can't show the full preview"). The budget is for a terminal of 100 columns by 30 rows, a size many terminals
 * open at, so a larger one shows the same with room to spare: in it a question's own text and the preview of each of
 * its options take at most QUESTION_ROOM rows together, the text wrapped at QUESTION_COLUMNS and the preview at
 * PREVIEW_COLUMNS (a little under the width each gets, so a word that moves to the next row is counted too).
 * Long text is paged over the options of several questions, each page at most PREVIEW_ROWS rows, every row counted,
 * under a question whose own text takes at most PAGE_QUESTION_ROWS rows. A smaller terminal cuts a page, which says
 * so, and the question's own text says what to do then.
 */
export const TERMINAL_ROWS = 30;
export const DIALOG_ROWS = 16;
export const QUESTION_ROOM = TERMINAL_ROWS - DIALOG_ROWS;
export const QUESTION_COLUMNS = 96;
export const PREVIEW_COLUMNS = 60;
export const PAGE_QUESTION_ROWS = 2;
export const PREVIEW_ROWS = QUESTION_ROOM - PAGE_QUESTION_ROWS;
/** Three questions of four options hold the pages; the fourth question of the call is the one that is answered. */
export const PREVIEW_PAGES = 12;
/**
 * The longest preview kharos prints for an option that is not a page: one of this length is drawn whole, while a
 * much longer one is replaced, with all of it, by "can't show the full preview". kharos aims well under it.
 */
export const PREVIEW_MAX_CHARS = 1969;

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

/** The rows one line takes in a preview, wrapped at PREVIEW_COLUMNS. */
export function previewRows(line: string): number {
  return wrappedRows(line, PREVIEW_COLUMNS);
}

/** The rows a question's own text takes, wrapped at QUESTION_COLUMNS. */
export function questionRows(text: string): number {
  return text.split('\n').reduce((n, l) => n + wrappedRows(l, QUESTION_COLUMNS), 0);
}

/** The rows of a whole preview, every line wrapped. */
export function previewHeight(lines: readonly string[]): number {
  return lines.reduce((n, l) => n + l.split('\n').reduce((m, x) => m + previewRows(x), 0), 0);
}

/** Pages filled in order, every row counted; a page never holds more than PREVIEW_ROWS rows. */
export class Pager {
  private pages: string[][] = [[]];
  used = 0;

  page(): string[] {
    return this.pages[this.pages.length - 1] as string[];
  }

  turn(): void {
    this.pages.push([]);
    this.used = 0;
  }

  /** Lines under a title, the title repeated on each page they run over; false when one line alone does not fit a page. */
  text(title: string, lines: readonly string[]): boolean {
    const titleRows = previewRows(title);
    if (lines.some((l) => titleRows + previewRows(l) > PREVIEW_ROWS)) return false;
    if (this.used > 0 && this.used + titleRows + previewRows(lines[0] ?? '') > PREVIEW_ROWS) this.turn();
    this.page().push(title);
    this.used += titleRows;
    for (const line of lines) {
      if (this.used + previewRows(line) > PREVIEW_ROWS) {
        this.turn();
        this.page().push(title);
        this.used = titleRows;
      }
      this.page().push(line);
      this.used += previewRows(line);
    }
    return true;
  }

  /** The pages, or null when they are more than PREVIEW_PAGES. */
  result(): string[] | null {
    const out = this.pages.filter((p) => p.length).map((p) => p.join('\n'));
    return out.length > PREVIEW_PAGES ? null : out;
  }
}

/** What a preview cut short, or not drawn at all, looks like, said in the question's own text, which always shows. */
export const CUT_NOTICE = 'A preview that says "N lines hidden" or "can\'t show the full preview" is cut: pick "Read all of it first".';

/** The same for a page, in the own text of a question of pages: where to read the text whole. */
export function pageCutNotice(whole: string): string {
  return `A page that says "N lines hidden" is cut: pick "${whole}" in the last question.`;
}

/** The own text of a question of pages, at most PAGE_QUESTION_ROWS rows: which pages it holds, that picking one answers nothing, and the notice of a cut page. */
export function pageQuestion(what: string, first: number, last: number, n: number, whole: string): string {
  return `Read ${what}, pages ${first} to ${last} of ${n}; picking a page answers nothing. ${pageCutNotice(whole)}`;
}

/** A fence longer than any run of backticks in the text, so the text cannot close it. */
export function fenceFor(text: string): string {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  return '`'.repeat(Math.max(3, longest + 1));
}

/**
 * A question drawn as a list, with no preview: Claude Code then shows every option's label with its description under
 * it, all at once, and a single-select question that is the only one of its call is answered by the pick itself, with
 * no tabs and no Submit step. Its frame (the rules, the header, the blank rows, "Type something.", "Chat about this"
 * and the footer) takes LIST_FRAME_ROWS rows; the question's own text wraps at QUESTION_COLUMNS, and each label and
 * description under its indent at LIST_COLUMNS (a little under the width it gets, as for previews). The whole list
 * fits TERMINAL_ROWS when every row is counted, and the question with the descriptions takes at most LIST_TEXT_ROWS.
 */
export const LIST_FRAME_ROWS = 9;
export const LIST_COLUMNS = 93;
export const LIST_TEXT_ROWS = 20;
/** AskUserQuestion takes at most this many options in a question. */
export const LIST_OPTIONS = 4;

export interface ListOption {
  label: string;
  recommended?: boolean;
  /** What step 3 (or the command) runs when it is picked, or what the skill does. */
  runs: string;
  /** One paragraph: the consequence of picking it, in plain words. */
  description: string;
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
 * description between markers, and, after them, the details that "See the details first" shows, which are written
 * only when the person picks it.
 */
export function listCall(question: string, options: readonly ListOption[], details: string | null, header: string): string[] {
  const out = [
    `Ask one AskUserQuestion call with this one question alone, single-select, header "${header}", and no preview on any option (with previews no description is drawn, and a second question brings tabs and a Submit step): its own text, then its options in this order, each with its label and its description exactly as printed between its markers.`,
    `The question, its own text: "${question}"`,
  ];
  options.forEach((o, i) => out.push(`--- option ${i + 1}: "${o.label}"${o.recommended ? ' (recommended)' : ''}; it runs ${o.runs} ---`, o.description, `--- end of option ${i + 1} ---`));
  if (details !== null) out.push('The details, which "See the details first" shows: write them, as printed, only when it is picked.', '--- details ---', details, '--- end of details ---');
  return out;
}
