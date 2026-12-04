import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { readAuthStatus } from '../src/account.ts';
import { main } from '../src/cli.ts';
import { close, list, nextCall, queueLines, resume, show } from '../src/commands.ts';
import { formatChecks, runDoctor, type DoctorDeps } from '../src/doctor.ts';
import { readOutbox } from '../src/events.ts';
import type { Spawner } from '../src/follow.ts';
import { permissionDenied, postToolUse, preToolUse, type HookInput } from '../src/hook.ts';
import { LaunchError, prepare } from '../src/launch.ts';
import { dispatchQueued, headlessFire, kickQueue, RETRY_AFTER_MS, type Fire } from '../src/queue.ts';
import { activeCount, loadRegistry, MAX_FIRE_TRIES, updateRegistry } from '../src/registry.ts';
import { recordAccess } from '../src/repo.ts';
import { captured, HEADS_OK, response, sandbox, T0, writeConfig, type Sandbox, WIDE } from './helpers.ts';

const MIN = 60_000;
/** The account that queued the launches: the one the sandbox is logged in with. */
const ACCOUNT = () => readAuthStatus(sandbox().env)?.account ?? null;

function h(ti: Record<string, unknown>, tool_response?: unknown, session = 'person'): HookInput {
  return { hook_event_name: tool_response === undefined ? 'PreToolUse' : 'PostToolUse', session_id: session, tool_name: 'RemoteTrigger', tool_input: ti, tool_response };
}

function launchOpts(sb: Sandbox, extra: Record<string, unknown> = {}) {
  return { instruction: 'Fix the typo.', claude_session: 'person', now: T0, env: sb.env, heads: () => HEADS_OK, ...extra };
}

/** Fires a prepared launch through the hooks, as /kharos:run does, and returns its trigger id. */
function fireByHand(sb: Sandbox, id: string, n: number, now = T0): string {
  const trig = `trig_${String(n).padStart(4, '0')}`;
  const pre = preToolUse(sb.ctx(now), h({ action: 'create', body: { kharos_launch: id } }));
  postToolUse(sb.ctx(now), h((pre?.hookSpecificOutput as any).updatedInput, response(200, { trigger: { id: trig } })));
  preToolUse(sb.ctx(now), h({ action: 'run', trigger_id: trig }));
  postToolUse(sb.ctx(now), h({ action: 'run', trigger_id: trig }, response(200, { session_id: `cse_01OPENSESSION${String(n).padStart(4, '0')}AAAAAAAA` })));
  return trig;
}

/** One slot, taken by an open session: the next launch with --queue waits. */
function full(sb: Sandbox): { open: string; queued: string } {
  writeConfig(sb, { watch: { max_open: 1 } });
  const open = prepare(sb.paths, launchOpts(sb)).id;
  fireByHand(sb, open, 1);
  const queued = prepare(sb.paths, launchOpts(sb, { queue: true, now: T0 + MIN })).id;
  return { open, queued };
}

/** Ends a session the way a read does. */
function finish(sb: Sandbox, id: string): void {
  updateRegistry(sb.paths, (reg) => {
    reg.sessions[id]!.state = 'finished';
  });
}

/** A fire that makes the calls a headless Claude Code would, through the hooks; `runs` sends run that many times. */
function hookFire(sb: Sandbox, runs = 1, calls: string[] = []): Fire {
  let n = 100;
  return async (_paths, id) => {
    calls.push(id);
    const trig = `trig_q${n++}`;
    const pre = preToolUse(sb.ctx(T0), h({ action: 'create', body: { kharos_launch: id } }, undefined, 'fire'));
    if ((pre?.hookSpecificOutput as any)?.permissionDecision !== 'allow') return { ok: false, error: 'create denied', said: null, denied: [] };
    postToolUse(sb.ctx(T0), h((pre?.hookSpecificOutput as any).updatedInput, response(200, { trigger: { id: trig } }), 'fire'));
    for (let i = 0; i < runs; i++) {
      const gate = preToolUse(sb.ctx(T0), h({ action: 'run', trigger_id: trig }, undefined, 'fire'));
      if ((gate?.hookSpecificOutput as any)?.permissionDecision === 'deny') continue;
      postToolUse(sb.ctx(T0), h({ action: 'run', trigger_id: trig }, response(200, { session_id: `cse_01QUEUEDSESSION${n}AAAAAAAA` }), 'fire'));
    }
    return { ok: true, error: null, said: null, denied: [] };
  };
}

/**
 * A fire whose model makes only the call its user message names, and takes the next step a tool answer
 * names for data: a fresh headless Claude Code did that after the create, so the run never came.
 */
function oneCallFire(sb: Sandbox, calls: string[] = []): Fire {
  let n = 200;
  return async (_paths, id) => {
    const s = loadRegistry(sb.paths).sessions[id]!;
    calls.push(`${id} ${nextCall(s).match(/action "(\w+)"/)?.[1]}`);
    if (s.step === 'prepared') {
      const pre = preToolUse(sb.ctx(T0), h({ action: 'create', body: { kharos_launch: id } }, undefined, 'fire'));
      postToolUse(sb.ctx(T0), h((pre?.hookSpecificOutput as any).updatedInput, response(200, { trigger: { id: `trig_q${n++}` } }), 'fire'));
    } else if (s.step === 'routine_created') {
      preToolUse(sb.ctx(T0), h({ action: 'run', trigger_id: s.trigger_id }, undefined, 'fire'));
      postToolUse(sb.ctx(T0), h({ action: 'run', trigger_id: s.trigger_id }, response(200, { session_id: `cse_01QUEUEDSESSION${n++}AAAAAAAA` }), 'fire'));
    }
    return { ok: true, error: null, said: 'Done.', denied: [] };
  };
}

const noDeliver = async () => ({ sent: 0, failed: 0, gaveUp: [], skipped: false, configError: null });

test('queue: with every slot taken, --queue records the launch as queued, and a launch without it is refused', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  const s = loadRegistry(sb.paths).sessions[queued]!;
  assert.equal(s.step, 'queued');
  assert.equal(s.queue?.tries, 0);
  assert.equal(activeCount(loadRegistry(sb.paths)), 1, 'a queued launch holds no slot');
  assert.ok(fs.existsSync(path.join(sb.paths.bodies, `${queued}.json`)), 'its body is stored, as for any launch');
  const ev = readOutbox(sb.paths).map((x) => x.event).find((e) => e.event === 'session.queued');
  assert.equal(ev?.class, 'progress');
  assert.equal(ev?.session, queued);

  // Without --queue: refused, and the refusal says --queue exists; a queued launch is ahead of any new one.
  assert.throws(() => prepare(sb.paths, launchOpts(sb)), (err: unknown) => err instanceof LaunchError && /--queue/.test(err.message) && new RegExp(`queued launch\\(es\\) wait for a slot before any new one: ${queued}`).test(err.message));
  finish(sb, open);
  assert.throws(() => prepare(sb.paths, launchOpts(sb)), LaunchError, 'the free slot is the queued launch\'s');

  assert.match(list(sb.paths, { all: false, now: T0 + 3 * MIN }, WIDE), new RegExp(`^  ${queued}  queued `, 'm'));
  assert.match(queueLines(sb.paths, T0 + 3 * MIN)[0]!, new RegExp(`^queue: ${queued} \\(1st in line, queued 2 min ago\\)\\. Each fires by itself when a slot frees, a paid action with nobody present; /kharos:close <id> cancels one\\.$`));
  assert.match(show(sb.paths, queued), new RegExp(`^${queued} queued `));
  // Nobody creates it by hand while it waits.
  const pre = preToolUse(sb.ctx(T0), h({ action: 'create', body: { kharos_launch: queued } }));
  assert.equal((pre?.hookSpecificOutput as any).permissionDecision, 'deny');
  assert.match((pre?.hookSpecificOutput as any).permissionDecisionReason, /is queued for a free slot/);
});

test('queue: prepare --queue says it is queued and that nothing is to be called now', async () => {
  const sb = sandbox();
  writeConfig(sb, { watch: { max_open: 1 } });
  recordAccess(sb.paths, 'https://github.com/example/demo', 'ok', null, T0);
  fireByHand(sb, prepare(sb.paths, launchOpts(sb)).id, 1);
  const r = await captured(() => main(['prepare', '--queue', '--session', 'person'], sb.env, () => 'Fix the other typo.'));
  assert.equal(r.value, 0);
  assert.match(r.stdout, /^k-0002 queued: every watch\.max_open slot is taken\. It fires by itself when one frees: kharos then creates and runs it from a headless Claude Code in auto mode, a paid action with nobody present/);
  assert.match(r.stdout, /Do not call RemoteTrigger for it now\./);
  // With a free slot, --queue launches as usual.
  writeConfig(sb, { watch: { max_open: 5 } });
  const free = await captured(() => main(['prepare', '--queue', '--session', 'person'], sb.env, () => 'One more.'));
  assert.match(free.stdout, /^k-0003 prepared: /);
});

test('queue: refused when the organization disabled auto mode, since nobody could approve the fire', () => {
  const sb = sandbox();
  writeConfig(sb, { watch: { max_open: 1 } });
  fireByHand(sb, prepare(sb.paths, launchOpts(sb)).id, 1);
  fs.mkdirSync(path.join(sb.dir, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(sb.dir, '.claude', 'remote-settings.json'), JSON.stringify({ permissions: { disableAutoMode: 'disable' } }));
  assert.throws(() => prepare(sb.paths, launchOpts(sb, { queue: true })), /turn auto mode off \(permissions\.disableAutoMode\): a queued launch is fired in auto mode/);
});

test('queue: when a slot frees, the dispatcher fires the oldest queued launch once and starts its follower', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  const second = prepare(sb.paths, launchOpts(sb, { queue: true, now: T0 + 2 * MIN })).id;
  const spawned: string[][] = [];
  const spawner: Spawner = (args) => (spawned.push(args), process.pid);
  const calls: string[] = [];

  // No free slot: nothing to fire, and no dispatcher starts.
  assert.deepEqual(await dispatchQueued(sb.paths, { env: sb.env, fire: hookFire(sb, 1, calls), spawner, account: ACCOUNT, deliver: noDeliver }), []);
  assert.equal(kickQueue(sb.paths, T0 + 3 * MIN, sb.env, spawner), null);
  assert.equal(calls.length, 0);

  finish(sb, open);
  // The slot frees: a hook or a command starts the dispatcher, once.
  assert.equal(kickQueue(sb.paths, T0 + 3 * MIN, sb.env, spawner), process.pid);
  assert.deepEqual(spawned, [['dispatch']]);
  assert.equal(kickQueue(sb.paths, T0 + 3 * MIN, sb.env, spawner), null, 'a dispatcher runs already');
  assert.equal(kickQueue(sb.paths, T0 + 3 * MIN, { ...sb.env, KHAROS_ROLE: 'fire' }, spawner), null);
  fs.rmSync(path.join(sb.paths.state, 'dispatch.json'));

  // The fire sends run twice: the hook allows one, so one session starts.
  const lines = await dispatchQueued(sb.paths, { env: sb.env, fire: hookFire(sb, 2, calls), spawner, account: ACCOUNT, deliver: noDeliver });
  assert.deepEqual(calls, [queued], 'the oldest first, and only as many as there are free slots');
  const s = loadRegistry(sb.paths).sessions[queued]!;
  assert.equal(s.step, 'open');
  assert.equal(s.queue?.tries, 1);
  assert.ok(s.queue?.fired_by_queue_at);
  assert.equal(lines[0], `${queued}: fired`);
  assert.match(lines[1]!, new RegExp(`^started a follower process for ${queued}`));
  assert.deepEqual(spawned.at(-1), ['follow', queued]);
  assert.equal(readOutbox(sb.paths).filter((x) => x.event.event === 'session.opened' && x.event.session === queued).length, 1);
  assert.equal(loadRegistry(sb.paths).sessions[second]?.step, 'queued', 'the next one waits for the next slot');
  assert.equal(fs.existsSync(path.join(sb.paths.state, 'dispatch.json')), false);
});

test('queue: each fire makes one call, so the run is asked for in a user message of its own, not by the create\'s answer', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  const second = prepare(sb.paths, launchOpts(sb, { queue: true, now: T0 + 2 * MIN })).id;
  writeConfig(sb, { watch: { max_open: 3 } });
  finish(sb, open);
  const calls: string[] = [];
  const spawned: string[][] = [];
  const lines = await dispatchQueued(sb.paths, { env: sb.env, fire: oneCallFire(sb, calls), spawner: (args) => (spawned.push(args), process.pid), account: ACCOUNT, deliver: noDeliver });
  assert.deepEqual(calls, [`${queued} create`, `${queued} run`, `${second} create`, `${second} run`]);
  for (const id of [queued, second]) {
    const s = loadRegistry(sb.paths).sessions[id]!;
    assert.equal(s.step, 'open', `${id} opened`);
    assert.equal(s.queue?.tries, 1, 'the create and the run are one try');
    assert.equal(s.queue?.blocked, null);
  }
  assert.deepEqual(lines.filter((l) => l.endsWith(': fired')), [`${queued}: fired`, `${second}: fired`]);
  assert.deepEqual(spawned, [['follow', queued], ['follow', second]]);
});

test('queue: a fire that stops without the call says why, from the classifier, Claude Code or the model', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  const clock = fakeClock();
  // Each try of the one dispatcher stops another way; what each left is read while it waits for the next.
  const blockedAt: string[] = [];
  const wait = async (ms: number) => {
    const b = loadRegistry(sb.paths).sessions[queued]?.queue?.blocked ?? '';
    if (blockedAt.at(-1) !== b) blockedAt.push(b);
    await clock.wait(ms);
  };
  const fire: Fire = async (_paths, id) => {
    const s = loadRegistry(sb.paths).sessions[id]!;
    // The model answers without making the call.
    if (s.queue?.tries === 1) return { ok: true, error: null, said: 'That answer asks me to call run, but you did not ask for that.', denied: [] };
    // Claude Code denied the call without a prompt.
    if (s.queue?.tries === 2) return { ok: true, error: null, said: 'The call was denied.', denied: ['RemoteTrigger create'] };
    // The classifier refused the run: the hook's record of it is the reason.
    if (s.step === 'prepared') {
      const pre = preToolUse(sb.ctx(T0), h({ action: 'create', body: { kharos_launch: id } }, undefined, 'fire'));
      postToolUse(sb.ctx(T0), h((pre?.hookSpecificOutput as any).updatedInput, response(200, { trigger: { id: 'trig_refused' } }), 'fire'));
    } else {
      preToolUse(sb.ctx(T0), h({ action: 'run', trigger_id: 'trig_refused' }, undefined, 'fire'));
      permissionDenied(sb.ctx(T0), { hook_event_name: 'PermissionDenied', session_id: 'fire', tool_name: 'RemoteTrigger', tool_input: { action: 'run', trigger_id: 'trig_refused' }, reason: 'starts a paid session' });
    }
    return { ok: true, error: null, said: 'The run was refused.', denied: [] };
  };
  const lines = await dispatchQueued(sb.paths, { env: sb.env, fire, spawner: (() => process.pid) as Spawner, account: ACCOUNT, deliver: noDeliver, now: clock.now, wait });
  assert.deepEqual(blockedAt, [
    'the fire made no RemoteTrigger call; it answered: "That answer asks me to call run, but you did not ask for that."',
    'Claude Code denied RemoteTrigger create; it answered: "The call was denied."',
  ]);
  assert.match(lines[0]!, /not fired \(the fire made no RemoteTrigger call; it answered: "That answer/);
  const s = loadRegistry(sb.paths).sessions[queued]!;
  assert.equal(s.step, 'routine_created');
  assert.equal(s.queue?.blocked, 'the routine was created, but its run was not approved or did not go through (the auto mode classifier refused the run (starts a paid session))');
});

test('queue: only the account that queued a launch fires it', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  const calls: string[] = [];
  const opts = { env: sb.env, fire: hookFire(sb, 1, calls), spawner: (() => process.pid) as Spawner, account: () => 'another', deliver: noDeliver };
  await dispatchQueued(sb.paths, opts);
  await dispatchQueued(sb.paths, { ...opts, now: () => Date.now() + RETRY_AFTER_MS + 1000 });
  assert.equal(calls.length, 0);
  const s = loadRegistry(sb.paths).sessions[queued]!;
  assert.equal(s.step, 'queued');
  assert.match(s.queue?.blocked ?? '', /not the one that queued it/);
  const notFired = readOutbox(sb.paths).filter((x) => x.event.event === 'session.not_fired');
  assert.equal(notFired.length, 1, 'said once, not at every try');
  assert.equal(notFired[0]?.event.class, 'needs_you');
});

test('queue: a fire that does not go through is tried again later, then left to the person', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  const clock = fakeClock();
  const start = clock.t;
  const failing: Fire = async () => ({ ok: false, error: 'claude -p exited 1', said: null, denied: [] });
  const firedAt: number[] = [];
  const fire: Fire = async (...a) => (firedAt.push(clock.t), failing(...a));
  const wait = async (ms: number) => {
    // While the dispatcher waits for the retry time, a hook starts no second one.
    assert.equal(kickQueue(sb.paths, clock.t, sb.env, () => process.pid), null);
    await clock.wait(ms);
  };
  const lines = await dispatchQueued(sb.paths, { env: sb.env, fire, spawner: (() => process.pid) as Spawner, account: ACCOUNT, deliver: noDeliver, now: clock.now, wait });
  assert.deepEqual(firedAt.map((x) => Math.round((x - start) / RETRY_AFTER_MS)), [0, 1, 2], 'one dispatcher, a try every ten minutes');
  assert.ok(clock.waits.every((ms) => ms <= 30_000), 'it reads the registry at least every 30 seconds while it waits');
  assert.match(lines.find((l) => l.startsWith(`${queued}: not fired`)) ?? '', /; left in the queue, tried again at \d{4}-\d\d-\d\dT/);
  assert.match(lines.at(-1) ?? '', new RegExp(`^${queued}: not fired \\(claude -p exited 1\\); left to the person after ${MAX_FIRE_TRIES} tries$`));
  const t = clock.t;
  const s = loadRegistry(sb.paths).sessions[queued]!;
  assert.equal(s.step, 'queued');
  assert.equal(s.queue?.tries, MAX_FIRE_TRIES);
  assert.equal(s.queue?.next_try_at, null);
  assert.equal(kickQueue(sb.paths, t, sb.env, () => process.pid), null, 'no more fires by itself');
  const ev = readOutbox(sb.paths).filter((x) => x.event.event === 'session.not_fired').at(-1)?.event;
  assert.match(ev?.reason ?? '', new RegExp(`not fired after ${MAX_FIRE_TRIES} tries .*claude -p exited 1.*/kharos:run --resume ${queued}`));
  assert.match(queueLines(sb.paths, t)[0]!, /not fired: claude -p exited 1/);
  const checks = runDoctor(sb.paths, { now: t, env: sb.env }, doctorDeps);
  assert.equal(checks.find((c) => c.name === 'queue')?.level, 'warn');
  assert.match(formatChecks(checks, { look: WIDE }), /queue/);
  // With the person present, resume takes the free slot.
  assert.match(resume(sb.paths, queued), /a slot is free\. Call RemoteTrigger with action "create"/);
  assert.equal(loadRegistry(sb.paths).sessions[queued]?.step, 'prepared');
});

test('queue: resume keeps a launch queued while no slot is free, and close cancels it', () => {
  const sb = sandbox();
  const { queued } = full(sb);
  assert.match(resume(sb.paths, queued), new RegExp(`^${queued} is still queued \\(1 in line\\)`));
  assert.equal(loadRegistry(sb.paths).sessions[queued]?.step, 'queued');
  assert.match(close(sb.paths, queued, T0 + 5 * MIN), /was queued, and is cancelled: no routine was created and nothing was spent/);
  assert.equal(loadRegistry(sb.paths).sessions[queued]?.step, 'closed');
  assert.deepEqual(queueLines(sb.paths, T0 + 5 * MIN), []);
});

test('queue: a launch the person resumes is theirs: the dispatcher neither fires nor retries it', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  assert.match(resume(sb.paths, queued), /a slot is free\. Call RemoteTrigger with action "create"/);
  const pre = preToolUse(sb.ctx(T0), h({ action: 'create', body: { kharos_launch: queued } }));
  postToolUse(sb.ctx(T0), h((pre?.hookSpecificOutput as any).updatedInput, response(200, { trigger: { id: 'trig_person' } })));
  assert.equal(loadRegistry(sb.paths).sessions[queued]?.step, 'routine_created');
  assert.equal(kickQueue(sb.paths, Date.now(), sb.env, () => process.pid), null, 'no dispatcher for a routine the person created');
  const calls: string[] = [];
  await dispatchQueued(sb.paths, { env: sb.env, fire: hookFire(sb, 1, calls), spawner: (() => process.pid) as Spawner, account: ACCOUNT, deliver: noDeliver });
  assert.deepEqual(calls, []);
  const gate = preToolUse(sb.ctx(T0), h({ action: 'run', trigger_id: 'trig_person' }));
  assert.notEqual((gate?.hookSpecificOutput as any)?.permissionDecision, 'deny', 'the person\'s own run goes through');
});

test('queue: resuming a routine the queue created but did not run stops its automatic retries', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  const clock = fakeClock();
  const calls: string[] = [];
  const createOnly: Fire = async (_paths, id) => {
    calls.push(id);
    const pre = preToolUse(sb.ctx(T0), h({ action: 'create', body: { kharos_launch: id } }, undefined, 'fire'));
    postToolUse(sb.ctx(T0), h((pre?.hookSpecificOutput as any).updatedInput, response(200, { trigger: { id: 'trig_q1' } }), 'fire'));
    return { ok: false, error: 'the run was not approved', said: null, denied: [] };
  };
  let resumed = '';
  // While the dispatcher waits to try the run again, the person resumes the launch.
  const wait = async (ms: number) => {
    assert.equal(loadRegistry(sb.paths).sessions[queued]?.step, 'routine_created');
    if (!resumed) resumed = resume(sb.paths, queued);
    await clock.wait(ms);
  };
  await dispatchQueued(sb.paths, { env: sb.env, fire: createOnly, spawner: (() => process.pid) as Spawner, account: ACCOUNT, deliver: noDeliver, now: clock.now, wait });
  assert.match(resumed, /action "run" and trigger_id "trig_q1", once/);
  assert.deepEqual(calls, [queued], 'the dispatcher stopped waiting once the person took it');
  assert.equal(clock.waits.length, 1);
  const t = clock.t + RETRY_AFTER_MS;
  assert.equal(kickQueue(sb.paths, t, sb.env, () => process.pid), null, 'once the person took it, no dispatcher');
  assert.deepEqual(queueLines(sb.paths, t), []);
});

test('queue: a launch left to the person holds up neither the younger queued launches nor a new launch', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  const clock = fakeClock();
  const failing: Fire = async () => ({ ok: false, error: 'claude -p exited 1', said: null, denied: [] });
  await dispatchQueued(sb.paths, { env: sb.env, fire: failing, spawner: (() => process.pid) as Spawner, account: ACCOUNT, deliver: noDeliver, now: clock.now, wait: clock.wait });
  assert.equal(loadRegistry(sb.paths).sessions[queued]?.queue?.tries, MAX_FIRE_TRIES);
  // Every slot is taken again, and a younger launch is queued behind the one left to the person.
  const busy = prepare(sb.paths, launchOpts(sb, { now: T0 + 2 * MIN })).id;
  fireByHand(sb, busy, 2);
  const younger = prepare(sb.paths, launchOpts(sb, { queue: true, now: T0 + 2 * MIN })).id;
  assert.equal(loadRegistry(sb.paths).sessions[younger]?.step, 'queued');
  finish(sb, busy);
  const t = clock.t;
  const calls: string[] = [];
  await dispatchQueued(sb.paths, { env: sb.env, fire: hookFire(sb, 1, calls), spawner: (() => process.pid) as Spawner, account: ACCOUNT, deliver: noDeliver, now: clock.now, wait: clock.wait });
  assert.deepEqual(calls, [younger], 'the younger one fires in the free slot');
  finish(sb, younger);
  const fresh = prepare(sb.paths, launchOpts(sb, { now: T0 + 3 * MIN }));
  assert.equal(fresh.step, 'prepared', 'a new launch takes the free slot');
  assert.equal(loadRegistry(sb.paths).sessions[queued]?.step, 'queued');
});

test('queue: a launch left to the person is out of line until they resume it, and back in line when no slot is free', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  const clock = fakeClock();
  const failing: Fire = async () => ({ ok: false, error: 'claude -p exited 1', said: null, denied: [] });
  await dispatchQueued(sb.paths, { env: sb.env, fire: failing, spawner: (() => process.pid) as Spawner, account: ACCOUNT, deliver: noDeliver, now: clock.now, wait: clock.wait });
  const t = clock.t;
  const other = prepare(sb.paths, launchOpts(sb, { now: T0 + 3 * MIN })).id;
  const shown = queueLines(sb.paths, t);
  assert.equal(shown.length, 1);
  const denied = preToolUse(sb.ctx(T0), h({ action: 'create', body: { kharos_launch: queued } }));
  assert.equal((denied?.hookSpecificOutput as any).permissionDecision, 'deny');
  assert.match((denied?.hookSpecificOutput as any).permissionDecisionReason, new RegExp(`^kharos: launch ${queued} waits for you: .*no longer fires by itself\\. /kharos:run --resume ${queued} fires it with you present`));
  assert.doesNotMatch((denied?.hookSpecificOutput as any).permissionDecisionReason, /creates it when one frees/);
  assert.match(shown[0]!, new RegExp(`^queue: ${queued} waits for you, not fired: claude -p exited 1 \\(try ${MAX_FIRE_TRIES} of ${MAX_FIRE_TRIES} at \\d\\d:\\d\\d UTC\\); it no longer fires by itself\\.`));
  assert.doesNotMatch(shown[0]!, /\d(st|nd|rd|th) in line/);
  assert.match(resume(sb.paths, queued), new RegExp(`^${queued} is still queued \\(1 in line\\)`));
  const q = loadRegistry(sb.paths).sessions[queued]?.queue;
  assert.deepEqual([q?.tries, q?.blocked, q?.next_try_at], [0, null, null]);
  assert.match(queueLines(sb.paths, t)[0]!, new RegExp(`^queue: ${queued} \\(1st in line,`));
  finish(sb, other);
  const calls: string[] = [];
  await dispatchQueued(sb.paths, { env: sb.env, fire: hookFire(sb, 1, calls), spawner: (() => process.pid) as Spawner, account: ACCOUNT, deliver: noDeliver, now: () => t });
  assert.deepEqual(calls, [queued], 'back in line, it fires by itself when the slot frees');
});

const doctorDeps: DoctorDeps = {
  claudeVersion: () => '2.1.332 (Claude Code)',
  auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'pro', account: 'sha256:x' }),
  heads: () => HEADS_OK,
  ownerType: () => 'User',
  settings: () => ({ status: 'absent' }),
  hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
  managedPolicy: () => ({ status: 'absent', file: '/home/person/.claude/remote-settings.json' }),
  setupScript: () => ({ status: 'absent' }),
  repoRole: () => 'admin',
};

test('queue: the headless fire asks for the one call of the launch\'s step, in auto mode, and keeps why it stopped', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  updateRegistry(sb.paths, (reg) => {
    reg.sessions[queued]!.step = 'routine_created';
    reg.sessions[queued]!.trigger_id = 'trig_01QUEUED';
  });
  const bin = path.join(sb.dir, 'fire');
  const answer = {
    type: 'result',
    subtype: 'success',
    is_error: false,
    result: 'The run was not approved.',
    permission_denials: [{ tool_name: 'RemoteTrigger', tool_use_id: 'toolu_1', tool_input: { action: 'run', trigger_id: 'trig_01QUEUED' } }],
  };
  fs.writeFileSync(bin, ['#!/bin/sh', `printf '%s\\n' "$@" > "${sb.dir}/argv.txt"`, `env > "${sb.dir}/env.txt"`, `echo '${JSON.stringify(answer)}'`].join('\n'), { mode: 0o755 });
  const run = await headlessFire(sb.paths, queued, { ...sb.env, KHAROS_CLAUDE_BIN: bin, ANTHROPIC_API_KEY: 'sk-test' }, 60_000);
  assert.deepEqual(run, { ok: true, error: null, said: 'The run was not approved.', denied: ['RemoteTrigger run'], output: null });
  const argv = fs.readFileSync(path.join(sb.dir, 'argv.txt'), 'utf8').split('\n');
  const after = (name: string) => argv[argv.indexOf(name) + 1];
  assert.equal(after('--permission-mode'), 'auto');
  assert.equal(after('--tools'), 'RemoteTrigger');
  assert.ok(!argv.includes('--allowedTools'), 'the classifier reviews the run, no allow rule');
  // The user message names the one call; the system prompt asks for that call only.
  assert.ok(argv.includes(`${queued}: call RemoteTrigger with action "run" and trigger_id "trig_01QUEUED", once.`));
  assert.match(after('--system-prompt') ?? '', /Make the one RemoteTrigger call the user message names.*then stop/);
  const childEnv = fs.readFileSync(path.join(sb.dir, 'env.txt'), 'utf8');
  assert.match(childEnv, /^KHAROS_ROLE=fire$/m);
  assert.doesNotMatch(childEnv, /ANTHROPIC_API_KEY/);
});

test('queue: kharos dispatch writes each line with its time', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  const bin = path.join(sb.dir, 'fire');
  const login = `if [ "$1" = auth ]; then exec "${sb.env.KHAROS_CLAUDE_BIN}" "$@"; fi`;
  fs.writeFileSync(bin, ['#!/bin/sh', login, `echo '${JSON.stringify({ type: 'result', is_error: false, result: 'I made no call.' })}'`].join('\n'), { mode: 0o755 });
  // Its last try, so the real dispatcher has no retry to wait for.
  updateRegistry(sb.paths, (reg) => void (reg.sessions[queued]!.queue!.tries = MAX_FIRE_TRIES - 1));
  const r = await captured(() => main(['dispatch'], { ...sb.env, KHAROS_CLAUDE_BIN: bin }));
  assert.equal(r.value, 0);
  assert.match(r.stdout, new RegExp(`^\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d\\.\\d{3}Z ${queued}: not fired \\(the fire made no RemoteTrigger call; it answered: "I made no call\\."\\); left to the person after ${MAX_FIRE_TRIES} tries\\n$`));
});

/** A clock the dispatcher's wait moves forward: the waits it asks for pass at once, and are kept. */
function fakeClock(start = Date.now()) {
  const c = { t: start, waits: [] as number[], now: () => c.t, wait: async (ms: number) => void (c.waits.push(ms), (c.t += ms)) };
  return c;
}

test('queue: a fire that does not go through is fired again at its retry time by the same dispatcher, with no hook in between', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  const clock = fakeClock();
  const start = clock.t;
  const firedAt: number[] = [];
  const hooked = hookFire(sb, 1);
  // The first fire fails; the second, ten minutes later, goes through.
  const fire: Fire = async (p, id, env, ms) => (firedAt.push(clock.t), firedAt.length === 1 ? { ok: false, error: 'claude -p exited 1', said: null, denied: [] } : hooked(p, id, env, ms));
  const lines = await dispatchQueued(sb.paths, { env: sb.env, fire, spawner: () => process.pid, account: ACCOUNT, deliver: noDeliver, now: clock.now, wait: clock.wait });
  assert.equal(firedAt.length, 2, 'the dispatcher fired the retry itself: no hook or command ran in between');
  assert.ok(firedAt[1]! - start >= RETRY_AFTER_MS, 'not before the retry time');
  assert.ok(firedAt[1]! - start < RETRY_AFTER_MS + 60_000, 'and soon after it');
  assert.equal(loadRegistry(sb.paths).sessions[queued]?.step, 'open');
  assert.equal(loadRegistry(sb.paths).sessions[queued]?.queue?.tries, 2);
  assert.ok(lines.includes(`${queued}: fired`));
  assert.equal(fs.existsSync(path.join(sb.paths.state, 'dispatch.json')), false, 'the dispatcher ends once nothing is left to fire or to try again');
  // The notice of the failed fire is answered once the retry went through.
  const mine = readOutbox(sb.paths).map((x) => x.event).filter((e) => e.session === queued);
  assert.deepEqual(mine.map((e) => e.event).filter((e) => e === 'session.not_fired' || e === 'session.back'), ['session.not_fired', 'session.back']);
  assert.equal(mine.find((e) => e.event === 'session.back')?.reason, 'the queued launch fired by itself on try 2');
});

test('queue: a slot that frees while the dispatcher waits for a retry is filled at its next read, not after the wait', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  const second = prepare(sb.paths, launchOpts(sb, { queue: true, now: T0 + 2 * MIN })).id;
  finish(sb, open);
  const clock = fakeClock();
  const start = clock.t;
  const firedAt = new Map<string, number>();
  const hooked = hookFire(sb, 1);
  // The oldest fails, and the second takes the free slot; a third is queued behind them.
  const fire: Fire = async (p, id, env, ms) => (firedAt.set(id, clock.t), id === queued ? { ok: false, error: 'claude -p exited 1', said: null, denied: [] } : hooked(p, id, env, ms));
  let third = '';
  const wait = async (ms: number) => {
    if (!third) {
      third = prepare(sb.paths, launchOpts(sb, { queue: true, now: T0 + 3 * MIN })).id;
      assert.equal(loadRegistry(sb.paths).sessions[third]?.step, 'queued');
      // The second one ends during the wait: its slot is the third's.
      finish(sb, second);
    } else if (loadRegistry(sb.paths).sessions[third]?.step === 'open') finish(sb, third);
    await clock.wait(ms);
  };
  await dispatchQueued(sb.paths, { env: sb.env, fire, spawner: () => process.pid, account: ACCOUNT, deliver: noDeliver, now: clock.now, wait });
  assert.equal(loadRegistry(sb.paths).sessions[third]?.step, 'open');
  assert.ok((firedAt.get(third) ?? Infinity) - start <= 60_000, 'filled within a read of the registry');
});

test('queue: a retry whose time comes while every slot is taken is fired once a slot frees, by the same dispatcher', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  const second = prepare(sb.paths, launchOpts(sb, { queue: true, now: T0 + 2 * MIN })).id;
  finish(sb, open);
  const clock = fakeClock();
  const start = clock.t;
  const firedAt = new Map<string, number>();
  const hooked = hookFire(sb, 1);
  // The oldest fails once and the second takes the only slot; it ends well after the oldest's retry time.
  let failedOnce = false;
  const fire: Fire = async (p, id, env, ms) => {
    firedAt.set(id, clock.t);
    if (id !== queued || failedOnce) return hooked(p, id, env, ms);
    failedOnce = true;
    return { ok: false, error: 'claude -p exited 1', said: null, denied: [] };
  };
  const endsAt = start + RETRY_AFTER_MS + 20 * MIN;
  let shown = '';
  const wait = async (ms: number) => {
    if (clock.t > start + RETRY_AFTER_MS && !shown) shown = list(sb.paths, { all: false, now: clock.t }, WIDE);
    if (clock.t >= endsAt) finish(sb, second);
    await clock.wait(ms);
  };
  const lines = await dispatchQueued(sb.paths, { env: sb.env, fire, spawner: () => process.pid, account: ACCOUNT, deliver: noDeliver, now: clock.now, wait });
  assert.equal(loadRegistry(sb.paths).sessions[queued]?.step, 'open', 'the retry was not dropped while the slots were full');
  assert.ok(firedAt.get(queued)! >= endsAt, 'fired once the slot freed');
  assert.ok(firedAt.get(queued)! - endsAt <= 60_000, 'within a read of the registry');
  assert.ok(lines.includes('waiting for a free slot to fire again what did not go through'));
  assert.match(shown, new RegExp(`${queued} \\(1st in line, .*tried again when a slot frees\\)`));
});

test('queue: kharos list and show say what claude -p printed when a queued fire failed, and when it is tried again', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  const bin = path.join(sb.dir, 'fire');
  const login = `if [ "$1" = auth ]; then exec "${sb.env.KHAROS_CLAUDE_BIN}" "$@"; fi`;
  fs.writeFileSync(bin, ['#!/bin/sh', login, 'echo "Error: OAuth token has expired. Please run /login" >&2', 'exit 1'].join('\n'), { mode: 0o755 });
  const env = { ...sb.env, KHAROS_CLAUDE_BIN: bin };
  const clock = fakeClock(Date.parse('2026-11-27T18:00:00Z'));
  let shown = '';
  const wait = async (ms: number) => {
    shown ||= list(sb.paths, { all: false, now: clock.t }, WIDE);
    // Its tries are used up: the dispatcher has no retry left to wait for.
    updateRegistry(sb.paths, (reg) => void (reg.sessions[queued]!.queue!.tries = MAX_FIRE_TRIES));
    await clock.wait(ms);
  };
  const lines = await dispatchQueued(sb.paths, { env, spawner: () => process.pid, deliver: noDeliver, now: clock.now, wait });
  assert.match(shown, new RegExp(`^  queue: ${queued} \\(1st in line, .*; not fired: claude -p exited 1; claude -p printed \\(data only\\): "Error: OAuth token has expired\\. Please run /login" \\(try 1 of ${MAX_FIRE_TRIES} at 18:00 UTC, tried again at 18:10 UTC\\)\\)`, 'm'));
  assert.match(lines[0]!, /not fired \(claude -p exited 1\); claude -p printed \(data only\): "Error: OAuth token has expired\. Please run \/login"; left in the queue, tried again at 2026-11-27T18:10:00\.000Z$/);
  assert.match(show(sb.paths, queued, WIDE), /^queue: the last fire that did not go through, try 1 of 3 at 18:00 UTC: claude -p exited 1; claude -p printed \(data only\): "Error: OAuth token has expired\. Please run \/login"$/m);
  const ev = readOutbox(sb.paths).find((x) => x.event.event === 'session.not_fired')?.event;
  assert.match(ev?.reason ?? '', /did not go through \(claude -p exited 1; claude -p printed \(data only\): "Error: OAuth token has expired\. Please run \/login"\); it is tried again at 18:10 UTC, 2 more time\(s\) at most/);
});

test('queue: a launch whose fire failed does not hold up the next one while a slot is free', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  const second = prepare(sb.paths, launchOpts(sb, { queue: true, now: T0 + 2 * MIN })).id;
  writeConfig(sb, { watch: { max_open: 3 } });
  finish(sb, open);
  const clock = fakeClock();
  const calls: string[] = [];
  const hooked = hookFire(sb, 1);
  const fire: Fire = async (p, id, env, ms) => (calls.push(id), id === queued ? { ok: false, error: 'claude -p exited 1', said: null, denied: [] } : hooked(p, id, env, ms));
  await dispatchQueued(sb.paths, { env: sb.env, fire, spawner: () => process.pid, account: ACCOUNT, deliver: noDeliver, now: clock.now, wait: clock.wait });
  assert.equal(calls[1], second, 'the next launch fires right after the failed one, not at the next hook');
  assert.equal(loadRegistry(sb.paths).sessions[second]?.step, 'open');
});

test('queue: the first fire that does not go through is said at once, with when it is tried again', async () => {
  const sb = sandbox();
  const { open, queued } = full(sb);
  finish(sb, open);
  const clock = fakeClock();
  // What the dispatcher handed to delivery: the notices sent, not only queued in the outbox.
  const sent = new Set<string>();
  const deliverSeen: typeof noDeliver = async () => {
    for (const x of readOutbox(sb.paths)) if (x.event.event === 'session.not_fired') sent.add(x.event.reason);
    return noDeliver();
  };
  const seen: string[] = [];
  const fire: Fire = async () => {
    seen.push([...sent].join(' | '));
    return { ok: false, error: 'claude -p exited 1', said: null, denied: [] };
  };
  await dispatchQueued(sb.paths, { env: sb.env, fire, spawner: () => process.pid, account: ACCOUNT, deliver: deliverSeen, now: clock.now, wait: clock.wait });
  assert.equal(seen[0], '', 'nothing before the first try');
  assert.match(seen[1] ?? '', /claude -p exited 1.*tried again at \d\d:\d\d UTC/, 'the owner is sent the first failure while the dispatcher waits, before the second try');
  const notFired = readOutbox(sb.paths).filter((x) => x.event.event === 'session.not_fired' && x.event.session === queued);
  assert.equal(notFired.length, 2, 'once at the first failure, once when it is left to the person');
});
