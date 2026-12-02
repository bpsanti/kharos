import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmPages, CONTINUED, PREVIEW_ROWS, wrappedRows } from '../src/preview.ts';
import { confirmTextOf } from './helpers.ts';

test('preview: wrappedRows counts the rows a terminal wraps a line over, hand-counted', () => {
  assert.equal(wrappedRows('', 60), 1, 'an empty line takes a row');
  assert.equal(wrappedRows('aaa bbb', 7), 1, 'exactly the width');
  assert.equal(wrappedRows('aaa bbb', 5), 2, 'the second word moves to the next row');
  assert.equal(wrappedRows('aa bb cc', 5), 2, '"aa bb" fills a row, "cc" takes the next');
  assert.equal(wrappedRows('x'.repeat(60), 60), 1, 'a word as long as a row');
  assert.equal(wrappedRows('x'.repeat(61), 60), 2);
  assert.equal(wrappedRows('x'.repeat(120), 60), 2);
  assert.equal(wrappedRows('x'.repeat(121), 60), 3, 'a word longer than a row is broken where the row ends');
  assert.equal(wrappedRows(`a ${'x'.repeat(60)}`, 60), 2, 'a long word after a short one starts a row of its own');
});

/** n words of four characters each: 12 of them, with their spaces, take 59 columns, so a 13th starts a new row of 60. */
function words(n: number, from = 0): string {
  return Array.from({ length: n }, (_, i) => `w${String(from + i).padStart(3, '0')}`).join(' ');
}

/** The rows of a page, counted by hand from the shape of words(): a fence or CONTINUED takes 1, a line of k words ceil(k / 12). */
function handRows(page: string): number {
  return page.split('\n').reduce((n, l) => n + (/^w\d{3}( w\d{3})*$/.test(l) ? Math.ceil(l.split(' ').length / 12) : 1), 0);
}

test('preview: confirmPages splits only a line longer than a page, at a space, and says so after the fence', () => {
  // 300 words take 25 rows, more than a page of PREVIEW_ROWS (two fences around at most PREVIEW_ROWS - 2 rows).
  const text = ['first', words(300), 'last'].join('\n');
  const pages = confirmPages(text);
  assert.ok(pages && pages.length > 1, 'over several pages');
  for (const p of pages) assert.ok(handRows(p) <= PREVIEW_ROWS, `a page of ${handRows(p)} rows:\n${p}`);
  const continued = pages.filter((p) => p.endsWith(`\n${CONTINUED}`));
  assert.ok(continued.length >= 2, 'each page whose last line goes on says so');
  for (const p of continued) {
    const lines = p.split('\n');
    assert.equal(lines.at(-2), lines[0], 'CONTINUED comes after the closing fence');
  }
  assert.ok(!(pages.at(-1) as string).endsWith(CONTINUED), 'the last page goes on nowhere');
  assert.equal(confirmTextOf(pages), text, 'the pages put back the exact text, the space at each split included');
});

test('preview: confirmPages moves a line that fits a page whole to the next one, its sign kept', () => {
  // A page holds PREVIEW_ROWS - 2 rows inside its fences: 6 short lines, then a 5-row line that does not fit the rest.
  const diff = `+ ${words(59)}`;
  const text = ['a', 'b', 'c', 'd', 'e', 'f', diff].join('\n');
  const pages = confirmPages(text);
  assert.ok(pages && pages.length === 2, `two pages:\n${pages?.join('\n=====\n')}`);
  assert.ok(pages.every((p) => !p.includes(CONTINUED)), 'nothing is split');
  assert.equal(pages[1]?.split('\n')[1], diff, 'the line starts the next page whole, with its +');
  assert.equal(confirmTextOf(pages), text);
});

test('preview: confirmPages is null for a word longer than a page', () => {
  assert.equal(confirmPages('x'.repeat(60 * PREVIEW_ROWS)), null);
  assert.equal(confirmPages(`short\n${'x'.repeat(60 * PREVIEW_ROWS)}`), null);
});
