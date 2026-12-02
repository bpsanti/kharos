// The previews of AskUserQuestion options: the room kharos counts on in one, the pages that long text is spread
// over, and the questions that carry those pages. One budget and one pager, for the drafted files and for the
// text a person confirms.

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

/** Said after the fence of a page whose last line goes on in the next page: the two parts are one line, split at a space. */
export const CONTINUED = '(its last line goes on in the next page)';

/** The longest start of a line, ended before a space, that takes at most `rows` rows, and the rest after that space; null when none does. */
function splitLine(line: string, rows: number): [string, string] | null {
  let at = -1;
  // Past the line's indent, so the start keeps it whole.
  for (let i = line.indexOf(' ', Math.max(0, line.search(/\S/))); i > 0; i = line.indexOf(' ', i + 1)) {
    if (previewRows(line.slice(0, i)) > rows) break;
    at = i;
  }
  return at > 0 ? [line.slice(0, at), line.slice(at + 1)] : null;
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

  /**
   * Lines inside a fence, the fences repeated on each page they run over and counted: a preview is drawn as
   * Markdown, and a line such as `+  "defaultMode": "auto"` must keep its sign. A line longer than what is left of a
   * page goes on in the next one, split at a space, with CONTINUED after the fence, when at least two of its rows fit
   * here or when it is longer than a page. False when a line cannot be split so (a word longer than a page).
   */
  fenced(lines: readonly string[]): boolean {
    const fence = fenceFor(lines.join('\n'));
    const queue = [...lines];
    while (queue.length) {
      if (this.used > 0 && this.used + 2 + previewRows(queue[0] as string) > PREVIEW_ROWS) this.turn();
      let rows = this.used + 2;
      const piece: string[] = [];
      while (queue.length && rows + previewRows(queue[0] as string) <= PREVIEW_ROWS) {
        rows += previewRows(queue[0] as string);
        piece.push(queue.shift() as string);
      }
      let continued = false;
      const left = PREVIEW_ROWS - rows - 1;
      if (queue.length && (left >= 2 || 2 + previewRows(queue[0] as string) > PREVIEW_ROWS)) {
        // As much of the line as fits here, CONTINUED's row kept free, and the rest on the next page.
        const split = splitLine(queue[0] as string, left);
        if (split) {
          piece.push(split[0]);
          queue[0] = split[1];
          rows += previewRows(split[0]) + 1;
          continued = true;
        } else if (!piece.length && this.used === 0) return false;
      }
      this.page().push(fence, ...piece, fence, ...(continued ? [CONTINUED] : []));
      this.used = rows;
      if (queue.length) this.turn();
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

/** A text to confirm, over pages, each page's part in a fence, every line kept; null when a word is longer than a page, or the pages are too many. */
export function confirmPages(text: string): string[] | null {
  const pager = new Pager();
  return pager.fenced(text.split('\n')) ? pager.result() : null;
}

export interface QuestionOption {
  label: string;
  recommended?: boolean;
  /** What step 3 (or the command) runs when it is picked, or what the skill does. */
  runs: string;
  /** Short: what it does, costs, leaves out and confirms; never longer than PREVIEW_MAX_CHARS. */
  preview: string[];
}

/**
 * One AskUserQuestion call: the pages of the text to confirm, in questions before it, then the question that is
 * answered, each option with its preview between markers. A terminal that draws previews shows no description, so
 * everything an option says is in its preview, and the notice of a cut preview is in each question's own text.
 */
export function confirmCall(question: string, options: readonly QuestionOption[], text: string | null, what: string): string[] {
  const out: string[] = [];
  const pages = text === null ? [] : confirmPages(text);
  const n = pages?.length ?? 0;
  const groups: string[][] = [];
  for (let i = 0; i < n; i += 4) groups.push((pages as string[]).slice(i, i + 4));
  if (text !== null && pages === null) {
    out.push(
      `The text to confirm does not fit the previews (more than ${PREVIEW_PAGES} pages of ${PREVIEW_ROWS} rows of ${PREVIEW_COLUMNS} columns, or a word longer than a page): end this turn first with it whole as the last message, and no tool call after it; once the person answers (they type something then), ask only the last question below.`,
    );
  } else if (n) {
    out.push(
      `Ask one AskUserQuestion call with ${groups.length + 1} question(s), each single-select, in this order: ${groups.length} of pages of ${what}, then the question that is answered. A call holds at most 4 questions: ask any other question of this step (the environment, its setup script, open sessions) in a call of its own, before this one, when it does not fit.`,
    );
    let k = 0;
    groups.forEach((g, q) => {
      out.push(`Question ${q + 1} (header "Frees ${q + 1}"), its own text: "${pageQuestion(what, k + 1, k + g.length, n, 'Read all of it first')}" Options:`);
      for (const _ of g) {
        k++;
        out.push(`  "Page ${k} of ${n}"; preview: page ${k}`);
      }
      if (g.length === 1) out.push('  "Read all of it first"; preview: Not an answer: the whole text comes as the last message of this turn, and the questions are asked again once you answer.');
    });
  }
  out.push(
    `The question, its own text: "${question}${text !== null ? ` ${CUT_NOTICE}` : ''}"`,
    'Its options, in this order, each with its preview between its markers, exactly as printed (a terminal that draws previews shows no description, so a description may repeat its preview, never hold anything alone):',
  );
  options.forEach((o, i) => out.push(`--- option ${i + 1}: "${o.label}"${o.recommended ? ' (recommended)' : ''}; it runs ${o.runs} ---`, ...o.preview, `--- end of option ${i + 1} ---`));
  (pages ?? []).forEach((page, i) => out.push(`--- page ${i + 1} of ${n} ---`, page, `--- end of page ${i + 1} ---`));
  return out;
}
