// The previews of AskUserQuestion options: the room kharos counts on in one, the pages that long text is spread
// over, and the questions that carry those pages. One budget and one pager, for the drafted files and for the
// text a person confirms.

/**
 * The room kharos counts on in the preview of one AskUserQuestion option. The preview shows the terminal's rows
 * less the question drawn around it, and about the terminal's columns less the labels beside it, with no scroll: a
 * longer preview is cut, with "N lines hidden", and a much longer one is not drawn at all ("can't show the full
 * preview"). So long text is paged over the options of several questions, each page at most PREVIEW_ROWS rows of
 * PREVIEW_COLUMNS characters (a longer line wraps and takes more rows), every row counted. The budget is for an
 * ordinary terminal, 100 columns by 36 rows or larger; a smaller one cuts a page, which says so, and the question
 * says what to do then.
 */
export const PREVIEW_ROWS = 16;
export const PREVIEW_COLUMNS = 60;
/** Three questions of four options hold the pages; the fourth question of the call is the one that is answered. */
export const PREVIEW_PAGES = 12;
/**
 * The longest preview kharos prints for an option that is not a page: one of this length is drawn whole, while a
 * much longer one is replaced, with all of it, by "can't show the full preview". kharos aims well under it.
 */
export const PREVIEW_MAX_CHARS = 1969;

/** The rows one line takes in a preview, wrapped at PREVIEW_COLUMNS. */
export function previewRows(line: string): number {
  return Math.max(1, Math.ceil([...line].length / PREVIEW_COLUMNS));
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
   * Lines inside a fence, under a title outside it, both repeated on each page they run over, every fence counted:
   * a preview is drawn as Markdown, and a line such as `+  "defaultMode": "auto"` must keep its sign. False when one
   * line alone does not fit a page.
   */
  fenced(title: string, lines: readonly string[]): boolean {
    const fence = fenceFor(lines.join('\n'));
    const head = previewRows(title) + 2;
    if (lines.some((l) => head + previewRows(l) > PREVIEW_ROWS)) return false;
    let i = 0;
    while (i < lines.length) {
      if (this.used > 0 && this.used + head + previewRows(lines[i] as string) > PREVIEW_ROWS) this.turn();
      let rows = this.used + head;
      const piece: string[] = [];
      while (i < lines.length && rows + previewRows(lines[i] as string) <= PREVIEW_ROWS) {
        rows += previewRows(lines[i] as string);
        piece.push(lines[i] as string);
        i++;
      }
      this.page().push(title, fence, ...piece, fence);
      this.used = rows;
      if (i < lines.length) this.turn();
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
export const CUT_NOTICE = 'A preview that shows "N lines hidden", or "can\'t show the full preview" in place of its text, did not show all of it: pick "Read all of it first", which answers nothing.';

/** The title on each page of a text to confirm; a page holds it, then the text's own lines. */
export const CONFIRM_PAGE_TITLE = 'What it frees, as it will be confirmed:';

/** A fence longer than any run of backticks in the text, so the text cannot close it. */
export function fenceFor(text: string): string {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  return '`'.repeat(Math.max(3, longest + 1));
}

/** A text to confirm, over pages, each page's part in a fence, every line kept; null when a line is longer than a page, or the pages are too many. */
export function confirmPages(text: string): string[] | null {
  const pager = new Pager();
  return pager.fenced(CONFIRM_PAGE_TITLE, text.split('\n')) ? pager.result() : null;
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
      `The text to confirm does not fit the previews (a line longer than a page of ${PREVIEW_ROWS} rows of ${PREVIEW_COLUMNS} columns, or more than ${PREVIEW_PAGES} pages): end this turn first with it whole as the last message, and no tool call after it; once the person answers (they type something then), ask only the last question below.`,
    );
  } else if (n) {
    out.push(
      `Ask one AskUserQuestion call with ${groups.length + 1} question(s), each single-select, in this order: ${groups.length} of pages of ${what}, then the question that is answered. A call holds at most 4 questions: ask any other question of this step (the environment, its setup script, open sessions) in a call of its own, before this one, when it does not fit.`,
    );
    let k = 0;
    groups.forEach((g, q) => {
      out.push(`Question ${q + 1} (header "Frees ${q + 1}"), its own text: "Read ${what}, pages ${k + 1} to ${k + g.length} of ${n}: each option shows one page, and picking one answers nothing. ${CUT_NOTICE}" Options:`);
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
