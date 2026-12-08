import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { columnsShown, footerLine as modFooter, HEADS, listTree, QUESTION_LABEL, setupHeading, setupTree, TEXT_ELEMENTS, TITLE_ROOM, toText, WAITING_NOTE, type Node, type Props } from '../hooks/mod/draw.ts';
import { listArgs, setupRepo } from '../hooks/mod/match.ts';
import { footerLine, QUESTION_LABEL as CLI_QUESTION_LABEL, renderListView, type ListModel, type ListRow, type ListView } from '../src/list-view.ts';
import { painter, PLAIN, WIDTH } from '../src/render.ts';
import { formatSetup, setupView, type SetupResult } from '../src/setup.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOD = path.join(ROOT, 'hooks', 'mod');

interface El {
  type: string;
  props: Props;
}
const el = TEXT_ELEMENTS;
const plain = (n: Node | null, width = 10_000) => toText(n, width);

/** Every element of a tree, depth first. */
function all(n: Node | string): El[] {
  if (typeof n === 'string') return [];
  const e = n as El;
  return [e, ...(e.props.children ?? []).flatMap(all)];
}

const textOf = (tree: Node, re: RegExp) => all(tree).find((e) => e.type === 'Text' && (e.props.children ?? []).length === 1 && typeof e.props.children![0] === 'string' && re.test(e.props.children![0]));

/** No wrapping: the CLI's text, to compare the mod's drawing with. */
const UNWRAPPED = { paint: painter(false), width: 10_000 };

function row(over: Partial<ListRow>): ListRow {
  return { id: 'k-0001', group: 'working', state: 'running', tone: 'plain', age: '4 min', turn: 1, last: '0 min ago', title: 'Fix the failing test in src/parse.test.ts', local: false, url: null, question: null, ...over };
}

const VIDEO: ListModel = {
  rows: [
    row({}),
    row({
      id: 'k-0002',
      group: 'waiting',
      state: 'waiting answer',
      tone: 'waiting',
      age: '12 min',
      turn: 3,
      last: '1 min ago',
      title: 'Migrate the date parser to Temporal',
      url: 'https://claude.ai/code/session_01VIDEOSESSION000000000002',
      question: 'Keep the old parse() as a wrapper, or remove it?',
    }),
    row({ id: 'k-0003', age: '21 min', turn: 2, last: '2 min ago', title: 'Add a --json flag to the CLI' }),
    row({ id: 'k-0004', group: 'ended', state: 'finished', tone: 'ok', age: '40 min', turn: 5, last: '40 min ago', title: 'Bump the lockfile', local: true }),
  ],
  empty: null,
  slots: { used: 2, max: 10 },
  followers: { live: 3, starting: 1, total: 4 },
  details: [],
};

const one = (list: ListModel): ListView => ({ sections: [{ account: null, inUse: true, usage: null, warning: null, list }] });

test('mod: draws the list in the layout of kharos list, group by group, column by column', () => {
  assert.equal(plain(listTree(el, one(VIDEO), 100)), renderListView(one(VIDEO), UNWRAPPED));
});

test('mod: draws every account under its name and usage, as kharos list does', () => {
  const v: ListView = {
    sections: [
      { account: 'work', inUse: true, usage: '41% of the week used', warning: null, list: VIDEO },
      { account: 'home', inUse: false, usage: null, warning: 'its login could not be read', list: { ...VIDEO, rows: [], empty: 'no session' } },
    ],
  };
  assert.equal(plain(listTree(el, v, 100)), renderListView(v, UNWRAPPED));
});

test('mod: the words of the list are the CLI words', () => {
  assert.equal(QUESTION_LABEL, CLI_QUESTION_LABEL);
  assert.equal(modFooter(VIDEO), footerLine(VIDEO));
  const text = renderListView(one(VIDEO), UNWRAPPED);
  for (const head of [HEADS.waiting(1) + WAITING_NOTE, HEADS.working(2), HEADS.ended(1)]) assert.ok(text.includes(head), head);
});

test('mod: theme colors, bold ids, the bar along the waiting group alone, dim detail and a clickable page', () => {
  const tree = listTree(el, one(VIDEO), 100);
  const text = plain(tree).split('\n');
  // The bar runs along the four lines of the waiting group, with no blank line above or below them.
  assert.deepEqual(text.map((l) => l.startsWith('▎')), text.map((_, i) => i < 4));
  assert.equal(text[4], '');
  const bars = all(tree).filter((e) => e.type === 'Text' && e.props.children?.[0] === '▎ ');
  assert.equal(bars.length, 4);
  assert.ok(bars.every((b) => b.props.color === 'warning'));
  assert.equal(textOf(tree, /^k-0002/)?.props.bold, true);
  assert.equal(textOf(tree, /^waiting answer/)?.props.color, 'warning');
  assert.equal(textOf(tree, /^finished/)?.props.color, 'success');
  assert.equal(textOf(tree, /^running/)?.props.color, undefined);
  assert.equal(textOf(tree, /^ *12 min/)?.props.dimColor, true);
  assert.equal(textOf(tree, /^working \(2\)/)?.props.dimColor, true);
  assert.equal(textOf(tree, /^slots 2 of 10/)?.props.dimColor, true);
  const link = all(tree).find((e) => e.type === 'Link');
  assert.equal(link?.props.href, 'https://claude.ai/code/session_01VIDEOSESSION000000000002');
  // Titles and the one-line texts are cut at the edge with an ellipsis, never wrapped.
  assert.equal(textOf(tree, /^Migrate the date parser/)?.props.wrap, 'truncate-end');
});

test('mod: as text, the list keeps within the width, cutting what does not fit with an ellipsis', () => {
  const long = { ...VIDEO, rows: VIDEO.rows.map((r) => ({ ...r, title: `${r.title}, ${'and more words '.repeat(6)}` })) };
  for (const w of [98, 72, 50]) {
    const lines = plain(listTree(el, one(long), w), w).split('\n');
    assert.ok(lines.every((l) => [...l].length <= w), `${w}:\n${lines.join('\n')}`);
    assert.ok(lines.some((l) => l.endsWith('…')), String(w));
  }
});

test('mod: a narrow terminal drops the last event, then the turn, then the age, so the title keeps its room', () => {
  const shown = (w: number) => [...columnsShown(VIDEO.rows, w)].sort().join(',');
  assert.equal(shown(100), 'age,last,turn');
  assert.equal(shown(70), 'age,turn');
  assert.equal(shown(60), 'age');
  assert.equal(shown(40), '');
  for (const w of [100, 70, 60]) {
    const first = plain(listTree(el, one(VIDEO), w)).split('\n')[1]!;
    const title = first.slice(first.indexOf('Migrate'));
    assert.ok(w - (first.length - title.length) >= TITLE_ROOM, `${w}: ${first}`);
  }
});

const VIDEO_SETUP: SetupResult = {
  repo: 'acme/parser',
  profile: 'parser',
  steps: [
    { state: 'ok', title: 'Account and plan', detail: 'claude.ai, you@example.com, Max plan, Claude Code 2.1.334; kharos files of this account: ~/.config/kharos' },
    { state: 'ok', title: 'GitHub connection', detail: 'connected: Claude Code reached acme/parser' },
    { state: 'note', title: 'Commit identity', detail: 'pushes go through the GitHub credential of your Claude account', action: 'git config user.name' },
    { state: 'choose', title: 'Permission prompts', detail: '2 of 2 modes available here', action: 'Pick the mode for this repository; it is asked once.' },
    { state: 'waiting', title: 'Profile', detail: 'parser: written once steps 1 to 4 are settled' },
  ],
  next: { kind: 'person', step: 4, action: 'Pick the mode for this repository; it is asked once.' },
  maxOpen: null,
};

test('mod: draws the setup checklist in the layout of kharos setup, its states in theme colors and the bar on the step to choose', () => {
  const v = setupView(VIDEO_SETUP);
  const tree = setupTree(el, v, WIDTH);
  const cli = formatSetup(VIDEO_SETUP, PLAIN).split('\n');
  // Wrapped at the same width, under the same start, so the lines are the CLI's.
  assert.equal(plain(tree), cli.slice(0, cli.findIndex((l) => l.startsWith('next:'))).join('\n'));
  assert.equal(setupHeading(v), cli[0]);
  assert.ok(tree !== null);
  assert.equal(textOf(tree, /^ok/)?.props.color, 'success');
  assert.equal(textOf(tree, /^choose/)?.props.color, 'warning');
  assert.equal(textOf(tree, /^do: Pick/)?.props.color, 'warning');
  assert.equal(textOf(tree, /^note/)?.props.dimColor, true);
  assert.equal(textOf(tree, /^to author commits as you/)?.props.dimColor, true);
  // The bar along the two lines of the step to choose, and nowhere else.
  assert.deepEqual(plain(tree).split('\n').filter((l) => l.startsWith('▎')).length, 2);
  // At any width every word stays: the person reads the text to answer.
  const words = (t: string) => t.replace(/[▎\s]+/g, ' ').trim();
  for (const w of [98, 70, 50]) assert.equal(words(plain(setupTree(el, v, w), w)), words(plain(setupTree(el, v, 10_000))), String(w));
});

test('mod: setup draws nothing once it shows its summary instead of the list', () => {
  const ready: SetupResult = { ...VIDEO_SETUP, next: { kind: 'ready', summary: ['Ready: profile parser launches on acme/parser@main.'] } as SetupResult['next'] };
  assert.equal(setupTree(el, setupView(ready), 100), null);
});

test('mod: answers /kharos:list with no argument or --all, and leaves anything else to the skill', () => {
  assert.deepEqual(listArgs(''), []);
  assert.deepEqual(listArgs('  --all '), ['--all']);
  assert.equal(listArgs('--json'), null);
  assert.equal(listArgs('--all extra'), null);
});

test('mod: draws under the setup commands the skill runs, and under no other command', () => {
  const skill = `/bin/sh "/home/p/.claude/plugins/cache/kharos/kharos/0.7.0/scripts/kharos" setup --repo acme/parser --from-schedule <<'KHAROS_SCHEDULE'\nKHAROS_SCHEDULE`;
  assert.equal(setupRepo(skill), 'acme/parser');
  assert.equal(setupRepo('kharos setup --repo=acme/parser.js --permissions as-is'), 'acme/parser.js');
  for (const other of ['ls', 'kharos list', `${skill} --json`, 'kharos setup --last --json', 'kharos setup acme/parser', 'echo kharos-setup --repo a/b', undefined]) assert.equal(setupRepo(other), null, String(other));
});

/** The files the mod loads: its module and what it imports. */
function modFiles(): string[] {
  return fs.readdirSync(MOD).filter((f) => /\.(js|ts)$/.test(f)).map((f) => path.join(MOD, f));
}

test('mod: its files are ES modules that import only each other, as Claude Code requires of a hooks module', () => {
  assert.deepEqual(modFiles().map((f) => path.basename(f)).sort(), ['draw.ts', 'match.ts', 'register.js']);
  for (const file of modFiles()) {
    const source = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /\brequire\s*\(|\bimport\s*\(/, file);
    for (const m of source.matchAll(/^import\s+(type\s+)?[^'"]*from\s+'([^']+)'/gm)) {
      // A type import is erased before the module loads; every other import is a file of the mod.
      if (m[1]) continue;
      assert.match(m[2]!, /^\.\/[\w-]+\.(js|ts)$/, `${path.basename(file)} imports ${m[2]}`);
      assert.ok(fs.existsSync(path.join(MOD, m[2]!)), m[2]);
    }
  }
  const hooks = JSON.parse(fs.readFileSync(path.join(ROOT, 'hooks', 'hooks.json'), 'utf8')) as { modules: string[] };
  assert.deepEqual(hooks.modules, ['./mod/register.js']);
});

/** The version of the `claude` on PATH, or null. */
function claudeVersion(): number[] | null {
  try {
    const m = /^(\d+)\.(\d+)\.(\d+)/.exec(execFileSync('claude', ['--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20_000 }));
    return m ? m.slice(1).map(Number) : null;
  } catch {
    return null;
  }
}

test('mod: its own tests pass in Claude Code\'s test host (claude plugin test), where Claude Code is installed', (t) => {
  const engines = (JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8')) as { engines: Record<string, string> }).engines['claude-code']!;
  const floor = /^>=(\d+)\.(\d+)\.(\d+)$/.exec(engines)!.slice(1).map(Number);
  const v = claudeVersion();
  const older = (a: number[], b: number[]) => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;
  if (v === null || older(v, floor) < 0) {
    t.skip(`needs Claude Code ${engines} on PATH`);
    return;
  }
  // `claude plugin test` runs every *.test.ts under the folder it is given, and these node tests are not its
  // kind: the mod goes to a folder of its own, with the manifest that names it.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-mod-'));
  try {
    fs.mkdirSync(path.join(dir, '.claude-plugin'));
    fs.copyFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), path.join(dir, '.claude-plugin', 'plugin.json'));
    fs.cpSync(path.join(ROOT, 'hooks'), path.join(dir, 'hooks'), { recursive: true });
    const r = spawnSync('claude', ['plugin', 'test', dir], { encoding: 'utf8', timeout: 120_000 });
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /\n 0 fail\n/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
