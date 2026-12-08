import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUESTIONS_END, QUESTIONS_START, wideRuleQuestions, type Suggestion } from '../src/preflight.ts';
import { cappedList, DETAILS_RUNS, fencedFile, LIST_COLUMNS, LIST_FRAME_ROWS, listCall, listRows, listTextRows, oneByOneCalls, wrappedRows } from '../src/question.ts';
import { assertQuestionFits, listOf, listsOf, type ListQuestion } from './helpers.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('question: wrappedRows counts the rows a terminal wraps a line over, hand-counted', () => {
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

test('question: a list question counts every row of its frame, each label and each description, wrapped at their widths, hand-counted', () => {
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

test('question: a list call prints its question, its options with what each runs, and the details only behind their option', () => {
  const options = [
    { label: 'Save', recommended: true, runs: 'kharos save --expect 0123456789ab', description: 'Keeps it.' },
    { label: 'See the files first', runs: DETAILS_RUNS, description: 'Not an answer. Shows the files whole, then asks this again.' },
  ];
  const later = listCall('Save it?', options, { option: 'See the files first', text: 'a.sh:\n```\necho a\n```' }, 'Environment').join('\n');
  const q = listOf(later);
  assert.equal(q.question, 'Save it?');
  assert.deepEqual(q.options.map((o) => [o.label, o.recommended, o.runs]), [['Save', true, 'kharos save --expect 0123456789ab'], ['See the files first', false, DETAILS_RUNS]]);
  assert.equal(q.details, 'a.sh:\n```\necho a\n```');
  assert.equal(q.detailsLine, 'The details, which "See the files first" shows: write them, as printed, only when it is picked.');
  // New code kharos drafted is written before the question too, and the line says why.
  const before = listOf(listCall('Save it?', options, { option: 'See the files first', text: 'x', before: 'a.sh is new code kharos drafted' }, 'Environment').join('\n'));
  assert.equal(before.detailsLine, 'The details, which "See the files first" shows: write them, as printed, in the message before the AskUserQuestion call too, since a.sh is new code kharos drafted; and again as the last message of the turn when "See the files first" is picked.');
  assert.equal(listOf(listCall('Q?', options, null, 'H').join('\n')).details, null);
});

test('question: "Choose one by one" prints one list call per item, each read on its own', () => {
  const one = (n: string) => listCall(`Declare ${n}?`, [{ label: 'Yes', runs: 'a', description: 'd' }, { label: 'No', runs: 'b', description: 'e' }], null, 'Accounts');
  const text = [...one('all'), ...oneByOneCalls([one('a'), one('b')], 'then run it once.')].join('\n');
  assert.match(text, /^Only on "Choose one by one": ask the 2 questions below in turn, one call each and never two in one call; then run it once\.$/m);
  assert.deepEqual(listsOf(text).map((q) => q.question), ['Declare all?', 'Declare a?', 'Declare b?']);
  assert.equal(listOf(text).options.length, 2, 'the first question holds only its own options');
});

test('question: a capped list keeps what fits and says how many it leaves out; a file is fenced so its text cannot close it', () => {
  assert.equal(cappedList([], 10), 'none');
  assert.equal(cappedList(['a', 'b', 'c'], 20), 'a, b, c');
  assert.equal(cappedList(['alpha', 'beta', 'gamma', 'delta'], 20), 'alpha, and 3 more');
  assert.equal(cappedList(['a-very-long-item'], 5), '1');
  assert.deepEqual(fencedFile('README.md', '````\ncode\n````\n'), ['README.md:', '`````', '````\ncode\n````', '`````']);
  assert.deepEqual(fencedFile('a.sh', 'echo a\n'), ['a.sh:', '```', 'echo a', '```']);
});

/**
 * The questions a skill writes out itself, as `question "<text>"` followed by its options, one per line as
 * `- "<label>": "<description>"`; placeholders such as <version> filled with long values.
 */
function skillQuestions(file: string): ListQuestion[] {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const long: Record<string, string> = { '<version>': '10.20.30', '<owner/repo>': 'acme-corp-with-a-long-name/payments-service-with-a-long-name' };
  const fill = (s: string) => s.replace(/<version>|<owner\/repo>/g, (m) => long[m] as string);
  const out: ListQuestion[] = [];
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    const m = /the question "([^"]+)"/.exec(line);
    if (!m) return;
    const options: ListQuestion['options'] = [];
    for (let k = i + 1; k < lines.length; k++) {
      const o = /^\s+- "([^"]+)": "([^"]+)"$/.exec(lines[k] as string);
      if (!o) break;
      options.push({ label: o[1] as string, recommended: false, runs: '', description: fill(o[2] as string) });
    }
    out.push({ header: 'Kharos', question: fill(m[1] as string), options, details: null, detailsLine: null });
  });
  return out;
}

test('question: the questions the doctor and run skills write out are one list each, with what each option does, and fit 100 by 30', () => {
  const doctor = skillQuestions('skills/doctor/SKILL.md');
  assert.deepEqual(doctor.map((q) => [q.question.split('?')[0], q.options.map((o) => o.label)]), [
    ['Update kharos to 10.20.30 now', ['Update now', 'Not now']],
    ['Delete the environment of acme-corp-with-a-long-name/payments-service-with-a-long-name saved on this machine', ['Delete it', 'Keep it']],
  ]);
  const run = skillQuestions('skills/run/SKILL.md');
  assert.deepEqual(run.map((q) => [q.question, q.options.map((o) => o.label)]), [['Launch now, or free those prompts first?', ['Launch now', 'Stop']]]);
  for (const q of [...doctor, ...run]) assertQuestionFits(q);
});

test('question: every marker the run skill names for the wide-rule questions is a line the preflight prints', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'skills/run/SKILL.md'), 'utf8');
  const markers = [...skill.matchAll(/`(--- [^`]+ ---)`/g)].map((m) => m[1] as string);
  const callStart = /after a line that starts with `([^`]+)`/.exec(skill)?.[1];
  const rule = (p: string) => ({ pattern: `Bash(${p}:*)`, prompt: `${p} <any arguments>`, refusal: `it would allow ${p} with any arguments` }) as Suggestion;
  const lines = wideRuleQuestions('example/demo', [rule('find'), rule('npm test')]);
  assert.deepEqual([lines[0], lines.at(-1)], [QUESTIONS_START, QUESTIONS_END]);
  assert.deepEqual(new Set(markers), new Set([QUESTIONS_START, QUESTIONS_END, '--- question i of N ---']));
  assert.deepEqual(
    lines.filter((l) => /^--- question \d+ of \d+ ---$/.test(l)),
    ['--- question 1 of 2 ---', '--- question 2 of 2 ---'],
  );
  const first = listCall('Q?', [{ label: 'A', recommended: false, runs: 'a', description: 'a' }], null, 'H')[0] as string;
  assert.ok(callStart !== undefined && first.startsWith(callStart), `a list call starts with what the skill quotes: ${callStart}`);
  assert.equal(lines.filter((l) => l.startsWith(callStart)).length, 2, 'each wide rule is one list call');
});
