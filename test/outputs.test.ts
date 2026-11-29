import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { COMMAND_FLAGS, launchOutputs, parseArgs, runHook } from '../src/cli.ts';
import { enqueue, readOutbox, type KharosEvent } from '../src/events.ts';
import { checkTarget, closeRemoteWorker, remoteWorker, statusLine, writeRemoteWorker, writeStatus } from '../src/outputs/firstmate.ts';
import { preToolUse } from '../src/hook.ts';
import { prepare } from '../src/launch.ts';
import { deliver, loadUndelivered, matches, MAX_ATTEMPTS, type SendCtx } from '../src/outputs/index.ts';
import { captured, HEADS_OK, response, sandbox, T0, writeConfig, type Sandbox } from './helpers.ts';

function event(over: Partial<KharosEvent> = {}): KharosEvent {
  return {
    schema: 'kharos.event.v1', id: 'k-0001:waiting_permission:1795632264', event: 'session.waiting_permission', class: 'needs_you', session: 'k-0001',
    title: 'fix the typo', state: 'waiting_permission', previous_state: 'running', since: '2026-11-25T18:40:00Z', at: '2026-11-25T18:44:10Z',
    url: 'https://claude.ai/code/session_01X', repo: 'example/demo', pr: null, branch: null, reason: 'permission request with no answer for 4 min', open_notice: null, ...over,
  };
}

function ctx(sb: Sandbox, over: Partial<SendCtx> = {}): SendCtx {
  return { paths: sb.paths, env: sb.env, now: T0, platform: 'aix', inHook: true, ...over };
}

/** A firstmate home with one task status file and a ledger script that records its call. */
function fmHome(sb: Sandbox, ledger = true): { home: string; status: string } {
  const home = path.join(sb.dir, 'fm');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.mkdirSync(path.join(home, 'bin'), { recursive: true });
  fs.mkdirSync(path.join(home, 'config'), { recursive: true });
  const status = path.join(home, 'state', 'task.status');
  fs.writeFileSync(status, '');
  if (ledger) fs.writeFileSync(path.join(home, 'config', 'fleet-ledger'), '');
  fs.writeFileSync(path.join(home, 'bin', 'fm-fleet-ledger.sh'), `#!/bin/sh\necho "$@" >> "${home}/ledger-calls"\nenv > "${home}/ledger-env"\n`, { mode: 0o755 });
  return { home, status };
}

test('outputs: event filters take classes, names, short names and *', () => {
  const ev = event();
  assert.ok(matches(['*'], ev));
  assert.ok(matches(['needs_you'], ev));
  assert.ok(matches(['session.waiting_permission'], ev));
  assert.ok(matches(['waiting_permission'], ev));
  assert.ok(!matches(['terminal', 'progress'], ev));
});

test('outputs: file and command receive each event once', async () => {
  const sb = sandbox();
  const script = path.join(sb.dir, 'receiver.sh');
  fs.writeFileSync(script, `#!/bin/sh\ncat >> "${sb.dir}/received.jsonl"\n`, { mode: 0o755 });
  writeConfig(sb, { outputs: [{ type: 'file', path: '{state}/out.jsonl' }, { type: 'command', argv: [script], events: ['needs_you'] }] });
  enqueue(sb.paths, [event(), event({ id: 'k-0001:opened:1', event: 'session.opened', class: 'progress' })]);
  const r = await deliver(ctx(sb));
  assert.deepEqual([r.sent, r.failed], [3, 0]);
  assert.equal(fs.readFileSync(path.join(sb.paths.state, 'out.jsonl'), 'utf8').trim().split('\n').length, 2);
  const got = fs.readFileSync(`${sb.dir}/received.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(got.map((e) => e.event), ['session.waiting_permission']);
  assert.equal(readOutbox(sb.paths).length, 0);
  assert.equal((await deliver(ctx(sb))).sent, 0);
});

test('outputs: a failing output is tried again, five times at most, and then shown', async () => {
  const sb = sandbox();
  writeConfig(sb, { outputs: [{ type: 'command', argv: ['/bin/sh', '-c', 'exit 3'] }, { type: 'file', path: '{state}/out.jsonl' }] });
  enqueue(sb.paths, [event()]);
  for (let i = 1; i < MAX_ATTEMPTS; i++) {
    const r = await deliver(ctx(sb));
    assert.equal(r.failed, 1);
    assert.equal(readOutbox(sb.paths).length, 1);
  }
  const last = await deliver(ctx(sb));
  assert.equal(last.gaveUp.length, 1);
  assert.match(last.gaveUp[0]!.error, /exited with 3/);
  assert.equal(readOutbox(sb.paths).length, 0);
  assert.equal(loadUndelivered(sb.paths).length, 1);
  // The file output got it on the first try, and only once.
  assert.equal(fs.readFileSync(path.join(sb.paths.state, 'out.jsonl'), 'utf8').trim().split('\n').length, 1);
});

test('outputs: a command that hangs is stopped at its deadline', async () => {
  const sb = sandbox();
  writeConfig(sb, { outputs: [{ type: 'command', argv: ['/bin/sleep', '5'], timeout_s: 1 }] });
  enqueue(sb.paths, [event()]);
  const started = Date.now();
  const r = await deliver(ctx(sb));
  assert.equal(r.failed, 1);
  assert.ok(Date.now() - started < 4000);
});

test('outputs: a delivery deadline cuts a hanging command short, counts no try, and keeps what was done', async () => {
  const sb = sandbox();
  writeConfig(sb, { outputs: [{ type: 'file', path: '{state}/out.jsonl', events: ['progress'] }, { type: 'command', argv: ['/bin/sleep', '30'], timeout_s: 60, events: ['needs_you'] }] });
  enqueue(sb.paths, [event({ id: 'k-0001:opened:1', event: 'session.opened', class: 'progress' }), event()]);
  const started = Date.now();
  const r = await deliver(ctx(sb, { deadline: Date.now() + 500 }));
  assert.ok(Date.now() - started < 3000);
  assert.deepEqual([r.sent, r.failed], [1, 0]);
  const left = readOutbox(sb.paths);
  assert.deepEqual(left.map((x) => [x.event.id, x.done, x.attempts]), [[event().id, [], {}]]);
});

test('outputs: a hook prints its answer first and keeps delivery inside its budget', async () => {
  const sb = sandbox();
  writeConfig(sb, { outputs: [{ type: 'command', argv: ['/bin/sleep', '30'], timeout_s: 60 }] });
  const id = prepare(sb.paths, { instruction: 'x', claude_session: 'claude-session-1', now: T0, env: sb.env, heads: () => HEADS_OK }).id;
  const pre = preToolUse(sb.ctx(T0), { hook_event_name: 'PreToolUse', session_id: 'claude-session-1', tool_name: 'RemoteTrigger', tool_input: { action: 'create', body: { kharos_launch: id } } });
  const input = {
    hook_event_name: 'PostToolUse', session_id: 'claude-session-1', tool_name: 'RemoteTrigger',
    tool_input: (pre?.hookSpecificOutput as any).updatedInput,
    tool_response: response(200, { outcome: 'CREATE_TRIGGER_OUTCOME_CREATED', trigger: { id: 'trig_01TESTROUTINEAAAAAAAAAAA' } }),
  };
  enqueue(sb.paths, [event({ session: id })]);
  const started = Date.now();
  const r = await captured(() => runHook('post-tool-use', { ...sb.ctx(T0), deliveryBudgetMs: 1000 }, () => JSON.stringify(input)));
  assert.ok(Date.now() - started < 4000);
  assert.equal(r.value, 0);
  assert.match(JSON.parse(r.stdout).hookSpecificOutput.updatedToolOutput.summary, /routine created/);
  assert.deepEqual(readOutbox(sb.paths).map((x) => [x.done, x.attempts]), [[[], {}]]);
});

test('outputs: an unreadable configuration keeps every event queued and says why', async () => {
  const sb = sandbox();
  fs.mkdirSync(path.dirname(sb.paths.config), { recursive: true });
  fs.writeFileSync(sb.paths.config, '{"version": 1, "outputs": [],}');
  enqueue(sb.paths, [event(), event({ id: 'k-0001:finished:1', event: 'session.finished', class: 'terminal' })]);
  const r = await deliver(ctx(sb));
  assert.match(r.configError ?? '', /invalid JSON/);
  assert.equal(readOutbox(sb.paths).length, 2);
});

test('outputs: a command does not receive the plugin options', async () => {
  const sb = sandbox();
  const dump = path.join(sb.dir, 'env.txt');
  writeConfig(sb, { outputs: [{ type: 'command', argv: ['/bin/sh', '-c', `env > "${dump}"`] }] });
  enqueue(sb.paths, [event()]);
  const env = { ...sb.env, CLAUDE_PLUGIN_OPTION_SLACK_WEBHOOK: 'https://hooks.slack.com/services/T0/B0/x', CLAUDE_PLUGIN_OPTION_OTHER: 'y' };
  assert.equal((await deliver(ctx(sb, { env }))).sent, 1);
  const got = fs.readFileSync(dump, 'utf8');
  assert.doesNotMatch(got, /CLAUDE_PLUGIN_OPTION_/);
  assert.match(got, new RegExp(`^KHAROS_HOME=${sb.env.KHAROS_HOME}$`, 'm'));
});

test('outputs: Slack posts to the webhook from the hook, and waits for a hook when the secret is not here', async () => {
  const sb = sandbox();
  writeConfig(sb, { outputs: [{ type: 'slack' }] });
  enqueue(sb.paths, [event()]);
  const posts: { url: string; body: string }[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    posts.push({ url, body: String(init.body) });
    return new Response('ok', { status: 200 });
  }) as unknown as typeof fetch;
  const outside = await deliver(ctx(sb, { inHook: false, fetch: fakeFetch }));
  assert.deepEqual([outside.sent, outside.failed, posts.length], [0, 0, 0]);
  assert.equal(readOutbox(sb.paths).length, 1);
  const env = { ...sb.env, CLAUDE_PLUGIN_OPTION_SLACK_WEBHOOK: 'https://hooks.slack.com/services/T0/B0/x' };
  const inside = await deliver(ctx(sb, { env, fetch: fakeFetch }));
  assert.equal(inside.sent, 1);
  assert.equal(posts[0]?.url, 'https://hooks.slack.com/services/T0/B0/x');
  assert.match(JSON.parse(posts[0]!.body).text, /kharos k-0001: waiting permission/);
  enqueue(sb.paths, [event({ id: 'other' })]);
  const bad = await deliver(ctx(sb, { env: { ...sb.env, CLAUDE_PLUGIN_OPTION_SLACK_WEBHOOK: 'https://example.com/x' }, fetch: fakeFetch }));
  assert.equal(bad.failed, 1);
});

test('outputs: the notification output fails cleanly where there is no notifier', async () => {
  const sb = sandbox();
  writeConfig(sb, { outputs: [{ type: 'notification' }] });
  enqueue(sb.paths, [event()]);
  assert.equal((await deliver(ctx(sb))).failed, 1);
});

test('firstmate: the verb map of the shared mode never writes done or failed', () => {
  const now = Date.parse('2026-11-25T18:44:10Z');
  const line = (over: Partial<KharosEvent>) => statusLine(event(over), 'shared', now, null);
  assert.equal(line({ event: 'session.opened', class: 'progress' }), 'working [at=1795632250]: kharos k-0001 cloud session opened (fix the typo) https://claude.ai/code/session_01X');
  assert.equal(line({}), 'blocked [key=kharos-k-0001] [at=1795632250]: kharos k-0001 waiting permission: permission request with no answer for 4 min https://claude.ai/code/session_01X');
  assert.match(line({ event: 'session.waiting_answer', question: 'Which title?' }) ?? '', /^needs-decision \[key=kharos-k-0001\] \[at=\d+\]: kharos k-0001 asks: Which title\?/);
  assert.match(line({ event: 'session.back', state: 'running' }) ?? '', /^resolved \[key=kharos-k-0001\] \[at=\d+\]: kharos k-0001 is back to running$/);
  assert.match(line({ event: 'session.finished', pr: 'https://github.com/example/demo/pull/4' }) ?? '', /^note \[at=\d+\]: kharos k-0001 finished PR https:\/\/github\.com\/example\/demo\/pull\/4$/);
  assert.match(line({ event: 'session.finished', open_notice: 'session.silent' }) ?? '', /^resolved \[key=kharos-k-0001\]/);
  assert.equal(line({ event: 'session.pr_opened', class: 'progress', pr: 'https://github.com/example/demo/pull/7' }), 'note [at=1795632250]: kharos k-0001 opened a pull request (fix the typo) PR https://github.com/example/demo/pull/7');
  for (const e of ['session.failed', 'session.ended_unmarked', 'session.silent', 'session.looping', 'session.usage_limit', 'session.invisible', 'session.quiet_unmarked', 'session.turn_error'] as const) {
    assert.match(line({ event: e }) ?? '', /^blocked \[key=kharos-k-0001\]/, e);
  }
  assert.equal(line({ event: 'session.end_asked', class: 'progress', reason: 'its turn closed without a declaration, on two reads: kharos asked it whether it finished' }), 'note [at=1795632250]: kharos k-0001 its turn closed without a declaration, on two reads: kharos asked it whether it finished https://claude.ai/code/session_01X');
});

test('firstmate: the dedicated mode writes done only with a session sheet', () => {
  const sheet = 'FIM faltou=nada: nothing ;; refiz=nada: nothing ;; esperei=ci: 5 min of checks';
  assert.match(statusLine(event({ event: 'session.finished', summary: 'fixed' }), 'dedicated', T0, sheet) ?? '', /^done \[at=\d+\]: kharos k-0001 finished: fixed no PR FIM faltou=nada/);
  assert.match(statusLine(event({ event: 'session.finished' }), 'dedicated', T0, null) ?? '', /^blocked \[key=kharos-k-0001\] .*finished without the session sheet/);
  assert.match(statusLine(event({ event: 'session.failed' }), 'dedicated', T0, null) ?? '', /^failed \[at=/);
  const long = `FIM faltou=brief: ${'a'.repeat(140)} ;; refiz=nada: ${'b'.repeat(140)} ;; esperei=ci: ${'c'.repeat(120)}`;
  assert.ok(long.length >= 450 && long.length <= 600);
  assert.ok((statusLine(event({ event: 'session.finished', summary: 'fixed' }), 'dedicated', T0, long) ?? '').endsWith(` ${long}`));
});

test('firstmate: a session closed after its pull request ended is a note in the shared mode, and needs a look in the dedicated one', () => {
  const pr = 'https://github.com/example/demo/pull/7';
  const reason = `closed because the pull request it opened, ${pr}, was merged, and it sits idle: its turn closed, with nothing left that could wake it`;
  const ev = (over: Partial<KharosEvent>) => event({ event: 'session.auto_closed', class: 'terminal', pr, pr_state: 'merged', reason, ...over });
  assert.equal(statusLine(ev({}), 'shared', T0, null), `note [at=${Math.floor(T0 / 1000)}]: kharos k-0001 ${reason} PR ${pr}`);
  assert.match(statusLine(ev({ open_notice: 'session.quiet_unmarked' }), 'shared', T0, null) ?? '', /^resolved \[key=kharos-k-0001\] /);
  assert.match(statusLine(ev({}), 'dedicated', T0, null) ?? '', /^blocked \[key=kharos-k-0001\] .*it gave no end mark, so there is no session sheet PR https:/);
  assert.match(statusLine(ev({ pr_state: 'closed' }), 'dedicated', T0, null) ?? '', /^failed \[at=/);
});

test('firstmate: writes one line to the given file only, calls the ledger, and refuses other paths', () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb);
  writeStatus({ status_file: status, home, mode: 'shared' }, event(), T0, null, { ...sb.env, CLAUDE_PLUGIN_OPTION_SLACK_WEBHOOK: 'https://hooks.slack.com/services/T0/B0/x' });
  assert.equal(fs.readFileSync(status, 'utf8').trim().split('\n').length, 1);
  assert.match(fs.readFileSync(path.join(home, 'ledger-calls'), 'utf8'), /^appended .*\/config .*\/state\/task\.status$/m);
  const ledgerEnv = fs.readFileSync(path.join(home, 'ledger-env'), 'utf8');
  assert.doesNotMatch(ledgerEnv, /CLAUDE_PLUGIN_OPTION_/);
  assert.match(ledgerEnv, new RegExp(`^KHAROS_HOME=${sb.env.KHAROS_HOME}$`, 'm'));
  assert.match(checkTarget({ status_file: path.join(home, 'state', 'missing.status'), home, mode: 'shared' }) ?? '', /never creates/);
  fs.writeFileSync(path.join(home, 'backlog.md'), '');
  assert.match(checkTarget({ status_file: path.join(home, 'backlog.md'), home, mode: 'shared' }) ?? '', /<home>\/state\/<task>\.status/);
  assert.deepEqual(fs.readdirSync(path.join(home, 'state')), ['task.status']);
});

test('firstmate: a launch takes the adapter as an extra output, and dedicated asks for the sheet', () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb, false);
  const shared = launchOutputs(parseArgs(['--output', 'firstmate', '--status-file', status, '--firstmate-home', home], COMMAND_FLAGS.prepare!, 'prepare'));
  assert.equal(shared.outputs[0]?.type, 'firstmate');
  assert.deepEqual(shared.footer, []);
  const dedicated = launchOutputs(parseArgs(['--output', 'firstmate', '--status-file', status, '--firstmate-home', home, '--firstmate-mode', 'dedicated'], COMMAND_FLAGS.prepare!, 'prepare'));
  assert.match(dedicated.footer[0] ?? '', /"sheet"/);
  assert.throws(() => launchOutputs(parseArgs(['--output', 'firstmate', '--status-file', path.join(home, 'nope.status'), '--firstmate-home', home], COMMAND_FLAGS.prepare!, 'prepare')), /never creates/);
  assert.throws(() => launchOutputs(parseArgs(['--output', 'slack'], COMMAND_FLAGS.prepare!, 'prepare')), /only "firstmate"/);
});

test('firstmate: the extra output of a launch receives that launch\'s events', async () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb, false);
  writeConfig(sb);
  const { prepare } = await import('../src/launch.ts');
  const { HEADS_OK } = await import('./helpers.ts');
  const extra = launchOutputs(parseArgs(['--output', 'firstmate', '--status-file', status, '--firstmate-home', home], COMMAND_FLAGS.prepare!, 'prepare'));
  const s = prepare(sb.paths, { instruction: 'x', claude_session: null, now: T0, env: sb.env, heads: () => HEADS_OK, extra_outputs: extra.outputs });
  enqueue(sb.paths, [event({ session: s.id, event: 'session.opened', class: 'progress' }), event({ session: 'k-0099', id: 'other' })]);
  const r = await deliver(ctx(sb));
  assert.equal(r.sent, 2);
  assert.match(fs.readFileSync(status, 'utf8'), /^working \[at=\d+\]: kharos k-0001 cloud session opened/);
  assert.deepEqual(remoteLines(home).map((l) => [l.id, l.state]), [['k-0001', 'working']]);
});

function remoteLines(home: string): Record<string, unknown>[] {
  return fs.readFileSync(path.join(home, 'state', 'task.remote.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
}

test('firstmate: every event but a queued launch maps to a remote worker state', () => {
  const states: [KharosEvent['event'], KharosEvent['class'], string | null][] = [
    ['session.opened', 'progress', 'working'],
    ['session.back', 'progress', 'working'],
    ['session.end_asked', 'progress', 'working'],
    ['session.pr_opened', 'progress', 'working'],
    ['session.queued', 'progress', null],
    ...(['waiting_answer', 'waiting_permission', 'silent', 'looping', 'usage_limit', 'invisible', 'quiet_unmarked', 'turn_error', 'provisioning_slow', 'unfollowed', 'not_fired'] as const)
      .map((k): [KharosEvent['event'], KharosEvent['class'], string] => [`session.${k}`, 'needs_you', 'waiting_on_you']),
    ['session.finished', 'terminal', 'done'],
    ['session.auto_closed', 'terminal', 'done'],
    ['session.failed', 'terminal', 'failed'],
    ['session.ended_unmarked', 'terminal', 'failed'],
  ];
  for (const [name, cls, want] of states) assert.equal(remoteWorker(event({ event: name, class: cls }))?.state ?? null, want, name);
  const pr = 'https://github.com/example/demo/pull/7';
  assert.deepEqual(remoteWorker(event({ account: 'work', pr })), {
    v: 1, id: 'k-0001', title: 'fix the typo', state: 'waiting_on_you', url: 'https://claude.ai/code/session_01X', account: 'work', pr, updated_at: '2026-11-25T18:44:10Z', source: 'kharos',
  });
  const bare = remoteWorker(event({ url: null, pr: '#7' }));
  assert.deepEqual([bare?.url, bare?.account, bare?.pr], [null, null, null]);
});

test('firstmate: the remote worker file is created, appended to, and never takes an older snapshot over a newer one', () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb, false);
  const t = { status_file: status, home, mode: 'shared' } as const;
  const file = path.join(home, 'state', 'task.remote.jsonl');
  writeRemoteWorker(t, event({ event: 'session.queued', class: 'progress' }), null);
  assert.ok(!fs.existsSync(file));
  writeRemoteWorker(t, event(), null);
  fs.appendFileSync(file, '{"cut');
  writeRemoteWorker(t, event({ event: 'session.finished', class: 'terminal', at: '2026-11-25T19:00:00Z' }), null);
  writeRemoteWorker(t, event({ event: 'session.back', class: 'progress', at: '2026-11-25T18:50:00Z' }), null);
  writeRemoteWorker(t, event({ session: 'k-0002', event: 'session.opened', class: 'progress' }), null);
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
  assert.equal(lines[1], '{"cut');
  assert.deepEqual(lines.filter((_, i) => i !== 1).map((l) => JSON.parse(l)).map((w) => [w.id, w.state]), [['k-0001', 'waiting_on_you'], ['k-0001', 'done'], ['k-0002', 'working']]);
  assert.equal(fs.readFileSync(status, 'utf8'), '');
});

test('firstmate: the remote worker file follows the path rules of the status file', () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb, false);
  const t = { status_file: status, home, mode: 'shared' } as const;
  fs.writeFileSync(path.join(home, 'other.status'), '');
  assert.throws(() => writeRemoteWorker({ ...t, status_file: path.join(home, 'other.status') }, event(), null), /<home>\/state\/<task>\.status/);
  assert.throws(() => writeRemoteWorker({ ...t, status_file: path.join(home, 'state', 'missing.status') }, event(), null), /never creates/);
  assert.deepEqual(fs.readdirSync(path.join(home, 'state')), ['task.status']);
  assert.ok(!fs.existsSync(path.join(home, 'other.remote.jsonl')));
  const file = path.join(home, 'state', 'task.remote.jsonl');
  const outside = path.join(sb.dir, 'outside.jsonl');
  for (const exists of [false, true]) {
    if (exists) fs.writeFileSync(outside, '');
    fs.symlinkSync(outside, file);
    assert.throws(() => writeRemoteWorker(t, event(), null), /not a link/);
    assert.equal(fs.existsSync(outside) ? fs.readFileSync(outside, 'utf8') : '', '');
    assert.equal(fs.existsSync(outside), exists);
    fs.unlinkSync(file);
  }
  fs.mkdirSync(file);
  assert.throws(() => writeRemoteWorker(t, event(), null), /not a link/);
});

test('firstmate: a refused remote worker file does not repeat or hold back the status line', async () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb, false);
  writeConfig(sb, { outputs: [{ type: 'firstmate', status_file: status, home, mode: 'shared' }] });
  fs.mkdirSync(path.join(home, 'state', 'task.remote.jsonl'));
  enqueue(sb.paths, [event()]);
  for (let i = 0; i < MAX_ATTEMPTS; i++) await deliver(ctx(sb));
  assert.equal(fs.readFileSync(status, 'utf8').trim().split('\n').length, 1);
  assert.deepEqual(loadUndelivered(sb.paths).map((f) => f.target), ['config:0:firstmate:remote']);
});

test('firstmate: /kharos:close marks a session done in the remote worker file only after it wrote a line there', async () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb, false);
  writeConfig(sb);
  const { close } = await import('../src/commands.ts');
  const extra = launchOutputs(parseArgs(['--output', 'firstmate', '--status-file', status, '--firstmate-home', home], COMMAND_FLAGS.prepare!, 'prepare'));
  const launch = () => prepare(sb.paths, { instruction: 'x', claude_session: null, now: T0, env: sb.env, heads: () => HEADS_OK, extra_outputs: extra.outputs });
  const waiting = launch();
  const silent = launch();
  const file = path.join(home, 'state', 'task.remote.jsonl');
  close(sb.paths, silent.id, T0 + 1000, null);
  assert.ok(!fs.existsSync(file));
  enqueue(sb.paths, [event({ session: waiting.id, event: 'session.waiting_answer', class: 'needs_you', at: new Date(T0 + 500).toISOString() })]);
  await deliver(ctx(sb));
  const statusBefore = fs.readFileSync(status, 'utf8');
  close(sb.paths, waiting.id, T0 + 2000, null);
  close(sb.paths, waiting.id, T0 + 3000, null);
  assert.deepEqual(remoteLines(home).map((l) => [l.id, l.state, l.updated_at]), [
    [waiting.id, 'waiting_on_you', new Date(T0 + 500).toISOString()],
    [waiting.id, 'done', new Date(T0 + 2000).toISOString()],
  ]);
  assert.equal(fs.readFileSync(status, 'utf8'), statusBefore);
  enqueue(sb.paths, [event({ session: waiting.id, event: 'session.back', class: 'progress', id: 'late', at: new Date(T0 + 1500).toISOString() })]);
  await deliver(ctx(sb));
  assert.equal(remoteLines(home).at(-1)?.state, 'done');
});

test('firstmate: /kharos:close leaves a finished or failed record as it is', () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb, false);
  const t = { status_file: status, home, mode: 'shared' } as const;
  writeRemoteWorker(t, event({ event: 'session.failed', class: 'terminal' }), null);
  const s = { id: 'k-0001', title: 'fix the typo', url: null, account: 'work', result: { pr: null }, prs_opened: [], last_notice: null } as unknown as Parameters<typeof closeRemoteWorker>[1];
  closeRemoteWorker(t, s, Date.parse('2026-11-26T00:00:00Z'));
  assert.deepEqual(remoteLines(home).map((l) => l.state), ['failed']);
});

test('firstmate: an event delivered after /kharos:close writes only an end', async () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb, false);
  writeConfig(sb);
  const { close } = await import('../src/commands.ts');
  const { updateRegistry } = await import('../src/registry.ts');
  const extra = launchOutputs(parseArgs(['--output', 'firstmate', '--status-file', status, '--firstmate-home', home], COMMAND_FLAGS.prepare!, 'prepare'));
  const launch = () => prepare(sb.paths, { instruction: 'x', claude_session: null, now: T0, env: sb.env, heads: () => HEADS_OK, extra_outputs: extra.outputs });
  const opened = launch();
  const failed = launch();
  const at = new Date(T0 + 500).toISOString();
  updateRegistry(sb.paths, (reg) => {
    reg.sessions[failed.id]!.last_notice = { event: 'session.failed', at };
  });
  enqueue(sb.paths, [
    event({ session: opened.id, event: 'session.opened', class: 'progress', id: 'a', at }),
    event({ session: failed.id, event: 'session.failed', class: 'terminal', id: 'b', at }),
  ]);
  close(sb.paths, opened.id, T0 + 1000, null);
  close(sb.paths, failed.id, T0 + 1000, null);
  await deliver(ctx(sb));
  assert.deepEqual(remoteLines(home).map((l) => [l.id, l.state]), [[failed.id, 'failed']]);
});

test('firstmate: /kharos:close says when the configured outputs cannot be read', async () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb, false);
  writeConfig(sb, { outputs: [{ type: 'firstmate', status_file: status, home, mode: 'shared' }] });
  const { close } = await import('../src/commands.ts');
  const s = prepare(sb.paths, { instruction: 'x', claude_session: null, now: T0, env: sb.env, heads: () => HEADS_OK });
  enqueue(sb.paths, [event({ session: s.id, event: 'session.opened', class: 'progress', at: new Date(T0 + 500).toISOString() })]);
  await deliver(ctx(sb));
  fs.writeFileSync(sb.paths.config, '{');
  assert.match(close(sb.paths, s.id, T0 + 1000, null), /record could not be marked done: the configured outputs could not be read/);
  assert.deepEqual(remoteLines(home).map((l) => l.state), ['working']);
});

test('firstmate: /kharos:close writes the end an end event never wrote, keeping a failure failed', async () => {
  const sb = sandbox();
  const { home, status } = fmHome(sb, false);
  writeConfig(sb, { outputs: [{ type: 'firstmate', status_file: status, home, mode: 'shared', events: ['needs_you'] }] });
  const { close } = await import('../src/commands.ts');
  const { updateRegistry } = await import('../src/registry.ts');
  const launch = () => prepare(sb.paths, { instruction: 'x', claude_session: null, now: T0, env: sb.env, heads: () => HEADS_OK });
  const filtered = launch();
  const lost = launch();
  const at = new Date(T0 + 500).toISOString();
  enqueue(sb.paths, [
    event({ session: filtered.id, event: 'session.waiting_answer', class: 'needs_you', id: 'a', at }),
    event({ session: lost.id, event: 'session.waiting_answer', class: 'needs_you', id: 'b', at }),
    event({ session: filtered.id, event: 'session.finished', class: 'terminal', id: 'c', at: new Date(T0 + 600).toISOString() }),
  ]);
  await deliver(ctx(sb));
  updateRegistry(sb.paths, (reg) => {
    reg.sessions[filtered.id]!.last_notice = { event: 'session.finished', at };
    reg.sessions[lost.id]!.last_notice = { event: 'session.failed', at };
  });
  close(sb.paths, filtered.id, T0 + 1000, null);
  close(sb.paths, lost.id, T0 + 1000, null);
  const last = new Map(remoteLines(home).map((l) => [l.id, l.state]));
  assert.deepEqual([last.get(filtered.id), last.get(lost.id)], ['done', 'failed']);
});
