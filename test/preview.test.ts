import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIST_COLUMNS, LIST_FRAME_ROWS, listRows, listTextRows, wrappedRows } from '../src/preview.ts';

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

test('preview: a list question counts every row of its frame, each label and each description, wrapped at their widths, hand-counted', () => {
  const desc = (cols: number) => 'x'.repeat(cols);
  const options = [
    { label: 'Unblock all', runs: '', description: `${desc(LIST_COLUMNS)} ${desc(10)}` },
    { label: 'Keep prompts', runs: '', description: desc(LIST_COLUMNS) },
    { label: 'See the details first', runs: '', description: 'short' },
  ];
  // The question takes 1 row; the descriptions 2, 1 and 1; the labels 1 each; the frame LIST_FRAME_ROWS.
  assert.equal(listTextRows('Question?', options), 1 + 2 + 1 + 1);
  assert.equal(listRows('Question?', options), LIST_FRAME_ROWS + 1 + 3 + 2 + 1 + 1);
  assert.equal(wrappedRows(desc(LIST_COLUMNS + 1), LIST_COLUMNS), 2, 'one column more takes a row more');
});
