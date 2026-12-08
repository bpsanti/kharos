import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { list, listModel, show } from '../src/commands.ts';
import { main } from '../src/cli.ts';
import { formatChecks, type Check } from '../src/doctor.ts';
import { accessFix } from '../src/repo.ts';
import { prepare } from '../src/launch.ts';
import { takeLease } from '../src/lease.ts';
import { renderList, renderListView, type ListModel, type ListRow } from '../src/list-view.ts';
import { loadRegistry, updateRegistry } from '../src/registry.ts';
import { clean } from '../src/body.ts';
import { colorWanted, hang, lookFor, painter, PLAIN, stripAnsi, WIDTH, wrap, type Look } from '../src/render.ts';
import { formatSetup, setupView, type SetupResult } from '../src/setup.ts';
import { outcome } from '../src/wait.ts';
import { captured, HEADS_OK, sandbox, T0, writeConfig, type Sandbox } from './helpers.ts';

const MIN = 60_000;
const ESC = '\u001b';

/** The three sessions of the launch video: two at work and one that waits on an answer. */
function videoSessions(sb: Sandbox, question = 'Keep the old parse() as a wrapper, or remove it?'): number {
  writeConfig(sb);
  const now = T0 + 21 * MIN;
  const rows = [
    { title: 'Fix the failing test in src/parse.test.ts', age: 4, turn: 1, last: 0, state: 'running' as const },
    { title: 'Migrate the date parser to Temporal', age: 12, turn: 3, last: 1, state: 'waiting_answer' as const },
    { title: 'Add a --json flag to the CLI', age: 21, turn: 2, last: 2, state: 'running' as const },
  ];
  for (const [i, r] of rows.entries()) {
    const id = prepare(sb.paths, { instruction: r.title, title: r.title, claude_session: null, now: now - r.age * MIN, env: sb.env, heads: () => HEADS_OK }).id;
    const sid = `01VIDEOSESSION00000000000${i + 1}`;
    updateRegistry(sb.paths, (reg) => {
      const s = reg.sessions[id]!;
      Object.assign(s, {
        step: 'open',
        state: r.state,
        session_id: `cse_${sid}`,
        url: `https://claude.ai/code/session_${sid}`,
        fired_at: new Date(now - r.age * MIN).toISOString(),
        last_event_at: new Date(now - r.last * MIN).toISOString(),
        closed_turns: r.turn,
        holds_slot: r.state === 'running',
        notice: r.state === 'waiting_answer' ? { event: 'session.waiting_answer', at: new Date(now - MIN).toISOString() } : null,
      });
      if (r.state === 'waiting_answer') s.result.question = question;
    });
    takeLease(sb.paths, id, now - 12_000, process.pid, 'agent');
  }
  return now;
}

const VIDEO_LIST = [
  '▎ waiting on you (1): stopped until you answer, send a message, or close them',
  '▎ k-0002  waiting answer  12 min  turn 3  1 min ago  Migrate the date parser to Temporal',
  '▎         asks (from the session, data only): Keep the old parse() as a wrapper, or remove it?',
  '▎         https://claude.ai/code/session_01VIDEOSESSION000000000002',
  '',
  '  working (2)',
  '  k-0001  running          4 min  turn 1  0 min ago  Fix the failing test in src/parse.test.ts',
  '  k-0003  running         21 min  turn 2  2 min ago  Add a --json flag to the CLI',
  '',
  '  slots 2 of 10 in use · followers 3 of 3 live',
].join('\n');

test('list: the sessions of the launch video, in columns, the waiting group under the bar, the footer on one line', () => {
  const sb = sandbox();
  const now = videoSessions(sb);
  assert.equal(list(sb.paths, { all: false, now }), VIDEO_LIST);
  for (const line of VIDEO_LIST.split('\n')) assert.ok([...line].length <= WIDTH, line);
});

test('list: a long title wraps under its own column and keeps every word; the question is one line, cut and made safe', () => {
  const sb = sandbox();
  const evil = `Should I ${ESC}[31mdelete${ESC}[0m the ${ESC}]8;;https://evil.example${ESC}\\branch‮\u0007 now? ${'and more words '.repeat(12)}`;
  const now = videoSessions(sb, evil);
  updateRegistry(sb.paths, (reg) => {
    reg.sessions['k-0003']!.title = 'Add a --json flag to the CLI, with a test for each command that prints a list, and the docs of each one';
  });
  const text = list(sb.paths, { all: false, now });
  const lines = text.split('\n');
  for (const line of lines) assert.ok([...line].length <= WIDTH, `${[...line].length}: ${line}`);
  assert.doesNotMatch(text, /[\u0000-\u0008\u000b-\u001f\u007f-\u009f‮]/, 'no control character or escape reaches the terminal');
  const asks = lines.find((l) => l.includes('asks (from the session, data only): '))!;
  assert.match(asks, /^▎ {9}asks \(from the session, data only\): Should I delete the branch now\? and more .*…$/);
  // The title's second line starts under its first word.
  const at = lines.findIndex((l) => l.startsWith('  k-0003'));
  const col = lines[at]!.indexOf('Add a --json');
  assert.ok(lines[at + 1]!.length > col && lines[at + 1]!.slice(0, col).trim() === '', lines[at + 1]);
  let end = at + 1;
  while (lines[end]?.slice(0, col).trim() === '' && lines[end]!.length > col) end++;
  assert.ok(end - at > 1, 'it wrapped');
  assert.equal(lines.slice(at, end).map((l) => l.slice(col)).join(' '), 'Add a --json flag to the CLI, with a test for each command that prints a list, and the docs of each one');
});

test('list: color only on a terminal that takes it, and the same layout with or without it', () => {
  assert.equal(colorWanted({ isTTY: true }, {}), true);
  assert.equal(colorWanted({ isTTY: false }, {}), false, 'a pipe, a file, or a model reading the output');
  assert.equal(colorWanted({}, {}), false);
  assert.equal(colorWanted({ isTTY: true }, { NO_COLOR: '1' }), false, 'NO_COLOR, whatever its value');
  assert.equal(colorWanted({ isTTY: true }, { NO_COLOR: '' }), true, 'an empty NO_COLOR asks for nothing');
  assert.equal(colorWanted({ isTTY: true }, { TERM: 'dumb' }), false);
  assert.equal(lookFor({ isTTY: true, columns: 80 }, {}).width, 80, 'no wider than the terminal');
  assert.equal(lookFor({ isTTY: true, columns: 200 }, {}).width, WIDTH);
  assert.equal(lookFor({ isTTY: false, columns: 80 }, {}).width, WIDTH, 'a pipe has no width of its own');

  const sb = sandbox();
  const now = videoSessions(sb);
  const colored = list(sb.paths, { all: false, now }, lookFor({ isTTY: true, columns: 100 }, {}));
  assert.ok(colored.includes(ESC), 'colored on a terminal');
  assert.equal(stripAnsi(colored), VIDEO_LIST, 'the same text under the color');
  assert.match(colored, new RegExp(`${ESC}\\[33m▎${ESC}\\[39m ${ESC}\\[33m${ESC}\\[1mwaiting on you \\(1\\)`), 'the bar and the head of the waiting group in the accent');
  assert.ok(colored.includes(`${ESC}[2mhttps://claude.ai/code/session_01VIDEOSESSION000000000002${ESC}[22m`), 'the link dimmed');
  assert.ok(colored.includes(`${ESC}[2mslots 2 of 10 in use · followers 3 of 3 live${ESC}[22m`), 'the footer dimmed');
  assert.equal(list(sb.paths, { all: false, now }, lookFor({ isTTY: true, columns: 100 }, { NO_COLOR: '1' })), VIDEO_LIST);
  assert.equal(list(sb.paths, { all: false, now }, lookFor({ isTTY: false }, {})), VIDEO_LIST);
});

test('list: kharos list prints no escape code when its output is not a terminal, and --json prints the same list as data', async (t) => {
  const sb = sandbox();
  const now = videoSessions(sb);
  const env = { ...sb.env, KHAROS_RELEASES_API: 'off' };
  mock.timers.enable({ apis: ['Date'], now });
  t.after(() => mock.timers.reset());
  const text = await captured(() => main(['list'], env));
  assert.equal(text.value, 0);
  assert.doesNotMatch(text.stdout, new RegExp(ESC));
  assert.match(text.stdout, /^▎ waiting on you \(1\)/);
  const json = await captured(() => main(['list', '--json'], env));
  const view = JSON.parse(json.stdout) as { sections: { account: string | null; list: ReturnType<typeof listModel> }[] };
  assert.equal(view.sections.length, 1);
  assert.equal(view.sections[0]!.account, null);
  const m = view.sections[0]!.list;
  assert.deepEqual(m.rows.map((r) => [r.id, r.group, r.state, r.tone]), [
    ['k-0001', 'working', 'running', 'plain'],
    ['k-0002', 'waiting', 'waiting answer', 'waiting'],
    ['k-0003', 'working', 'running', 'plain'],
  ]);
  assert.equal(m.rows[1]!.question, 'Keep the old parse() as a wrapper, or remove it?');
  assert.deepEqual(m.slots, { used: 2, max: 10 });
  assert.deepEqual(m.followers.total, 3);
  // The data draws the text of the launch video, so a program reading it misses nothing the text shows.
  assert.equal(renderList(m), VIDEO_LIST);
  assert.equal(text.stdout.trimEnd(), VIDEO_LIST);
  // And the text itself, for where the list is not drawn: what `kharos list` prints.
  assert.equal((JSON.parse(json.stdout) as { text: string }).text, VIDEO_LIST);
});

test('list: what is wrong shows under the footer, and only then', () => {
  const sb = sandbox();
  const now = videoSessions(sb);
  // Healthy: the footer alone (the list of the launch video above has no line under it).
  assert.ok(list(sb.paths, { all: false, now }).endsWith('\n  slots 2 of 10 in use · followers 3 of 3 live'));
  // Ten minutes on, no follower has beaten: each one is named, with its fix, each sentence wrapped under itself.
  const lines = list(sb.paths, { all: false, now: now + 10 * MIN }).split('\n');
  const foot = lines.indexOf('  slots 2 of 10 in use · followers 0 of 3 live');
  assert.ok(foot > 0, lines.join('\n'));
  const under = lines.slice(foot + 1);
  assert.equal(under.filter((l) => l.startsWith('  follower heartbeat stale: the follower of k-000')).length, 3);
  assert.ok(under.every((l) => /^ {2}\S/.test(l) || /^ {4}\S/.test(l)), under.join('\n'));
  // The continuation lines hang two columns further in, and still end within the width.
  for (const line of under) assert.ok([...line].length <= WIDTH, `${[...line].length}: ${line}`);
  assert.match(under.join('\n'), /\n {2}no follower reads k-0001, k-0002, k-0003: the next turn end of a Claude Code session with\n {4}kharos starts a follower process for each, or kharos follow <id> --detach does now\.$/);
});

test('list: ended sessions are a group of their own, not work', () => {
  const sb = sandbox();
  const now = videoSessions(sb);
  updateRegistry(sb.paths, (reg) => {
    reg.sessions['k-0003']!.state = 'finished';
  });
  const text = list(sb.paths, { all: false, now });
  assert.match(text, /\n {2}working \(1\)\n {2}k-0001 [^\n]*\n\n {2}ended \(1\)\n {2}k-0003  finished /);
});

const VIDEO_SETUP: SetupResult = {
  repo: 'acme/parser',
  profile: 'parser',
  steps: [
    { state: 'ok', title: 'Account and plan', detail: 'claude.ai, you@example.com, Max plan, Claude Code 2.1.334; kharos files of this account: ~/.config/kharos' },
    { state: 'ok', title: 'GitHub connection', detail: 'connected: Claude Code reached acme/parser' },
    { state: 'ok', title: 'Repository access', detail: 'Claude reaches acme/parser@main' },
    {
      state: 'ok',
      title: 'Cloud environment',
      detail: '"parser" (your only environment); the environment is the environment of acme/parser saved on this machine, not in the repository; each session runs scripts/setup.sh unless the environment ran it',
    },
    { state: 'note', title: 'Commit identity', detail: 'pushes go through the GitHub credential of your Claude account; commits are authored as Claude unless the session sets git user.name' },
    { state: 'choose', title: 'Permission prompts', detail: '2 of 2 modes available here', action: 'Pick the mode for this repository; it is asked once.' },
    { state: 'waiting', title: 'Profile', detail: 'parser: written once steps 1 to 6 are settled' },
  ],
  next: { kind: 'person', step: 6, action: 'Pick the mode for this repository; it is asked once.' },
  maxOpen: null,
};

test('setup: the checklist of the launch video, states in a column, each text wrapped under itself and kept whole', () => {
  assert.equal(
    formatSetup(VIDEO_SETUP),
    [
      'kharos setup for acme/parser (profile parser):',
      '  1. ok       Account and plan: claude.ai, you@example.com, Max plan, Claude Code 2.1.334; kharos',
      '              files of this account: ~/.config/kharos',
      '  2. ok       GitHub connection: connected: Claude Code reached acme/parser',
      '  3. ok       Repository access: Claude reaches acme/parser@main',
      '  4. ok       Cloud environment: "parser" (your only environment); the environment is the',
      '              environment of acme/parser saved on this machine, not in the repository; each',
      '              session runs scripts/setup.sh unless the environment ran it',
      '  5. note     Commit identity: pushes go through the GitHub credential of your Claude account;',
      '              commits are authored as Claude unless the session sets git user.name',
      '▎ 6. choose   Permission prompts: 2 of 2 modes available here',
      '▎             do: Pick the mode for this repository; it is asked once.',
      '  7. waiting  Profile: parser: written once steps 1 to 6 are settled',
      'next: person (step 6)',
    ].join('\n'),
  );
  const v = setupView(VIDEO_SETUP);
  assert.equal(v.current, 6);
  assert.deepEqual(v.steps[5], { n: 6, state: 'choose', title: 'Permission prompts', detail: '2 of 2 modes available here', action: 'do: Pick the mode for this repository; it is asked once.' });
  // Every word of each step is in the text, in order: the model that runs setup reads it to go on.
  const text = formatSetup(VIDEO_SETUP).replace(/\n[▎ ] {13}/g, ' ');
  for (const s of VIDEO_SETUP.steps) assert.ok(text.includes(`${s.title}: ${s.detail}`), s.title);
});

test('setup: color on a terminal marks the states and the step to choose; NO_COLOR and a pipe print the plain list', () => {
  const plain = formatSetup(VIDEO_SETUP);
  const colored = formatSetup(VIDEO_SETUP, lookFor({ isTTY: true, columns: 100 }, {}));
  assert.notEqual(colored, plain);
  assert.equal(stripAnsi(colored), plain);
  assert.ok(colored.includes(`${ESC}[32mok     ${ESC}[39m`), 'ok in green');
  assert.ok(colored.includes(`${ESC}[33m▎${ESC}[39m 6. ${ESC}[33mchoose `), 'the step to choose under the bar, in the accent');
  assert.equal(formatSetup(VIDEO_SETUP, lookFor({ isTTY: true, columns: 100 }, { NO_COLOR: '1' })), plain);
  assert.equal(formatSetup(VIDEO_SETUP, lookFor({ isTTY: false }, {})), plain);
});

test('doctor: the checks in the same columns, a failed one under the bar, its fix under its text', () => {
  const checks: Check[] = [
    { name: 'claude', level: 'ok', detail: '2.1.336 (Claude Code)' },
    { name: 'config', level: 'fail', detail: 'no configuration at ~/.config/kharos/config.json', fix: ['Run /kharos:setup.'] },
    { name: 'kharos', level: 'warn', detail: '0.5.0 installed; 0.6.0 is the latest release', fix: ['To update it, run `claude plugin update kharos@kharos`, then restart Claude Code.'] },
  ];
  assert.equal(
    formatChecks(checks),
    [
      '  ok    claude: 2.1.336 (Claude Code)',
      '▎ fail  config: no configuration at ~/.config/kharos/config.json',
      '▎       Run /kharos:setup.',
      '  warn  kharos: 0.5.0 installed; 0.6.0 is the latest release',
      '        To update it, run `claude plugin update kharos@kharos`, then restart Claude Code.',
      '1 problem(s) to fix before launching.',
    ].join('\n'),
  );
  assert.equal(stripAnsi(formatChecks(checks, { look: lookFor({ isTTY: true }, {}) })), formatChecks(checks));
});

test('doctor: a failed claude access check keeps the nesting of its fix, each line wrapped under its own start', () => {
  const checks: Check[] = [{ name: 'acme-corp/payments: claude access', level: 'fail', detail: 'denied', fix: accessFix('acme-corp/payments', 'Organization') }];
  assert.equal(
    formatChecks(checks),
    [
      '▎ fail  acme-corp/payments: claude access: denied',
      '▎       Claude cannot reach acme-corp/payments (the service answered repo_access_denied before',
      '▎       creating any session). Fix one of these:',
      '▎         1. Give the Claude GitHub App access to acme-corp/payments:',
      '▎            https://github.com/apps/claude/installations/new',
      '▎            acme-corp is an organization: only an owner of acme-corp can install the app or add',
      '▎            the repository (others can send a request from that page).',
      '▎            If the app is installed already, an owner adds the repository at',
      '▎            https://github.com/organizations/acme-corp/settings/installations',
      '▎         2. Or run /web-setup in Claude Code: it sends your gh token to your Claude account,',
      '▎            which then reaches what gh reaches.',
      '▎       Then run /kharos:doctor, or launch again: the check costs nothing, because the routine is',
      '▎       created disabled.',
      '1 problem(s) to fix before launching.',
    ].join('\n'),
  );
});

test('render: a bar alone is never a line of its own when the text goes under a wide prefix', () => {
  const bar = painter(true)('accent', '▎');
  assert.deepEqual(hang(`${bar} `, `${bar} `, 'the text', 20, { narrow: `${bar}   ` }), [`${bar}   the text`]);
  assert.deepEqual(hang('▎ ', '▎ ', 'the text', 20, { narrow: '▎   ' }), ['▎   the text']);
});

test('render: wrapping keeps every word in order, and a text from a session loses its escapes and control characters', () => {
  const text = 'a few words, then averyveryveryverylongwordwithoutanyspaceinit, and the end';
  assert.deepEqual(wrap(text, 20), ['a few words, then', 'averyveryveryverylongwordwithoutanyspaceinit,', 'and the end'], 'a word longer than the line is never cut');
  const url = 'https://github.com/acme-corp/payments-service/pull/1234';
  const lines = wrap(`Opened the pull request ${url} and asked for a review of it from the team`, 38);
  assert.ok(lines.includes(url), 'the link stays whole on a line of its own, so it is still a link');
  for (const l of lines) if (l !== url) assert.ok(l.length <= 38, l);
  assert.equal(lines.join(' '), `Opened the pull request ${url} and asked for a review of it from the team`);
  assert.equal(clean(`a${ESC}[1mb${ESC}[0m\tc\u0000d‮ e${ESC}]8;;x${ESC}\\f`, 100), 'ab c d ef');
  assert.equal(clean('x'.repeat(10), 5), 'xxxx…');
  // The cut counts code points, so it never splits a character outside the basic plane in two.
  assert.equal(clean('😀'.repeat(10), 5), '😀😀😀😀…');
  assert.equal(painter(false)(['bold', 'accent'], 'x'), 'x');
  assert.equal(PLAIN.width, WIDTH);
});

/** The lines of a text whose first line starts with `label`, and the text they carry with the label and the indent taken off. */
function underLabel(lines: string[], label: string): { at: number; text: string } {
  const at = lines.findIndex((l) => l.startsWith(label));
  assert.ok(at >= 0, `no line starts with ${label}`);
  const parts = [lines[at]!.slice(label.length)];
  for (let i = at + 1; lines[i]?.startsWith(' '.repeat(label.length)) && lines[i]![label.length] !== ' '; i++) parts.push(lines[i]!.slice(label.length));
  return { at, text: parts.join(' ') };
}

const LONG_ERROR = 'the auto mode classifier refused the run (Running a paid task on the account needs the approval of a person, and nobody was there to give it before the deadline)';
const LONG_BRANCH = `claude/${'migrate-the-date-parser-to-temporal-'.repeat(3)}abc123`;

test('show: the id and the state on the first line, the link under it, and each long line wrapped at 98 columns under its own text', async () => {
  const sb = sandbox();
  videoSessions(sb);
  updateRegistry(sb.paths, (reg) => {
    reg.sessions['k-0002']!.error = LONG_ERROR;
  });
  const text = show(sb.paths, 'k-0002');
  const lines = text.split('\n');
  for (const line of lines) assert.ok([...line].length <= WIDTH, `${[...line].length}: ${line}`);
  assert.match(lines[0]!, /^k-0002 waiting answer {2}\S/, 'the id and the state words open the first line, as /kharos:run reads them');
  assert.equal(lines[1], 'https://claude.ai/code/session_01VIDEOSESSION000000000002');
  const error = underLabel(lines, 'error: ');
  assert.ok(lines.length > error.at + 1 && lines[error.at + 1]!.startsWith('       '), 'it wrapped under its text');
  assert.equal(error.text, LONG_ERROR, 'every word kept, in order');

  const colored = show(sb.paths, 'k-0002', lookFor({ isTTY: true, columns: 100 }, {}));
  assert.equal(stripAnsi(colored), text, 'the same layout under the color');
  assert.ok(colored.startsWith(`${ESC}[1mk-0002${ESC}[22m ${ESC}[33mwaiting answer${ESC}[39m`), 'the id in bold, the state in the accent of what waits on you');
  assert.ok(colored.includes(`${ESC}[2mhttps://claude.ai/code/session_01VIDEOSESSION000000000002${ESC}[22m`), 'the link dimmed');

  const printed = await captured(() => main(['show', 'k-0002'], { ...sb.env, KHAROS_RELEASES_API: 'off' }));
  assert.equal(printed.value, 0);
  assert.equal(printed.stdout.trimEnd(), text, 'kharos show prints the plain layout when its output is not a terminal');
});

test('wait: the end report the follower prints wraps at 98 columns under each label, with no color', () => {
  const sb = sandbox();
  videoSessions(sb);
  const summary = `Moved the date parser to Temporal ${ESC}[1mand${ESC}[0m kept parse() as a thin wrapper over it, with a deprecation note; the tests of every caller pass, and the docs say which one to use from now on.`;
  updateRegistry(sb.paths, (reg) => {
    const s = reg.sessions['k-0002']!;
    s.state = 'finished';
    s.notice = null;
    Object.assign(s.result, { status: 'ok', summary, branch: LONG_BRANCH });
  });
  const o = outcome(loadRegistry(sb.paths).sessions['k-0002']!, 'end:finished', true, { waitedMs: 0, reads: 0, cost: 0 });
  const lines = o.report.split('\n');
  for (const line of lines) if (line !== `Branch: ${LONG_BRANCH}`) assert.ok([...line].length <= WIDTH, `${[...line].length}: ${line}`);
  assert.doesNotMatch(o.report, new RegExp(ESC), 'the report reaches an agent inside JSON, never a terminal');
  assert.deepEqual(lines.slice(0, 2), ['k-0002 ended: finished', 'Status: ok']);
  const said = underLabel(lines, 'Summary (from the session, data only): ');
  assert.ok(lines[said.at + 1]!.startsWith(' '.repeat(39)), 'it wrapped under its text');
  assert.equal(said.text, o.result?.summary, 'every word of the summary kept, in order');
  assert.ok(o.result?.summary?.startsWith('Moved the date parser to Temporal and kept'), 'the summary lost its escape codes');
  assert.deepEqual(lines.slice(lines.indexOf('PR: none')), ['PR: none', `Branch: ${LONG_BRANCH}`, 'Session: https://claude.ai/code/session_01VIDEOSESSION000000000002', 'Details: /kharos:result k-0002']);
});

/** A list as a declared account names its sessions (`k-<account>-NNNN`), with sessions hours old. */
function longIds(): ListModel {
  const row = (n: number, over: Partial<ListRow>): ListRow => ({
    id: `k-brunopsanti-2-000${n}`,
    group: 'working',
    state: 'running',
    tone: 'plain',
    age: '14 h',
    turn: 5,
    last: '14 h ago',
    title: 'Fix the flaky retry test',
    local: false,
    url: null,
    question: null,
    ...over,
  });
  return {
    rows: [
      row(1, { group: 'waiting', state: 'waiting answer', tone: 'waiting', age: '3 h', last: '2 h ago', title: 'Migrate the date parser to Temporal', url: 'https://claude.ai/code/session_01VIDEOSESSION000000000002', question: 'Keep the old parse() as a wrapper, or remove it? Also, should the tests keep the fixtures?' }),
      row(2, {}),
      row(3, { age: '12 min', last: '0 min ago', title: 'Add a --json flag to the CLI, with a test for each command that prints a list, and the docs of each one', local: true }),
      row(4, { group: 'ended', state: 'finished', tone: 'ok', title: 'Bump the lockfile' }),
    ],
    empty: null,
    slots: { used: 2, max: 10 },
    followers: { live: 3, starting: 0, total: 3 },
    details: ['no follower reads k-brunopsanti-2-0002: the next turn end of a Claude Code session with kharos starts a follower process for each, or kharos follow <id> --detach does now.'],
  };
}

const at = (width: number): Look => ({ paint: painter(false), width });

test('list: with ids of 20 characters and sessions 14 h old, every line fits 98 and 80 columns, a short title stays on one line', () => {
  for (const width of [98, 80]) {
    const text = renderList(longIds(), at(width));
    const lines = text.split('\n');
    for (const line of lines) assert.ok([...line].length <= width, `${width}: ${[...line].length}: ${line}`);
    // The title would have under 40 columns beside the row: it goes on the line under it, in one piece when short.
    assert.ok(lines.some((l) => /^▎ {23}Migrate the date parser to Temporal$/.test(l)), text);
    assert.ok(lines.some((l) => /^ {24}Fix the flaky retry test$/.test(l)), text);
    assert.ok(lines.some((l) => /^ {24}Bump the lockfile$/.test(l)), text);
    // Every word of the long title is kept.
    const i = lines.findIndex((l) => l.trim().startsWith('Add a --json flag'));
    assert.ok(i > 0, text);
    assert.ok(lines.slice(i, i + 3).map((l) => l.trim()).join(' ').replace(/ +/g, ' ').startsWith('Add a --json flag to the CLI, with a test for each command that prints a list, and the docs of each one (local environment)'), text);
  }
  const at98 = renderList(longIds(), at(98)).split('\n');
  assert.ok(at98.includes('  k-brunopsanti-2-0004  finished          14 h  turn 5'), 'an ended session drops a last event that only says its age again');
  assert.ok(at98.some((l) => /^ {2}k-brunopsanti-2-0002  running {11}14 h  turn 5  14 h ago$/.test(l)), at98.join('\n'));
});

test('list: ages from two hours on are whole hours, so the columns stay narrow', () => {
  const sb = sandbox();
  const now = videoSessions(sb);
  updateRegistry(sb.paths, (reg) => {
    reg.sessions['k-0003']!.created_at = new Date(now - (14 * 60 + 26) * MIN).toISOString();
  });
  const row = list(sb.paths, { all: false, now }).split('\n').find((l) => l.startsWith('  k-0003'))!;
  assert.match(row, /^ {2}k-0003  running {11}14 h  turn 2  2 min ago  Add a --json flag to the CLI$/);
});

test('list: an account line wraps within the width, and a blank line parts it from the sessions', () => {
  const view = {
    sections: [{ account: 'brunopsanti-2', inUse: true, usage: 'week 22% used, resets Dec 6, 9:59am (America/Sao_Paulo); session 18%; week (Fable) 19%', warning: null, list: longIds() }],
  };
  for (const width of [98, 80]) {
    const lines = renderListView(view, at(width)).split('\n');
    for (const line of lines) assert.ok([...line].length <= width, `${width}: ${line}`);
    assert.match(lines[0]!, /^account brunopsanti-2 \(in use\): week 22% used/);
    const blank = lines.indexOf('');
    assert.ok(blank > 0 && lines.slice(1, blank).every((l) => l.startsWith('  ')), lines.join('\n'));
    assert.match(lines[blank + 1]!, /^▎ waiting on you \(1\)/);
  }
});

test('render: a prefix that leaves too little room goes on its own line, and a cut asked for splits a word longer than the line', () => {
  const label = 'last message, at 22:37:04 UTC (from the session, data only): ';
  const text = `Done. KHAROS-DONE ${JSON.stringify({ status: 'ok', pr: 'https://github.com/acme/parser/pull/42', summary: 'Fixed the date edge case and the tests that covered it' })}`;
  const lines = hang(label, ' '.repeat(label.length), text, 98, { minRoom: 66, cut: true });
  assert.equal(lines[0], label.trimEnd());
  for (const line of lines) assert.ok([...line].length <= 98, line);
  assert.equal(lines.slice(1).map((l) => l.slice(2)).join('').replace(/ /g, ''), text.replace(/ /g, ''), 'nothing of the text is lost');
  // Without a cut, a word longer than the line stays whole: a link stays one link.
  assert.ok(hang('  ', '  ', `see ${'x'.repeat(120)}`, 98).some((l) => l === `  ${'x'.repeat(120)}`));
  // A prefix as wide as the line never pushes the text past it.
  for (const line of hang(' '.repeat(80), ' '.repeat(80), 'a few words that would not fit in what is left', 98)) assert.ok([...line].length <= 98, line);
});
