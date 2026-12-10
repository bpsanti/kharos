// The cloud environment of this repository (.kharos/environment.json and tools/cloud/): the setup script with fake
// npm, go and no-mistakes, and the no-mistakes provider plugin with a fake gh. Nothing reaches the network, and
// nothing outside a temporary folder is written.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseDeclaration } from '../src/declaration.ts';
import { checkDraft } from '../src/draft.ts';
import { stampedScript } from '../src/setup-hook.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = fs.readFileSync(path.join(ROOT, 'tools/cloud/bootstrap.sh'), 'utf8');
const PLUGIN = path.join(ROOT, 'tools/cloud/nm-gh-rest');
const PINNED = /^no_mistakes=(v\d+\.\d+\.\d+)$/m.exec(SCRIPT)?.[1] ?? '';

/** A cloud machine in a temporary folder: a clone, the tools the script calls, and what each call was. */
function machine() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-cloud-')));
  const at = (...p: string[]) => path.join(dir, ...p);
  for (const d of ['bin', 'local', 'home', 'user/kharos/tools/cloud', 'stamps', 'elsewhere']) fs.mkdirSync(at(d), { recursive: true });
  const moved = (text: string) => text.replaceAll('/usr/local/bin', at('local')).replaceAll('/home/user', at('user')).replaceAll('/var/tmp/', `${at('stamps')}/`);
  const clone = at('user/kharos');
  fs.writeFileSync(path.join(clone, 'tools/cloud/bootstrap.sh'), moved(SCRIPT), { mode: 0o755 });
  fs.copyFileSync(PLUGIN, path.join(clone, 'tools/cloud/nm-gh-rest'));
  const tool = (file: string, body: string) => fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  tool(at('bin/npm'), `echo "npm $* in $PWD" >> "${at('calls')}"`);
  tool(at('bin/go'), `echo "go $*" >> "${at('calls')}"\nprintf '#!/bin/sh\\necho "no-mistakes version %s (unknown) unknown"\\n' "\${2##*@}" > "$GOBIN/no-mistakes"\nchmod +x "$GOBIN/no-mistakes"`);
  const run = (file: string, o: { uid?: number; remote?: boolean; cwd?: string } = {}) => {
    tool(at('bin/id'), `echo ${o.uid ?? 0}`);
    const env = { PATH: `${at('bin')}:${process.env.PATH}`, HOME: at('home'), ...(o.remote ? { CLAUDE_CODE_REMOTE: 'true', CLAUDE_PROJECT_DIR: clone } : {}) };
    return spawnSync('bash', [file], { cwd: o.cwd ?? clone, env, encoding: 'utf8' });
  };
  return {
    at, clone, run, tool,
    inClone: path.join(clone, 'tools/cloud/bootstrap.sh'),
    /** The script as the platform runs it: pasted with kharos's stamp line, from a folder of its own. */
    pasted: () => (fs.writeFileSync(at('elsewhere/setup.sh'), moved(stampedScript(SCRIPT))), at('elsewhere/setup.sh')),
    calls: () => (fs.existsSync(at('calls')) ? fs.readFileSync(at('calls'), 'utf8').trim().split('\n') : []),
    config: at('home/.no-mistakes/config.yaml'),
  };
}

const GO_INSTALL = `go install github.com/kunchenguid/no-mistakes/cmd/no-mistakes@${PINNED}`;

test('cloud environment: the declaration and its script are ready, on Limited network with no host and no variable', () => {
  const check = checkDraft(ROOT);
  assert.ok(check.ok, check.lines.join('\n'));
  const d = parseDeclaration(fs.readFileSync(path.join(ROOT, '.kharos/environment.json'), 'utf8'));
  assert.equal(d.setup_script, 'tools/cloud/bootstrap.sh');
  assert.deepEqual(d.network, { access: 'limited', hosts: [] });
  assert.deepEqual(d.variables, []);
});

test('cloud environment: the script names the plugin it installs, so a cached environment never keeps an old one', () => {
  const sha = crypto.createHash('sha256').update(fs.readFileSync(PLUGIN)).digest('hex');
  // Owned byte contract: the platform's environment cache and kharos's stamp are keyed on the script's exact text,
  // so the script must change whenever the plugin does.
  assert.ok(SCRIPT.includes(`\n# ${sha}\n`), `tools/cloud/nm-gh-rest changed: write its SHA-256, ${sha}, in tools/cloud/bootstrap.sh`);
});

test('cloud environment: in a session, the script installs the dependencies, the pinned no-mistakes and the plugin, once', () => {
  const m = machine();
  const first = m.run(m.inClone, { remote: true });
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(m.calls(), [`npm ci in ${m.clone}`, GO_INSTALL]);
  assert.deepEqual(fs.readFileSync(m.at('local/nm-gh-rest')), fs.readFileSync(PLUGIN));
  assert.equal(fs.statSync(m.at('local/nm-gh-rest')).mode & 0o777, 0o755);
  assert.match(fs.readFileSync(m.config, 'utf8'), new RegExp(`^provider_plugins:\n  gh-rest:\n    command: ${m.at('local/nm-gh-rest')}\n    hosts: \\["github\\.com"\\]\n$`, 'm'));

  // Again on the same machine: the installed version is kept, and so is a configuration the session changed.
  fs.writeFileSync(m.config, 'agent: claude\n');
  assert.equal(m.run(m.inClone, { remote: true }).status, 0);
  assert.equal(m.calls().filter((c) => c === GO_INSTALL).length, 1);
  assert.equal(fs.readFileSync(m.config, 'utf8'), 'agent: claude\n');

  // Another version is replaced by the pinned one.
  m.tool(m.at('local/no-mistakes'), 'echo "no-mistakes version v1.0.0 (unknown) unknown"');
  assert.equal(m.run(m.inClone, { remote: true }).status, 0);
  assert.equal(m.calls().filter((c) => c === GO_INSTALL).length, 2);
});

test('cloud environment: pasted, the script finds the clone, sets the machine up and leaves the stamp', () => {
  const m = machine();
  const r = m.run(m.pasted(), { cwd: m.at('elsewhere') });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(m.calls(), [`npm ci in ${m.clone}`, GO_INSTALL]);
  assert.ok(fs.existsSync(m.config));
  assert.equal(fs.readdirSync(m.at('stamps')).length, 1);

  // An environment shared with another repository: nothing is set up, and no stamp says it was.
  const other = machine();
  fs.rmSync(other.clone, { recursive: true });
  const none = other.run(other.pasted(), { cwd: other.at('elsewhere') });
  assert.equal(none.status, 0, none.stderr);
  assert.match(none.stdout, /no clone of kharos found/);
  assert.deepEqual([other.calls(), fs.readdirSync(other.at('stamps')), fs.readdirSync(other.at('home'))], [[], [], []]);
});

test("cloud environment: on a person's machine the script changes nothing, as root too", () => {
  for (const uid of [1000, 0]) {
    const m = machine();
    const r = m.run(m.inClone, { uid });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /not a Claude Code cloud session: nothing was changed/);
    assert.deepEqual([m.calls(), fs.readdirSync(m.at('home')), fs.readdirSync(m.at('local'))], [[], [], []]);
  }
});

test('cloud environment: a step that fails fails the script, and the plugin is not configured without no-mistakes', () => {
  const m = machine();
  m.tool(m.at('bin/go'), 'exit 1');
  assert.notEqual(m.run(m.inClone, { remote: true }).status, 0);
  assert.equal(fs.existsSync(m.config), false);
});

/** Runs the plugin as no-mistakes does, over a fake gh that answers `METHOD path` from `routes` and fails on any other. */
function plugin(routes: Record<string, unknown>, ...args: string[]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-plugin-'));
  fs.writeFileSync(path.join(dir, 'routes.json'), JSON.stringify(routes));
  fs.writeFileSync(
    path.join(dir, 'gh.cjs'),
    `const fs = require('node:fs');
const [api, , method, , , url] = process.argv.slice(2);
const routes = JSON.parse(fs.readFileSync(__dirname + '/routes.json', 'utf8'));
const input = process.argv.includes('--input') ? JSON.parse(fs.readFileSync(0, 'utf8')) : null;
fs.appendFileSync(__dirname + '/calls', JSON.stringify({ call: method + ' ' + url, input }) + '\\n');
const answer = api === 'api' ? routes[method + ' ' + url] : undefined;
if (answer === undefined) { process.stderr.write('HTTP 404: ' + url); process.exit(1); }
process.stdout.write(typeof answer === 'string' ? answer : JSON.stringify(answer));
`,
  );
  fs.writeFileSync(path.join(dir, 'gh'), `#!/bin/sh\nexec "${process.execPath}" "${dir}/gh.cjs" "$@"\n`, { mode: 0o755 });
  const context = ['--plugin=gh-rest', '--repo=example/demo', '--host=github.com', '--raw-host=github.com', '--remote-url=https://github.com/example/demo', '--json'];
  const r = spawnSync(PLUGIN, [...args, ...context], { encoding: 'utf8', input: '', env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir } });
  assert.notEqual(r.stdout, '', r.stderr);
  const calls = fs.existsSync(path.join(dir, 'calls')) ? fs.readFileSync(path.join(dir, 'calls'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  return { code: r.status, out: JSON.parse(r.stdout), calls };
}

const SHA = 'a'.repeat(40);
const FOOTER = '\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_';
const pull = (over: Record<string, unknown> = {}) => ({ number: 7, html_url: 'https://github.com/example/demo/pull/7', head: { ref: 'fix', sha: SHA }, base: { ref: 'main' }, state: 'open', merged: false, title: 'fix: x', body: `Text${FOOTER}`, ...over });
const PR = { number: 7, url: 'https://github.com/example/demo/pull/7', head_branch: 'fix', base_branch: 'main', head_sha: SHA };
const checkRun = (id: number, over: Record<string, unknown> = {}) => ({ id, name: `check ${id}`, head_sha: SHA, check_suite: { id: 1 }, status: 'completed', conclusion: 'success', html_url: `https://github.com/example/demo/runs/${id}`, started_at: '2026-12-10T10:00:00Z', completed_at: '2026-12-10T10:01:00Z', ...over });
const RUNS = (page: number) => `GET repos/example/demo/commits/${SHA}/check-runs?per_page=100&page=${page}`;
const WORKFLOWS = `GET repos/example/demo/actions/runs?head_sha=${SHA}&per_page=100&page=1`;
const NO_WORKFLOW = { total_count: 0, workflow_runs: [] };
const STATUSES = `GET repos/example/demo/commits/${SHA}/status?per_page=100&page=1`;
const NO_STATUS = { state: 'pending', total_count: 0, statuses: [] };

test('cloud plugin: the handshake serves only a repository this credential can push to, with no optional capability', () => {
  assert.deepEqual(plugin({ 'GET repos/example/demo': { permissions: { push: true } } }, 'status').out, { protocol_version: 1, capabilities: {}, max_pr_body_chars: 65000 });
  for (const repo of [{ permissions: { push: false } }, {}]) {
    const r = plugin({ 'GET repos/example/demo': repo }, 'status');
    assert.equal(r.code, 1);
    assert.match(r.out.error.message, /cannot push to example\/demo/);
  }
});

test('cloud plugin: finds, creates, updates and reads a pull request, without the footer the proxy adds', () => {
  const list = 'GET repos/example/demo/pulls?state=open&head=example%3Afix&base=main';
  assert.deepEqual(plugin({ [list]: [pull()] }, 'pr', 'find', '--head=fix', '--base=main').out, { pr: PR });
  assert.deepEqual(plugin({ [list]: [] }, 'pr', 'find', '--head=fix', '--base=main').out, { pr: null });
  // An answer that is not a list is no "there is none", which would open a second pull request.
  for (const bad of ['', 'null']) assert.equal(plugin({ [list]: bad }, 'pr', 'find', '--head=fix', '--base=main').code, 1);

  const body = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-body-')), 'body.md');
  fs.writeFileSync(body, `New text${FOOTER}\n`);
  const made = plugin({ 'POST repos/example/demo/pulls': pull() }, 'pr', 'create', '--head=fix', '--base=main', '--title=-fix: x', `--body-file=${body}`);
  assert.deepEqual(made.out, { pr: PR });
  assert.deepEqual(made.calls[0].input, { title: '-fix: x', head: 'fix', base: 'main', body: 'New text', draft: false });
  const kept = plugin({ 'PATCH repos/example/demo/pulls/7': pull() }, 'pr', 'update', '7', `--body-file=${body}`);
  assert.deepEqual([kept.out, kept.calls[0].input], [{ pr: PR }, { body: 'New text' }]);

  const view = (over: Record<string, unknown>) => plugin({ 'GET repos/example/demo/pulls/7': pull(over) }, 'pr', 'view', '7').out;
  assert.deepEqual(view({}), { pr: PR, state: 'open', title: 'fix: x', body: 'Text' });
  assert.equal(view({ state: 'closed', merged: true }).state, 'merged');
  assert.equal(view({ state: 'closed' }).state, 'closed');
  assert.equal(view({ body: null }).body, '');
});

test('cloud plugin: only a check that ended well passes', () => {
  const cases = [
    [{ conclusion: 'success' }, 'pass'],
    [{ conclusion: 'neutral' }, 'skipping'],
    [{ conclusion: 'skipped' }, 'skipping'],
    [{ conclusion: 'cancelled' }, 'cancel'],
    ...['failure', 'timed_out', 'action_required', 'startup_failure', 'stale', 'a_new_one', null].map((conclusion) => [{ conclusion }, 'fail'] as const),
    ...['queued', 'in_progress', 'waiting', 'a_new_one'].map((status) => [{ status, conclusion: null, completed_at: null }, 'pending'] as const),
  ] as const;
  const runs = cases.map(([over], i) => checkRun(i + 1, over));
  const statuses = ['success', 'pending', 'failure', 'error', 'a_new_one'].map((state) => ({ context: `ci/${state}`, state, target_url: null }));
  const r = plugin({ [WORKFLOWS]: NO_WORKFLOW, [RUNS(1)]: { total_count: runs.length, check_runs: runs }, [STATUSES]: { total_count: 5, statuses } }, 'pr', 'checks', '7', `--head-sha=${SHA}`);
  assert.deepEqual(r.out.checks.map((c: { bucket: string }) => c.bucket), [...cases.map(([, bucket]) => bucket), 'pass', 'pending', 'fail', 'fail', 'fail']);
  assert.deepEqual(r.out.checks[0], { name: 'check 1', id: '1', head_sha: SHA, bucket: 'pass', state: 'SUCCESS', link: 'https://github.com/example/demo/runs/1', started_at: '2026-12-10T10:00:00Z', completed_at: '2026-12-10T10:01:00Z' });

  // Without --head-sha, the checks are those of the pull request's head.
  const head = plugin({ 'GET repos/example/demo/pulls/7': pull(), [WORKFLOWS]: NO_WORKFLOW, [RUNS(1)]: { total_count: 0, check_runs: [] }, [STATUSES]: NO_STATUS }, 'pr', 'checks', '7');
  assert.deepEqual(head.out, { checks: [] });
});

test('cloud plugin: a failure on a later page of checks is reported', () => {
  const runs = Array.from({ length: 101 }, (_, i) => checkRun(i + 1, i === 100 ? { conclusion: 'failure' } : {}));
  const later = `GET repos/example/demo/commits/${SHA}/status?per_page=100&page=2`;
  const statuses = Array.from({ length: 101 }, (_, i) => ({ context: `ci/${i}`, state: i === 100 ? 'failure' : 'success' }));
  const r = plugin(
    {
      [WORKFLOWS]: NO_WORKFLOW,
      [RUNS(1)]: { total_count: 101, check_runs: runs.slice(0, 100) },
      [RUNS(2)]: { total_count: 101, check_runs: runs.slice(100) },
      [STATUSES]: { total_count: 101, statuses: statuses.slice(0, 100) },
      [later]: { total_count: 101, statuses: statuses.slice(100) },
    },
    'pr', 'checks', '7', `--head-sha=${SHA}`,
  );
  assert.deepEqual(r.out.checks.filter((c: { bucket: string }) => c.bucket === 'fail').map((c: { name: string }) => c.name), ['check 101', 'ci/100']);
});

test('cloud plugin: a check run counts until a later run of the same workflow, for the same event, replaces it', () => {
  // Each check run as [id, suite, what it ended with, or null while it runs]; all have one name, as the required check has.
  type Run = [number, number, string | null];
  const buckets = (workflows: [suite: number, workflow: number, event: string][], runs: Run[]) => {
    const r = plugin(
      {
        [WORKFLOWS]: { total_count: workflows.length, workflow_runs: workflows.map(([check_suite_id, workflow_id, event]) => ({ check_suite_id, workflow_id, event })) },
        [RUNS(1)]: { total_count: runs.length, check_runs: runs.map(([id, suite, conclusion]) => checkRun(id, { name: 'check', check_suite: { id: suite }, conclusion, status: conclusion === null ? 'in_progress' : 'completed' })) },
        [STATUSES]: NO_STATUS,
      },
      'pr', 'checks', '7', `--head-sha=${SHA}`,
    );
    assert.equal(r.code, 0, JSON.stringify(r.out));
    return r.out.checks.map((c: { id: string; bucket: string }) => `${c.id} ${c.bucket}`).sort();
  };
  const same: [number, number, string][] = [[1, 50, 'pull_request'], [2, 50, 'pull_request']];
  // GitHub lists the newest first; the order must not matter.
  for (const order of [(r: Run[]) => r, (r: Run[]) => r.toReversed()]) {
    assert.deepEqual(buckets(same, order([[11, 1, 'failure'], [12, 2, 'success']])), ['12 pass'], 'a replaced failure is dropped');
    assert.deepEqual(buckets(same, order([[11, 1, 'success'], [12, 2, 'failure']])), ['12 fail'], 'a later failure stays');
    assert.deepEqual(buckets(same, order([[11, 1, 'success'], [12, 2, null]])), ['12 pending'], 'a later run in progress is not a pass');
    assert.deepEqual(buckets([[1, 50, 'pull_request'], [2, 51, 'pull_request']], order([[11, 1, 'failure'], [12, 2, 'success']])), ['11 fail', '12 pass'], 'another workflow');
    assert.deepEqual(buckets([[1, 50, 'push'], [2, 50, 'pull_request']], order([[11, 1, 'failure'], [12, 2, 'success']])), ['11 fail', '12 pass'], 'another event');
    assert.deepEqual(buckets(same, order([[11, 1, 'failure'], [12, 1, 'success']])), ['11 fail', '12 pass'], 'two jobs of one workflow run');
    assert.deepEqual(buckets(same, order([[12, 2, 'success'], [13, 1, 'failure']])), ['13 fail'], 'an earlier workflow run, run again later');
    assert.deepEqual(buckets([], order([[11, 1, 'failure'], [12, 2, 'success'], [13, 2, 'success']])), ['11 fail', '12 pass', '13 pass'], 'no known workflow');
    assert.deepEqual(buckets([[2, 50, 'pull_request']], order([[11, 1, 'failure'], [12, 2, 'success']])), ['11 fail', '12 pass'], 'one known workflow');
  }
});

test('cloud plugin: checks that cannot all be read are an error, never a shorter list', () => {
  const ok = { total_count: 1, check_runs: [checkRun(1)] };
  const { conclusion: _, ...unreadable } = checkRun(1);
  for (const [why, routes] of [
    ['no answer', { [STATUSES]: NO_STATUS }],
    ['an empty answer', { [RUNS(1)]: '', [STATUSES]: NO_STATUS }],
    ['no list', { [RUNS(1)]: {}, [STATUSES]: NO_STATUS }],
    ['a check with no conclusion field', { [RUNS(1)]: { total_count: 1, check_runs: [unreadable] }, [STATUSES]: NO_STATUS }],
    ['a page that cannot be read', { [RUNS(1)]: { total_count: 2, check_runs: [checkRun(1)] }, [STATUSES]: NO_STATUS }],
    ['fewer checks than GitHub counts', { [RUNS(1)]: { total_count: 2, check_runs: [checkRun(1)] }, [RUNS(2)]: { total_count: 2, check_runs: [] }, [STATUSES]: NO_STATUS }],
    ['statuses that cannot be read', { [RUNS(1)]: ok }],
    ['workflow runs that cannot be read', { [WORKFLOWS]: '', [RUNS(1)]: ok, [STATUSES]: NO_STATUS }],
  ] as [string, Record<string, unknown>][]) {
    const r = plugin({ [WORKFLOWS]: NO_WORKFLOW, ...routes }, 'pr', 'checks', '7', `--head-sha=${SHA}`);
    assert.equal(r.code, 1, why);
    assert.deepEqual(Object.keys(r.out), ['error'], why);
    assert.notEqual(r.out.error.message, '', why);
  }
});
