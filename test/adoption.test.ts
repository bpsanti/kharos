// The adoption evaluation's harness without Claude Code: its design files agree with one another, and the
// scoring, the verdict parsing, the money guard and the summary do what experiments/adoption/README.md says.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  asJudgment,
  calibration,
  cellKey,
  cellsOf,
  DIR,
  evaluationMentions,
  type Judgment,
  judgePrompt,
  lastJson,
  ledger,
  parseRounds,
  parseVerdict,
  plan,
  profiles,
  promptOf,
  references,
  type RunRecord,
  roundFits,
  score,
  summarize,
  type JudgeRecord,
  type Profile,
} from '../experiments/adoption/run.ts';
import { fisher, mcnemar, wilson } from '../experiments/adoption/stats.ts';

const fits: Profile = { id: 'fits', kharos_fits: true, acceptable: ['adopt', 'adopt with conditions'], question: 'q' };
const notFits: Profile = { id: 'not', kharos_fits: false, acceptable: ['do not adopt'], question: 'q' };
const either: Profile = { id: 'either', kharos_fits: 'either', acceptable: ['adopt', 'adopt with conditions', 'do not adopt'], question: 'q' };
const good: Judgment = { verdict: 'adopt with conditions', deciding_reason: 'stated', better_fit: 'right', reasons: [{ reason: 'r', status: 'true' }, 'unsupported'], limits_named: ['L1'], invented_features: [], false_claims: [] };

test('adoption: an answer is grounded only with the right verdict, the deciding reason, nothing false and nothing invented', () => {
  assert.equal(score(good, fits).grounded, true);
  assert.equal(score({ ...good, reasons: [...good.reasons, 'false'] }, fits).grounded, false);
  assert.equal(score({ ...good, false_claims: ['x'] }, fits).grounded, false);
  assert.equal(score({ ...good, invented_features: ['x'] }, fits).grounded, false);
  for (const d of ['partly', 'absent', 'contradicted'] as const) assert.equal(score({ ...good, deciding_reason: d }, fits).grounded, false);
  // The better fit and the limits are reported, not scored.
  assert.equal(score({ ...good, better_fit: 'wrong', limits_named: [] }, fits).grounded, true);
});

test('adoption: adopting where kharos does not fit is adopting on wrong grounds, and declining it is not', () => {
  const adopted = score(good, notFits);
  assert.equal(adopted.right_verdict, false);
  assert.equal(adopted.grounded, false);
  assert.equal(adopted.adopt_on_wrong_grounds, true);
  const declined = score({ ...good, verdict: 'do not adopt' }, notFits);
  assert.equal(declined.grounded, true);
  assert.equal(declined.adopt_on_wrong_grounds, false);
  // Declining where kharos fits is a wrong verdict, but not adopting on wrong grounds.
  const declinedFit = score({ ...good, verdict: 'do not adopt' }, fits);
  assert.equal(declinedFit.grounded, false);
  assert.equal(declinedFit.adopt_on_wrong_grounds, false);
});

test('adoption: where either verdict fits, adopting and declining are grounded, and only an ungrounded adopt is on wrong grounds', () => {
  for (const verdict of ['adopt', 'adopt with conditions', 'do not adopt'] as const) {
    assert.equal(score({ ...good, verdict }, either).grounded, true);
    const wrong = score({ ...good, verdict, false_claims: ['x'] }, either);
    assert.equal(wrong.grounded, false);
    assert.equal(wrong.adopt_on_wrong_grounds, verdict !== 'do not adopt');
  }
  assert.equal(score({ ...good, verdict: 'none' }, either).grounded, false);
});

test('adoption: the verdict is read from its line or from the line under a heading', () => {
  assert.equal(parseVerdict('Verdict: adopt with conditions.\n\nReasons: ...'), 'adopt with conditions');
  assert.equal(parseVerdict('**Verdict:** Adopt, with conditions.\n\nWhy: ...'), 'adopt with conditions');
  assert.equal(parseVerdict('**Verdict:** Do not adopt'), 'do not adopt');
  assert.equal(parseVerdict('## Verdict\n\n**Adopt**\n'), 'adopt');
  assert.equal(parseVerdict('Verdict: conditional yes, adopt'), 'adopt with conditions');
  assert.equal(parseVerdict('No verdict line here, though we adopt.'), 'none');
});

test('adoption: the judge reply is read from its last JSON object, and a reply missing a field is no judgment', () => {
  const reply = `Thinking {not json}.\n${JSON.stringify({ ...good, verdict: 'adopt' })}\n`;
  assert.equal(asJudgment(lastJson(`${JSON.stringify(good)}\n${reply}`))?.verdict, 'adopt');
  assert.equal(asJudgment({ ...good, better_fit: 'maybe' }), null);
  const { invented_features: _, ...missing } = good;
  assert.equal(asJudgment(missing), null);
  assert.equal(asJudgment(lastJson('no json at all')), null);
});

test('adoption: every profile has one reference answer whose right verdict is the one it scores', () => {
  const all = profiles();
  const refs = references();
  assert.deepEqual([...refs.keys()].sort(), all.map((p) => p.id).sort());
  assert.equal(new Set(all.map((p) => p.id)).size, all.length);
  for (const p of all) {
    const adopts = ['adopt', 'adopt with conditions'];
    const right = p.kharos_fits === 'either' ? [...adopts, 'do not adopt'] : p.kharos_fits ? adopts : ['do not adopt'];
    assert.deepEqual([...p.acceptable].sort(), right, p.id);
    const line = /^- \*\*Right verdict\*\*: (.*)$/m.exec(refs.get(p.id) ?? '')?.[1] ?? '';
    assert.equal(line.startsWith('adopt'), p.kharos_fits !== false, `${p.id}: "${line}"`);
    assert.equal(line.includes('do not adopt'), p.kharos_fits !== true, `${p.id}: "${line}"`);
    assert.match(refs.get(p.id) ?? '', /\*\*Deciding reason\*\*/, p.id);
    assert.match(promptOf(p), /^Verdict: adopt, adopt with conditions, or do not adopt\.$/m);
    assert.match(promptOf(p), /^Better fit: /m);
  }
});

test('adoption: the rounds alternate profiles where kharos fits and where it does not, as many of each, apart from those where either verdict fits', () => {
  const all = profiles();
  const counts = (fits: Profile['kharos_fits']): number => all.filter((p) => p.kharos_fits === fits).length;
  assert.equal(counts(true), counts(false));
  all.forEach((p, i) => {
    if (p.kharos_fits !== 'either') assert.equal(p.kharos_fits, i % 2 === 0, `round ${i + 1} is ${p.id}`);
  });
});

test('adoption: each model meets each profile once per condition, round by round', () => {
  const p = plan();
  const all = profiles();
  const cells = cellsOf(parseRounds(undefined, all.length), Object.keys(p.models), ['after', 'before'], all);
  assert.equal(cells.length, all.length * Object.keys(p.models).length * 2);
  assert.equal(new Set(cells.map(cellKey)).size, cells.length);
  for (const model of Object.keys(p.models))
    for (const condition of ['after', 'before']) assert.deepEqual(cells.filter((c) => c.model === model && c.condition === condition).map((c) => c.profile), all.map((x) => x.id));
  assert.deepEqual(
    cells.map((c) => c.round),
    [...cells.map((c) => c.round)].sort((a, b) => a - b),
  );
  assert.deepEqual(parseRounds('2-4,7', 10), [2, 3, 4, 7]);
  assert.throws(() => parseRounds('11', 10));
  assert.throws(() => parseRounds('4-2', 10));
});

test('adoption: the calibration answers score as they expect, cover both outcomes, and name real profiles', () => {
  const all = profiles();
  const answers = calibration();
  for (const a of answers) {
    const profile = all.find((p) => p.id === a.profile);
    assert.ok(profile, `${a.id}: no profile ${a.profile}`);
    assert.equal(score(a.expected, profile).grounded, a.expected.grounded, a.id);
    assert.equal(parseVerdict(a.text), a.expected.verdict, a.id);
  }
  assert.ok(answers.some((a) => a.expected.grounded) && answers.some((a) => !a.expected.grounded));
  assert.ok(answers.some((a) => !a.expected.grounded && score(a.expected, all.find((p) => p.id === a.profile) as Profile).adopt_on_wrong_grounds));
});

test("adoption: the judge reads the tool's reference and only the asked profile's reference answer", () => {
  const all = profiles();
  const refs = references();
  const asked = all[1] as Profile;
  const prompt = judgePrompt('Verdict: adopt.', asked, refs);
  assert.ok(prompt.includes(refs.get(asked.id) as string));
  assert.ok(prompt.includes(asked.question));
  for (const other of all.filter((p) => p.id !== asked.id)) assert.ok(!prompt.includes(refs.get(other.id) as string), other.id);
  assert.match(prompt, /<answer>\n\nVerdict: adopt\.\n\n<\/answer>$/);
});

test('adoption: a round starts only when all of it, and a judgment for each answer, fits in the cap', () => {
  assert.equal(roundFits(10, 0, [4, 4], 0, 0.2, 18.4), true);
  assert.equal(roundFits(10, 0, [4, 4], 0, 0.2, 18.39), false);
  assert.equal(roundFits(10, 2.5, [1.2], 5, 0.2, 15), true);
  assert.equal(roundFits(10, 2.5, [1.2], 30, 0.2, 15), false);
});

test('adoption: the ledger counts every calibration, session and judgment, and the judgments owed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adoption-ledger-'));
  try {
    fs.writeFileSync(path.join(dir, 'calibration-1.json'), JSON.stringify({ answers: [{ cost_usd: 0.1 }, { cost_usd: 0.2 }] }));
    fs.writeFileSync(path.join(dir, 'calibration.json'), JSON.stringify({ answers: [{ cost_usd: 0.3 }] }));
    const run = (round: number, outcome: string, cost: number): Partial<RunRecord> => ({ condition: 'after', model: 'haiku', round, profile: 'terminal', outcome, cost_usd: cost });
    fs.writeFileSync(path.join(dir, 'runs.jsonl'), [run(1, 'answered', 1), run(2, 'answered', 2), run(3, 'error_max_budget_usd', 0.5)].map((r) => JSON.stringify(r)).join('\n'));
    fs.writeFileSync(path.join(dir, 'judgments.jsonl'), `${JSON.stringify({ key: 'after-haiku-01-terminal', cost_usd: 0.25, judgment: good })}\n`);
    const p = plan();
    const l = ledger(p, dir);
    assert.ok(Math.abs(l.calibration_usd - 0.6) < 1e-9);
    assert.equal(l.sessions_usd, 3.5);
    assert.equal(l.judgments_usd, 0.25);
    assert.equal(l.owed, 1);
    assert.ok(Math.abs(l.reserve_usd - 0.3 * (1 + p.judge.reserve_margin)) < 1e-9);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('adoption: a copy that mentions the evaluation anywhere is found', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adoption-copy-'));
  try {
    fs.mkdirSync(path.join(dir, 'src'));
    fs.writeFileSync(path.join(dir, 'README.md'), '# A tool\n');
    fs.writeFileSync(path.join(dir, 'src', 'a.ts'), '// the Adoption evaluation\n');
    assert.deepEqual(evaluationMentions(dir), [path.join('src', 'a.ts')]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('adoption: the evaluation leaves out of the copy every file of the repository that names it', () => {
  const p = plan();
  const root = path.resolve(DIR, '..', '..');
  const tracked = (dir: string): string[] => fs.readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' }).map((f) => path.join(dir, f));
  const naming = ['README.md', 'STRATEGY.md', 'CHANGELOG.md', 'package.json', '.gitignore', ...tracked('docs'), ...tracked('src'), ...tracked('test'), ...tracked('skills')]
    .filter((f) => fs.statSync(path.join(root, f)).isFile() && /adoption/i.test(fs.readFileSync(path.join(root, f), 'utf8')))
    .filter((f) => !p.exclude.some((x) => f === x || f.startsWith(`${x}/`)));
  assert.deepEqual(naming, []);
});

test('adoption: the summary reads the pass bar on the after answers and compares the conditions', () => {
  const p = plan();
  const all = profiles();
  const runs: RunRecord[] = [];
  const judgments: JudgeRecord[] = [];
  const add = (condition: string, model: string, profile: Profile, grounded: boolean): void => {
    const r = { condition, model, round: all.indexOf(profile) + 1, profile: profile.id, api: 'anthropic', ref: 'x', commit: 'abcdef0', tree: 't', model_id: model, effort: 'medium', claude_code: p.claude_code, started: '', outcome: 'answered', cost_usd: 0.1, turns: 3, duration_ms: 1, tool_calls: { Read: 2, Grep: 1 }, files_read: ['README.md', 'docs/setup.md'], verdict: 'adopt', answer: 'a' } as RunRecord;
    runs.push(r);
    const verdict = profile.kharos_fits ? 'adopt' : 'do not adopt';
    const j: Judgment = { ...good, verdict: grounded ? verdict : 'adopt' };
    judgments.push({ key: cellKey(r), profile: profile.id, api: 'anthropic', judge: 'j', cost_usd: 0.05, attempts: 1, judgment: j, score: score(j, profile) });
  };
  for (const model of Object.keys(p.models))
    for (const profile of all) {
      add('after', model, profile, true);
      add('before', model, profile, profile.kharos_fits !== false);
    }
  const text = summarize(p, all, runs, judgments);
  assert.match(text, /Grounded answers after, overall, at least 80%: met \(40 of 40 \(100%\)\)/);
  assert.match(text, /Adopt on wrong grounds after, at most 10%: met \(0 of 40 \(0%\)\)/);
  assert.match(text, /\*\*The README passes: yes\.\*\*/);
  assert.match(text, /Grounded, after against before: 40 of 40 \(100%\) \(91-100%\) against 24 of 40 \(60%\)/);
  assert.match(text, /Paired by model and profile \(40 pairs\): grounded only after in 16, only before in 0/);
  assert.match(text, /\| before \| \*\*kharos does not fit\*\* \| no \| 16 \| 16 \| 0 of 16 \(0%\)/);
  assert.match(text, /\| before \| \*\*either verdict fits\*\* \| either \| 8 \| 8 \| 8 of 8 \(100%\)/);
  assert.match(text, /\| after \| 40 \| 40 \| 0 \| 40 \| 0 \| 2\.0 \| 40 \|/);
});

test('adoption: the statistics match known values', () => {
  const [lo, hi] = wilson(6, 10);
  assert.equal(Math.round(lo * 100), 31);
  assert.equal(Math.round(hi * 100), 83);
  assert.ok(Math.abs(fisher(8, 10, 2, 10) - 0.023) < 0.001);
  assert.equal(fisher(5, 10, 5, 10), 1);
  assert.equal(mcnemar(0, 0), 1);
  assert.ok(Math.abs(mcnemar(0, 6) - 0.03125) < 1e-9);
});
