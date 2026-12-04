// .kharos/environment.json: what a declaration may hold, what its readers (env-guide, setup, doctor, env-check)
// make of it, and that a repository without one is read as before.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { main } from '../src/cli.ts';
import { loadConfig, parseConfig } from '../src/config.ts';
import { DECLARATION_PATH, DeclarationError, manualParts, needsDigest, parseDeclaration, readNeeds } from '../src/declaration.ts';
import { runDoctor, type DoctorDeps } from '../src/doctor.ts';
import { checkDraft } from '../src/draft.ts';
import { buildGuide, formatGuide, GuideError, scriptDigest } from '../src/environment.ts';
import type { ManagedPolicy } from '../src/managed-policy.ts';
import type { RemoteSettings } from '../src/permissions.ts';
import { stampedScript } from '../src/setup-hook.ts';
import { formatSetup, parseScheduleView, runSetup, SetupError, type SetupInput } from '../src/setup.ts';
import { findSetup, loadSetups } from '../src/state.ts';
import { assertListFits, captured, frontmatter, HEADS_OK, sandbox, T0, type Sandbox, WIDE } from './helpers.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = '#!/bin/bash\nset -e\necho setup\n';
const FULL = {
  setup_script: 'tools/cloud/setup.sh',
  network: { access: 'full', hosts: ['registry-1.docker.io', '*.example.com'] },
  variables: [
    { name: 'QUEUE_TOKEN', required: true, purpose: 'the queue the session reads' },
    { name: 'MODEL_REGION', required: false },
  ],
};
/** What the in-session setup serves with no manual step. */
const LIGHT = { setup_script: 'tools/cloud/setup.sh' };

const parse = (v: unknown) => parseDeclaration(JSON.stringify(v));

test('declaration: the whole shape, and its defaults', () => {
  assert.deepEqual(parse({}), { setup_script: null, network: { access: 'limited', hosts: [] }, variables: [] });
  assert.deepEqual(parse({ $schema: 'x', setup_script: null, variables: [{ name: 'A' }] }).variables, [{ name: 'A', required: true, purpose: '' }]);
  const d = parse(FULL);
  assert.deepEqual(d, { ...FULL, variables: [FULL.variables[0], { name: 'MODEL_REGION', required: false, purpose: '' }] });
  assert.deepEqual(manualParts(d), ['network access Full', 'the value of QUEUE_TOKEN']);
  assert.deepEqual(manualParts(parse(LIGHT)), []);
  assert.deepEqual(manualParts(parse({ network: { hosts: ['cdn.playwright.dev'] }, variables: [{ name: 'A' }, { name: 'B' }] })), ['allowed domains cdn.playwright.dev', 'the values of A, B']);
  assert.deepEqual(manualParts(parse({ network: { access: 'none' } })), ['network access None']);
});

test('declaration: a wrong field is named, and a value never gets through or into the message', () => {
  const refused: [unknown, RegExp][] = [
    [[], /the file must be an object/],
    [{ script: 'x' }, /unknown field "script"/],
    [{ setup_script: '/etc/x.sh' }, /"setup_script" must be the path/],
    [{ setup_script: '../x.sh' }, /"setup_script"/],
    [{ setup_script: 'a b.sh' }, /"setup_script"/],
    [{ setup_script: '.git/hooks/x' }, /"setup_script"/],
    [{ setup_script: '-x.sh' }, /"setup_script"/],
    [{ network: { access: 'trusted' } }, /"network.access" must be/],
    [{ network: { hosts: ['https://example.com'] } }, /"network.hosts\[0\]"/],
    [{ network: { hosts: ['example.com:443'] } }, /"network.hosts\[0\]"/],
    [{ network: { hosts: ['*'] } }, /"network.hosts\[0\]"/],
    [{ network: { hosts: ['a.example', 'a.example'] } }, /names a\.example twice/],
    [{ network: { access: 'none', hosts: ['a.example'] } }, /must be empty/],
    [{ variables: {} }, /"variables" must be a list/],
    [{ variables: [{ name: 'A=do-not-show' }] }, /"variables\[0\]"\.name must be the name/],
    [{ variables: [{ name: 'A', value: 'do-not-show' }] }, /must not have "value": the file holds names only/],
    [{ variables: [{ name: 'A', default: 'do-not-show' }] }, /must not have "default"/],
    [{ variables: [{ name: 'A', purpose: 'A=do-not-show' }] }, /purpose looks like it holds a value/],
    [{ variables: [{ name: 'A', purpose: 'such as ghp_0123456789do-not-show' }] }, /purpose looks like it holds a value/],
    [{ variables: [{ name: 'A', required: 'yes' }] }, /required must be true or false/],
    [{ variables: [{ name: 'A' }, { name: 'A' }] }, /names A twice/],
  ];
  for (const [v, why] of refused) {
    assert.throws(
      () => parse(v),
      (err: Error) => err instanceof DeclarationError && why.test(err.message) && !err.message.includes('do-not-show'),
      JSON.stringify(v),
    );
  }
  const broken = readNeeds({ status: 'found', text: '{ "variables": do-not-show' });
  assert.deepEqual(broken, { status: 'invalid', error: 'it is not valid JSON' });
});

test('declaration: the JSON schema for editors names the same fields as the validator', () => {
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schema/environment.schema.json'), 'utf8'));
  const p = schema.properties;
  const closed = (o: any) => assert.equal(o.additionalProperties, false);
  for (const o of [schema, p.network, p.variables.items]) closed(o);
  assert.deepEqual(Object.keys(p), ['$schema', 'setup_script', 'network', 'variables']);
  assert.deepEqual(Object.keys(p.network.properties), ['access', 'hosts']);
  assert.deepEqual(Object.keys(p.variables.items.properties), ['name', 'required', 'purpose']);
  for (const [re, good, bad] of [
    [p.network.properties.hosts.items.pattern, '*.example.com', 'https://example.com'],
    [p.variables.items.properties.name.pattern, 'A_B', 'A=b'],
    [p.setup_script.pattern, 'tools/x.sh', '/x.sh'],
  ]) {
    assert.match(good, new RegExp(re));
    assert.doesNotMatch(bad, new RegExp(re));
  }
});

test('declaration: what a person confirmed changes with the manual parts, not with a text or an order', () => {
  const base = needsDigest(parse(FULL));
  assert.equal(needsDigest(parse({ ...FULL, setup_script: 'other.sh', variables: [...FULL.variables].reverse().map((v) => ({ ...v, purpose: 'reworded' })) })), base);
  assert.notEqual(needsDigest(parse({ ...FULL, network: { access: 'limited' } })), base);
  assert.notEqual(needsDigest(parse({ ...FULL, variables: [...FULL.variables, { name: 'NEW' }] })), base);
});

function reader(files: Record<string, string>): (file: string) => RemoteSettings {
  return (file) => (file in files ? { status: 'found', text: files[file] as string } : { status: 'absent' });
}
const branch = (d: unknown, more: Record<string, string> = {}) => ({ [DECLARATION_PATH]: JSON.stringify(d), 'tools/cloud/setup.sh': SCRIPT, ...more });

test('env-guide: a declaration is all it reads, and the script to paste carries its stamp', () => {
  const asked: string[] = [];
  const files = branch(FULL, { 'tools/cloud/bootstrap.sh': 'echo not this one', '.env.example': 'GUESSED_NAME=\n' });
  const g = buildGuide('example/demo', 'main', (f) => (asked.push(f), reader(files)(f)));
  assert.deepEqual(asked, [DECLARATION_PATH, 'tools/cloud/setup.sh'], 'no document is read');
  assert.equal(g.script, stampedScript(SCRIPT));
  assert.equal(g.network.level, 'Full');
  const text = formatGuide(g, { copied: 'pbcopy' });
  assert.match(text, /Only a person can set, on claude\.ai\/code, since no CLI or API does: network access Full; the value of QUEUE_TOKEN\./);
  assert.match(text, /QUEUE_TOKEN \(required\): the queue the session reads/);
  assert.match(text, /MODEL_REGION \(optional\)$/m);
  assert.match(text, /with one line kharos adds that says which version of it the environment ran; copied to the clipboard with pbcopy/);
  assert.doesNotMatch(text, /GUESSED_NAME|not this one/);

  const light = formatGuide(buildGuide('example/demo', 'main', reader(branch({ ...LIGHT, network: { hosts: ['cdn.playwright.dev'] } }))), {});
  assert.match(light, /Network access: Limited, with "Allow package managers" checked; add under "Allowed domains", one per line: cdn\.playwright\.dev/);
  assert.match(formatGuide(buildGuide('example/demo', 'main', reader(branch(LIGHT))), {}), /Nothing has to be set by hand/);
  const none = buildGuide('example/demo', 'main', reader({ [DECLARATION_PATH]: '{}' }));
  assert.equal(none.script, '');
  assert.match(formatGuide(none, {}), /Setup script: none, as declared\./);
});

test('env-guide: a declaration it cannot use is an error, never a guess from documents', () => {
  const guide = (files: Record<string, string>) => () => buildGuide('example/demo', 'main', reader({ 'tools/cloud/bootstrap.sh': SCRIPT, ...files }));
  assert.throws(guide({ [DECLARATION_PATH]: '{"network":{"access":"all"}}' }), (e: Error) => e instanceof GuideError && /"network\.access" must be/.test(e.message));
  assert.throws(guide({ [DECLARATION_PATH]: JSON.stringify(LIGHT) }), (e: Error) => e instanceof GuideError && /declares the setup script tools\/cloud\/setup\.sh, which is not on that branch/.test(e.message));
  // gh fails on the declaration alone: kharos cannot tell whether there is one.
  assert.throws(() => buildGuide('example/demo', 'main', (f) => (f === DECLARATION_PATH ? { status: 'unreadable', error: 'HTTP 502' } : { status: 'found', text: SCRIPT })), GuideError);
  // Without the file, the convention and the script verbatim, as before.
  const g = guide({})();
  assert.equal(g.declared, null);
  assert.equal(g.script, SCRIPT);
});

const ME = 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const NO_POLICY: ManagedPolicy = { status: 'absent', file: 'f' };
const HOOKS_OFF: ManagedPolicy = { status: 'found', file: 'f', ask: [], deny: [], bypassDisabled: false, managedHooksOnly: true } as unknown as ManagedPolicy;
const LISTED = parseScheduleView('Available environments:\n- Default (id: env_01DEFAULT, kind: anthropic_cloud)');
const LISTED_NEW = parseScheduleView('Available environments:\n- id: env_01DEFAULT, kind: anthropic_cloud, name: "Default"');

function deps(files: Record<string, string>, over: Partial<DoctorDeps> = {}): DoctorDeps {
  const at = reader(files);
  return {
    claudeVersion: () => '2.1.332 (Claude Code)',
    auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', account: ME }),
    heads: () => HEADS_OK,
    ownerType: () => 'User',
    settings: () => ({ status: 'absent' }),
    hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
    managedPolicy: () => NO_POLICY,
    repoRole: () => 'admin',
    setupScript: (_r, _v, file) => at(file),
    declaration: () => at(DECLARATION_PATH),
    ...over,
  };
}

function setup(sb: Sandbox, d: DoctorDeps, over: Partial<SetupInput> = {}) {
  return runSetup(sb.paths, { repo: 'example/demo', view: LISTED, here: 'example/demo', noRemoteTool: false, shared: null, adopt: null, now: T0, env: sb.env, maxOpen: 10, permissions: 'as-is', ...over }, d);
}
const check = (sb: Sandbox, d: DoctorDeps, name: string) => runDoctor(sb.paths, { now: T0, env: sb.env }, d).find((c) => c.name === `demo: ${name}`);

test('setup: the in-session setup is offered for a declared script, and picking it needs nothing pasted or set by hand', () => {
  const sb = sandbox();
  const d = deps(branch(LIGHT));
  const asked = setup(sb, d);
  assert.deepEqual(asked.next, { kind: 'ask-environment-ready', environment: 'Default', script: 'tools/cloud/setup.sh', changed: false, manual: [], session: { unavailable: null } });
  const text = formatSetup(asked);
  // One question on one screen: every option says what picking it does, the in-session setup first and recommended.
  const q = assertListFits(text);
  assert.equal(q.header, 'Environment');
  assert.equal(q.question, 'Does "Default" run tools/cloud/setup.sh, or should each session run the script instead? Only you know what it has.');
  assert.deepEqual(
    q.options.map((o) => [o.label, o.recommended, o.runs]),
    [
      ['In-session setup', true, 'step 3 with --session-setup on, kept from then on, and without --confirmed'],
      ['Yes', false, 'step 3 with --confirmed'],
      ['No', false, 'the env-assist path with "Default"'],
    ],
  );
  assert.match(q.options[0]?.description ?? '', /^Turns the in-session setup on: kharos puts a SessionStart hook on the side branch of each launch, and the cloud session runs the declared setup script of the launch branch as it starts/);
  assert.match(q.options[0]?.description ?? '', /Trade-off: the script runs at every session start without the platform cache/);
  assert.equal(q.options[1]?.description, '"Default" runs tools/cloud/setup.sh: setup records it, and the sessions do not run the script themselves.');
  assert.equal(q.options[2]?.description, 'kharos env-guide prepares what to paste into "Default", or into a new environment.');
  assert.equal(q.details, null, 'everything fits the descriptions: no "See ... first"');
  assert.doesNotMatch(text, /Read all of it first|; preview:/);
  assert.equal(loadConfig(sb.paths).exists, false);

  assert.equal(setup(sb, d, { sessionSetup: true }).next.kind, 'ready');
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.session_setup, true);
  assert.equal(setup(sb, d).next.kind, 'ready', 'asked once');
  const needs = check(sb, d, 'environment needs');
  assert.equal(needs?.level, 'ok');
  assert.match(needs?.detail ?? '', /setup script tools\/cloud\/setup\.sh, network Limited; the in-session setup runs the script at each session start unless the environment ran it; nothing to set by hand/);
  // A script that changed needs no new paste, and no new confirmation.
  const changed = deps(branch(LIGHT, { 'tools/cloud/setup.sh': 'echo other\n' }));
  assert.equal(setup(sb, changed).next.kind, 'ready');
  assert.equal(check(sb, changed, 'environment')?.level, 'ok');

  // Off again, the environment has to run it, which nobody confirmed.
  assert.equal(setup(sb, d, { sessionSetup: false }).next.kind, 'ask-environment-ready');
});

test('setup: an environment listed in the newer line format reads like the older one', () => {
  assert.deepEqual(LISTED_NEW, LISTED);
  const sb = sandbox();
  const asked = setup(sb, deps(branch(LIGHT)), { view: LISTED_NEW });
  assert.deepEqual(asked.next, { kind: 'ask-environment-ready', environment: 'Default', script: 'tools/cloud/setup.sh', changed: false, manual: [], session: { unavailable: null } });
});

test('setup: what only a person sets is asked with the script, stays asked after the in-session setup, and is recorded', () => {
  const sb = sandbox();
  const d = deps(branch(FULL));
  const manual = ['network access Full', 'the value of QUEUE_TOKEN'];
  const asked = setup(sb, d);
  assert.deepEqual(asked.next, { kind: 'ask-environment-ready', environment: 'Default', script: 'tools/cloud/setup.sh', changed: false, manual, session: { unavailable: null } });
  const q = assertListFits(formatSetup(asked));
  assert.equal(q.question, 'Does "Default" run tools/cloud/setup.sh, and have network access Full; the value of QUEUE_TOKEN, or should each session run the script instead? Only you know what it has.');
  assert.match(q.options[0]?.description ?? '', / Still yours to set on claude\.ai\/code: network access Full; the value of QUEUE_TOKEN\.$/);
  assert.equal(q.options[1]?.description, '"Default" runs tools/cloud/setup.sh, and has network access Full; the value of QUEUE_TOKEN: setup records it, and the sessions do not run the script themselves.');

  const rest = setup(sb, d, { sessionSetup: true });
  assert.deepEqual(rest.next, { kind: 'ask-environment-ready', environment: 'Default', script: null, changed: false, manual, session: null });
  const r = assertListFits(formatSetup(rest));
  assert.equal(r.question, 'Does "Default" have network access Full; the value of QUEUE_TOKEN? Only you know what it has.');
  assert.deepEqual(r.options.map((o) => [o.label, o.recommended]), [['Yes', false], ['No', false]], 'yes and no say what it has: neither is recommended');

  assert.equal(setup(sb, d, { sessionSetup: true, confirmed: true }).next.kind, 'ready');
  const recorded = findSetup(loadSetups(sb.paths), ME, 'example/demo', 'main');
  assert.equal(recorded?.script_sha256, null, 'the script was not pasted');
  assert.equal(recorded?.needs_sha256, needsDigest(parse(FULL)));
  assert.equal(setup(sb, d).next.kind, 'ready');
  assert.match(check(sb, d, 'environment needs')?.detail ?? '', /still manual, on claude\.ai\/code, where no CLI or API reaches: network access Full; the value of QUEUE_TOKEN \(you confirmed/);

  // One more required variable asks, and warns, again.
  const more = deps(branch({ ...FULL, variables: [...FULL.variables, { name: 'NEW_TOKEN' }] }));
  const warned = check(sb, more, 'environment needs');
  assert.equal(warned?.level, 'warn');
  assert.match(warned?.detail ?? '', /the values of QUEUE_TOKEN, NEW_TOKEN; you have not confirmed/);
  const again = setup(sb, more);
  if (again.next.kind !== 'ask-environment-ready') return assert.fail(again.next.kind);
  assert.equal(again.next.changed, true);
});

test('setup: a pasted script is confirmed as before, with the manual parts', () => {
  const sb = sandbox();
  assert.equal(setup(sb, deps(branch(FULL)), { confirmed: true }).next.kind, 'ready');
  assert.equal(findSetup(loadSetups(sb.paths), ME, 'example/demo', 'main')?.script_sha256, scriptDigest(SCRIPT));
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.session_setup, undefined, 'off unless the person picks it');
  const changed = check(sb, deps(branch(FULL, { 'tools/cloud/setup.sh': 'echo other\n' })), 'environment');
  assert.match(changed?.detail ?? '', /the setup script changed on main; paste it again/);
});

test('setup: the in-session setup is refused where it cannot work, with the reason', () => {
  const cases: [DoctorDeps, RegExp][] = [
    [deps(branch(LIGHT), { managedPolicy: () => HOOKS_OFF }), /allowManagedHooksOnly/],
    [deps(branch(LIGHT), { repoRole: () => 'read' }), /your GitHub login cannot push to example\/demo/],
    [deps({ 'tools/cloud/bootstrap.sh': SCRIPT }), /has no \.kharos\/environment\.json that declares a setup script/],
  ];
  for (const [d, why] of cases) {
    const sb = sandbox();
    assert.throws(() => setup(sb, d, { sessionSetup: true }), (e: Error) => e instanceof SetupError && why.test(e.message));
    const next = setup(sb, d).next;
    if (next.kind !== 'ask-environment-ready') return assert.fail(next.kind);
    if (next.session) assert.match(next.session.unavailable ?? '', why);
  }
  // Without a declaration the question is the one it always was.
  const sb = sandbox();
  const plain = formatSetup(setup(sb, deps({ 'tools/cloud/bootstrap.sh': SCRIPT })), WIDE);
  const q = assertListFits(plain);
  assert.equal(q.question, 'Does "Default" run tools/cloud/bootstrap.sh? Only you know what it has.');
  assert.deepEqual(q.options.map((o) => [o.label, o.recommended]), [['Yes', false], ['No', false]]);
  assert.match(plain, /\nnext: ask-environment-ready$/);
});

test('setup and doctor: a declaration that cannot be used is said, and does not stop a launch', () => {
  for (const [files, why] of [
    [{ [DECLARATION_PATH]: '{"variables":[{"name":"A","value":"do-not-show"}]}' }, /must not have "value"/],
    [{ [DECLARATION_PATH]: JSON.stringify(LIGHT) }, /declares .*tools\/cloud\/setup\.sh, which is not on/],
  ] as [Record<string, string>, RegExp][]) {
    const sb = sandbox();
    const r = setup(sb, deps(files));
    assert.equal(r.next.kind, 'ready');
    assert.equal(r.steps[3]?.state, 'check');
    assert.match(r.steps[3]?.detail ?? '', why);
    const c = check(sb, deps(files), 'environment needs');
    assert.equal(c?.level, 'warn');
    assert.match(c?.detail ?? '', why);
    assert.doesNotMatch(JSON.stringify([r, c]), /do-not-show/);
  }
});

test('doctor: session_setup without a declaration, or where no repository hook runs, is a warning', () => {
  const sb = sandbox();
  setup(sb, deps(branch(LIGHT)), { sessionSetup: true });
  assert.match(check(sb, deps({}), 'in-session setup')?.detail ?? '', /has no \.kharos\/environment\.json/);
  assert.match(check(sb, deps(branch({ ...LIGHT, setup_script: null })), 'in-session setup')?.detail ?? '', /declares no setup script/);
  assert.match(check(sb, deps(branch(LIGHT), { managedPolicy: () => HOOKS_OFF }), 'in-session setup')?.detail ?? '', /allowManagedHooksOnly/);
  assert.equal(check(sb, deps(branch(LIGHT)), 'in-session setup')?.level, 'info', 'with a declared script it runs, only the tip remains');
  assert.throws(() => parseConfig({ version: 1, profiles: { a: { repo: 'a/b', environment: 'env_1', session_setup: 'yes' } } }), /session_setup must be true or false/);
});

test('doctor: with the in-session setup on, a tip says to paste the same script into the environment, unless it is known to run it', () => {
  const sb = sandbox();
  const d = deps(branch(LIGHT));
  setup(sb, d, { sessionSetup: true });
  const tip = check(sb, d, 'in-session setup');
  assert.equal(tip?.level, 'info', 'a tip, never a warning: nothing waits on it');
  assert.match(tip?.detail ?? '', /^tip, for faster session starts: paste the same script, tools\/cloud\/setup\.sh, as the setup script of "Default"/);
  assert.match(tip?.detail ?? '', /1\. run kharos env-guide --profile demo --copy, which copies tools\/cloud\/setup\.sh with one line more/);
  assert.match(tip?.detail ?? '', /https:\/\/claude\.ai\/code .*paste it under Setup script/);
  assert.match(tip?.detail ?? '', /kharos never pastes it/);
  // Setup's next line does not change: the tip is not a step. Its summary carries the same tip, for the person to read.
  const done = setup(sb, d).next;
  if (done.kind !== 'ready') return assert.fail(done.kind);
  assert.ok(done.summary.includes(tip?.detail ?? ''), 'the summary has the tip, whole');
  assert.match(done.summary.at(-1) ?? '', /^Next: /, 'the tip comes before the next step');

  // Off, there is no hook to skip it: no tip.
  const off = sandbox();
  setup(off, d, { confirmed: true });
  assert.equal(check(off, d, 'in-session setup'), undefined);

  // The environment is known to run that same script (confirmed before the in-session setup was turned on): no tip.
  setup(off, d, { sessionSetup: true });
  assert.equal(off && loadConfig(off.paths).config.profiles.demo?.session_setup, true);
  assert.equal(check(off, d, 'in-session setup'), undefined);
  const known = setup(off, d).next;
  assert.ok(known.kind === 'ready' && !known.summary.some((l) => l.startsWith('tip, ')), 'nor in the summary');
  // Once the script changes, the environment no longer runs that same script: the tip is back.
  const changed = deps(branch(LIGHT, { 'tools/cloud/setup.sh': 'echo other\n' }));
  assert.equal(check(off, changed, 'in-session setup')?.level, 'info');
});

// --- env-check and the drafting skill ------------------------------------------------------------

function checkout(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-draft-'));
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), text);
  }
  return dir;
}

test('env-check: a good draft, in the lines the skill reports', async () => {
  const dir = checkout(branch(FULL));
  const r = await captured(() => main(['env-check', dir], sandbox().env, () => ''));
  assert.equal(r.value, 0, r.stderr);
  assert.deepEqual(r.stdout.trimEnd().split('\n').slice(1), [
    'declaration: ok .kharos/environment.json',
    'setup script: ok tools/cloud/setup.sh',
    'network: Full (registry-1.docker.io, *.example.com)',
    'variable: QUEUE_TOKEN (required): the queue the session reads',
    'variable: MODEL_REGION (optional)',
    'still manual on claude.ai/code: network access Full; the value of QUEUE_TOKEN',
    'result: ready to review and commit',
  ]);
  assert.match(checkDraft(checkout({ [DECLARATION_PATH]: '{}' })).lines.join('\n'), /setup script: none, as declared[\s\S]*still manual on claude\.ai\/code: nothing/);
});

test('env-check: what it refuses, without running the script or showing a secret', () => {
  const witness = path.join(os.tmpdir(), `kharos-draft-ran-${process.pid}`);
  const cases: [Record<string, string>, RegExp][] = [
    [{}, /declaration: missing/],
    [{ [DECLARATION_PATH]: '{' }, /declaration: invalid .*not valid JSON/],
    [{ [DECLARATION_PATH]: JSON.stringify(LIGHT) }, /tools\/cloud\/setup\.sh does not exist/],
    [branch(LIGHT, { 'tools/cloud/setup.sh': `#!/bin/bash\ntouch ${witness}\nif\n` }), /does not parse/],
    [branch(LIGHT, { 'tools/cloud/setup.sh': 'echo x\n' }), /must start with a shell line/],
    [branch(LIGHT, { 'tools/cloud/setup.sh': '#!/usr/bin/env python3\n' }), /must start with a shell line/],
    [branch(LIGHT, { 'tools/cloud/setup.sh': '#!/bin/zsh\necho x\n' }), /must start with a shell line/],
    [branch(LIGHT, { 'tools/cloud/setup.sh': `#!/bin/bash\n: ${'x'.repeat(64 * 1024)}\n` }), /a setup script holds up to 65536/],
    [branch(LIGHT, { 'tools/cloud/setup.sh': '#!/bin/bash\nT=ghp_0123456789donotshow00\n' }), /looks like a credential/],
    [branch(LIGHT, { 'tools/cloud/setup.sh': '#!/bin/bash\r\necho x\r\n' }), /carriage returns/],
  ];
  for (const [files, why] of cases) {
    const r = checkDraft(checkout(files));
    assert.equal(r.ok, false, why.source);
    assert.match(r.lines.join('\n'), why);
    assert.match(r.lines.at(-1) ?? '', /^result: not ready$/);
    assert.doesNotMatch(r.lines.join('\n'), /donotshow/);
  }
  const outside = checkout(branch(LIGHT));
  fs.rmSync(path.join(outside, 'tools/cloud/setup.sh'));
  fs.symlinkSync('/bin/sh', path.join(outside, 'tools/cloud/setup.sh'));
  assert.match(checkDraft(outside).lines.join('\n'), /leads outside the repository/);
  checkDraft(checkout(branch(LIGHT, { 'tools/cloud/setup.sh': `#!/bin/bash\ntouch ${witness}\n` })));
  assert.equal(fs.existsSync(witness), false, 'the script never ran');

  const notes = checkDraft(checkout(branch(FULL, { 'tools/cloud/setup.sh': "#!/bin/bash\n# $MODEL_REGION is not read\ncurl \"$QUEUE_TOKEN\"\ntrap 'rm -f x' EXIT\n" })));
  assert.equal(notes.ok, true);
  assert.match(notes.lines.join('\n'), /note: .* reads QUEUE_TOKEN: pasted/);
  assert.doesNotMatch(notes.lines.join('\n'), /reads .*MODEL_REGION/);
  assert.match(notes.lines.join('\n'), /sets an EXIT trap/);
  assert.doesNotMatch(checkDraft(checkout(branch(LIGHT, { 'tools/cloud/setup.sh': '#!/bin/bash\ntrap - EXIT; exit 0\n' }))).lines.join('\n'), /EXIT trap/);
});

test('env-draft: the skill drafts the shape a launch reads, and its permissions let it check the draft but neither commit nor launch', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'skills/env-draft/SKILL.md'), 'utf8');
  const block = (lang: string) => {
    const m = new RegExp(`^ *\`\`\`${lang}\\n([\\s\\S]*?)^ *\`\`\``, 'm').exec(skill);
    assert.ok(m, `it shows a ${lang} example`);
    return (m[1] as string).replace(/^ {3}/gm, '');
  };
  // Its two examples, taken as a draft, are one kharos accepts.
  const declaration = block('json');
  const dir = checkout({ [DECLARATION_PATH]: declaration, 'tools/cloud/bootstrap.sh': block('bash') });
  const r = checkDraft(dir);
  assert.equal(r.ok, true, r.lines.join('\n'));
  assert.doesNotMatch(r.lines.join('\n'), /note:/);
  assert.equal(JSON.parse(declaration).$schema, JSON.parse(fs.readFileSync(path.join(ROOT, 'schema/environment.schema.json'), 'utf8')).$id.replace('https://github.com/bpsanti/kharos/', 'https://raw.githubusercontent.com/bpsanti/kharos/main/'));

  assert.equal(frontmatter(skill)['disable-model-invocation'], 'true', 'only a person starts the drafting');
  // Claude Code reads `Bash(prefix:*)` as any command starting with the prefix, and `Bash(command)` as that command only.
  const kharos = `/bin/sh "${ROOT}/scripts/kharos"`;
  const bash = (frontmatter(skill)['allowed-tools'] ?? '').split(', ').flatMap((rule) => {
    if (rule === 'Bash') return [':*'];
    const m = /^Bash\((.*)\)$/.exec(rule);
    return m ? [(m[1] as string).replaceAll('${CLAUDE_PLUGIN_ROOT}', ROOT)] : [];
  });
  const approved = (command: string) => bash.some((rule) => (rule.endsWith(':*') ? command.startsWith(rule.slice(0, -2)) : command === rule));
  for (const command of [`${kharos} env-check`, 'git rev-parse --show-toplevel', 'git ls-files']) assert.ok(approved(command), `runs ${command} unasked`);
  for (const command of ['git add .', 'git commit -m env', 'git push origin HEAD', 'gh pr create', `${kharos} run --repo x`, `${kharos} setup`, 'sh tools/cloud/bootstrap.sh', 'bash tools/cloud/bootstrap.sh']) {
    assert.ok(!approved(command), `${command} is not pre-approved`);
  }
});
