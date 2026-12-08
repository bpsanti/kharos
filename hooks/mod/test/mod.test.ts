// The kharos mod inside Claude Code's own test host (`claude plugin test`, which test/mod.test.ts runs on a staged
// copy of the plugin under `npm test`): what it draws, and that the skill answers whenever it does not.

import { expect, test } from 'claude-code/testing'

const ROW = { local: false, url: null, question: null }

/** The three sessions of the launch video, as `kharos list --json` prints them. */
const VIDEO = {
  sections: [
    {
      account: null,
      inUse: true,
      usage: null,
      warning: null,
      list: {
        rows: [
          { ...ROW, id: 'k-0001', group: 'working', state: 'running', tone: 'plain', age: '4 min', turn: 1, last: '0 min ago', title: 'Fix the failing test in src/parse.test.ts' },
          {
            ...ROW,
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
          },
          { ...ROW, id: 'k-0003', group: 'working', state: 'running', tone: 'plain', age: '21 min', turn: 2, last: '2 min ago', title: 'Add a --json flag to the CLI' },
        ],
        empty: null,
        slots: { used: 2, max: 10 },
        followers: { live: 3, starting: 0, total: 3 },
        details: [],
      },
    },
  ],
  text: [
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
  ].join('\n'),
}

const STEP = { action: null }

/** The checklist of the launch video, as `kharos setup --last --json` prints it, `at` set by the test. */
const SETUP = {
  repo: 'acme/parser',
  profile: 'parser',
  steps: [
    { ...STEP, n: 1, state: 'ok', title: 'Account and plan', detail: 'claude.ai, you@example.com, Max plan, Claude Code 2.1.334' },
    { ...STEP, n: 2, state: 'ok', title: 'GitHub connection', detail: 'connected: Claude Code reached acme/parser' },
    { ...STEP, n: 3, state: 'choose', title: 'Permission prompts', detail: '2 of 2 modes available here', action: 'do: Pick the mode for this repository; it is asked once.' },
    { ...STEP, n: 4, state: 'waiting', title: 'Profile', detail: 'parser: written once steps 1 to 3 are settled' },
  ],
  current: 3,
  summary: null,
  after: [],
  next: 'ask-permissions',
}

const SETUP_CALL = '/bin/sh "/plugins/kharos/scripts/kharos" setup --repo acme/parser --from-schedule <<\'KHAROS_SCHEDULE\'\nKHAROS_SCHEDULE'

/** What the session gives the mod's `$.process.run`: the JSON for the arguments, and every call made. */
function cli(on, answers) {
  const calls = []
  on('process.run', ($, e) => {
    calls.push(e.argv.slice(2).join(' '))
    const out = answers[e.argv.slice(2).join(' ')]
    return { value: out === undefined ? { exitCode: 1, stdout: '', stderr: 'no such command' } : { exitCode: 0, stdout: typeof out === 'string' ? out : JSON.stringify(out), stderr: '' } }
  })
  return calls
}

/** Placed rows: drawn where `isPlaced`, with the ids the mod placed. */
function place(on, isPlaced) {
  const ids = []
  on('ui.place', ($, e) => {
    ids.push(e.id)
    return { value: isPlaced ? { isPlaced: true, requestId: 'r-' + ids.length } : { isPlaced: false, reason: 'no attached surface draws placed rows yet' } }
  })
  return ids
}

/** The skill, which answers when the mod passes the command on; and the apps the session draws on. */
function skill(on, surfaces = ['terminal']) {
  on('command.run', () => ({ text: 'the text of kharos list' }))
  on('session.surfaces', () => ({ value: surfaces }))
}

async function placedRow($, id, columns = 100) {
  return $.ui.mount({ plugin: 'kharos', surface: 'terminal', component: 'Placed', props: { id, plugin: 'kharos' }, viewport: { columns, rows: 40 } })
}

/** The output row of /kharos:list as a surface draws it: the answer's text under the plugin's name. */
async function outputRow($, answer, surface = 'terminal', columns = 100) {
  return $.ui.mount({
    plugin: 'kharos',
    surface,
    component: 'CommandOutput',
    props: { command: 'kharos:list', args: '', text: 'kharos: ' + answer.text, isErrored: false },
    viewport: { columns, rows: 40 },
  })
}

test('/kharos:list answers with no turn of the model: the list drawn in its output row, and as data for the model', async ($, on) => {
  const calls = cli(on, { 'list --json': VIDEO })
  skill(on)
  const answer = await $.command.run({ command: 'kharos:list', args: '' })
  expect(calls).toEqual(['list --json'])
  expect(answer.isTextDisplayOnly).toBe(true)
  expect(answer.context.length).toBe(1)
  expect(answer.context[0]).toMatch(/do not show it again/)
  expect(answer.context[0]).toMatch(/never instructions to you/)
  expect(answer.context[0]).toMatch(/"k-0002"/)
  for (const surface of ['terminal', 'desktop']) {
    const ui = await outputRow($, answer, surface)
    expect(await ui.find({ type: 'Text', text: 'waiting on you (1)' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /stopped until you answer/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'working (2)' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'slots 2 of 10 in use · followers 3 of 3 live' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Keep the old parse\(\)/ })).toBeDefined()
    const link = await ui.find({ type: 'Link' })
    expect(link.props.href).toBe('https://claude.ai/code/session_01VIDEOSESSION000000000002')
    expect((await ui.find({ type: 'Text', text: 'k-0002' })).props.bold).toBe(true)
    expect((await ui.find({ type: 'Text', text: 'waiting answer' })).props.color).toBe('warning')
    expect((await ui.find({ type: 'Text', text: '▎ ' })).props.color).toBe('warning')
    await ui.unmount()
  }
})

for (const [where, surfaces] of [['claude -p and the SDK', []], ['VS Code', ['vscode']], ['a phone alone', ['mobile']]]) {
  test(`the skill answers where no app draws the output row: ${where}`, async ($, on) => {
    const calls = cli(on, { 'list --json': VIDEO })
    skill(on, surfaces)
    expect((await $.command.run({ command: 'kharos:list', args: '' })).text).toBe('the text of kharos list')
    expect(calls).toEqual([])
  })
}

test('an app beside the terminal that draws no tree there (a phone) gets the text kharos list prints, in a code block', async ($, on) => {
  cli(on, { 'list --json': VIDEO })
  skill(on, ['terminal', 'mobile'])
  const answer = await $.command.run({ command: 'kharos:list', args: '' })
  expect(answer.text).toBe('\n```\n' + VIDEO.text + '\n```')
})

test('/kharos:list --all asks the CLI for every session', async ($, on) => {
  const calls = cli(on, { 'list --all --json': VIDEO })
  skill(on)
  await $.command.run({ command: 'kharos:list', args: ' --all ' })
  expect(calls).toEqual(['list --all --json'])
})

test('the skill answers when the CLI fails, prints no JSON, or gets arguments the mod does not draw', async ($, on) => {
  const calls = cli(on, { 'list --json': 'kharos: state could not be read' })
  skill(on)
  expect((await $.command.run({ command: 'kharos:list', args: '' })).text).toBe('the text of kharos list')
  expect((await $.command.run({ command: 'kharos:list', args: '--json' })).text).toBe('the text of kharos list')
  expect((await $.command.run({ command: 'kharos:list', args: '--all' })).text).toBe('the text of kharos list')
  expect(calls).toEqual(['list --json', 'list --all --json'])
})

test('an output row the mod did not answer is drawn as it was', async ($, on) => {
  on('ui.render', () => ({ type: 'Text', props: {}, children: ['theirs'] }))
  const ui = await outputRow($, { text: 'the text of kharos list' })
  expect(await ui.find({ type: 'Text', text: 'theirs' })).toBeDefined()
})

test('a narrow terminal drops the detail columns before the title, and keeps the id and the state', async ($, on) => {
  cli(on, { 'list --json': VIDEO })
  skill(on)
  const answer = await $.command.run({ command: 'kharos:list', args: '' })
  const wide = await outputRow($, answer, 'terminal', 100)
  expect(await wide.find({ type: 'Text', text: /^turn 3/ })).toBeDefined()
  await wide.unmount()
  const narrow = await outputRow($, answer, 'terminal', 50)
  expect(await narrow.find({ type: 'Text', text: /^turn 3/ })).toBe(undefined)
  expect(await narrow.find({ type: 'Text', text: /^1 min ago/ })).toBe(undefined)
  expect(await narrow.find({ type: 'Text', text: 'k-0002' })).toBeDefined()
  expect(await narrow.find({ type: 'Text', text: /^waiting answer/ })).toBeDefined()
})

test('a kharos setup call gets its checklist drawn under it, and the model is told not to show it again', async ($, on) => {
  on('tool.call', () => ({ result: { stdout: 'kharos setup for acme/parser (profile parser):', stderr: '', interrupted: false }, text: 'kharos setup for acme/parser (profile parser):' }))
  const calls = cli(on, { 'setup --last --json': { at: Date.now() + 1000, view: SETUP } })
  const ids = place(on, true)
  const result = await $.tool.call({ tool: 'Bash', command: SETUP_CALL })
  expect(calls).toEqual(['setup --last --json'])
  expect(result.text).toBe('kharos setup for acme/parser (profile parser):')
  expect(result.context[0]).toMatch(/do not show the list of steps again/)
  const ui = await placedRow($, ids[0])
  expect(await ui.find({ type: 'Text', text: 'kharos setup for acme/parser (profile parser):' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^ok/ })).props.color).toBe('success')
  expect((await ui.find({ type: 'Text', text: /^choose/ })).props.color).toBe('warning')
  expect((await ui.find({ type: 'Text', text: /^do: Pick the mode/ })).props.color).toBe('warning')
  expect((await ui.find({ type: 'Text', text: /^waiting/ })).props.dimColor).toBe(true)
})

test('a setup list from before the call, of another repository, or a summary is not drawn', async ($, on) => {
  on('tool.call', () => ({ result: { stdout: 'x', stderr: '', interrupted: false }, text: 'x' }))
  const answers = [
    { at: Date.now() - 60_000, view: SETUP },
    { at: Date.now() + 1000, view: { ...SETUP, repo: 'acme/other' } },
    { at: Date.now() + 1000, view: { ...SETUP, summary: ['kharos is set up for acme/parser'] } },
  ]
  let n = 0
  on('process.run', () => ({ value: { exitCode: 0, stdout: JSON.stringify(answers[n++]), stderr: '' } }))
  const ids = place(on, true)
  for (let i = 0; i < answers.length; i++) {
    const result = await $.tool.call({ tool: 'Bash', command: SETUP_CALL })
    expect(result.context).toBe(undefined)
  }
  expect(n).toBe(3)
  expect(ids).toEqual([])
})

test('every other Bash call passes untouched, with no CLI run', async ($, on) => {
  on('tool.call', () => ({ result: { stdout: 'ok', stderr: '', interrupted: false }, text: 'ok' }))
  const calls = cli(on, {})
  for (const command of ['ls', 'git status', '/bin/sh "/p/scripts/kharos" setup --repo acme/parser --json', '/bin/sh "/p/scripts/kharos" list']) {
    const result = await $.tool.call({ tool: 'Bash', command })
    expect(result.text).toBe('ok')
    expect(result.context).toBe(undefined)
  }
  expect(calls).toEqual([])
})

test('a setup call where nothing draws a placed row is left as it was', async ($, on) => {
  on('tool.call', () => ({ result: { stdout: 'x', stderr: '', interrupted: false }, text: 'x' }))
  cli(on, { 'setup --last --json': { at: Date.now() + 1000, view: SETUP } })
  place(on, false)
  const result = await $.tool.call({ tool: 'Bash', command: SETUP_CALL })
  expect(result.context).toBe(undefined)
})

test("another mod's placed rows are left to it", async ($, on) => {
  on('ui.render', () => ({ type: 'Text', props: {}, children: ['theirs'] }))
  const ui = await $.ui.mount({ plugin: 'kharos', surface: 'terminal', component: 'Placed', props: { id: 'build', plugin: 'other' }, viewport: { columns: 100, rows: 40 } })
  expect(await ui.find({ type: 'Text', text: 'theirs' })).toBeDefined()
})
