import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { DEFERRED_ENV, deferToPlugin, findPlugin, NO_DEFER_ENV } from '../src/defer.ts';
import { formatChecks, runDoctor, type DoctorDeps } from '../src/doctor.ts';
import type { ReleaseView } from '../src/release.ts';
import { HEADS_OK, sandbox, T0, WIDE, writeConfig } from './helpers.ts';

/**
 * Runs deferToPlugin in a process of its own, since a hand-over replaces the process. When it returns instead,
 * the process says so and exits 99.
 */
function handOver(w: World, argv: string[], opts: { env?: NodeJS.ProcessEnv; root?: string; input?: string } = {}) {
  const module = new URL('../src/defer.ts', import.meta.url).href;
  const script = `const { deferToPlugin } = await import(${JSON.stringify(module)});
deferToPlugin(${JSON.stringify(argv)}, process.env, ${JSON.stringify(opts.root ?? w.npmRoot)});
process.stdout.write('stayed guard:' + (process.env.${DEFERRED_ENV} ?? ''));
process.exitCode = 99;`;
  return spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', script], {
    env: opts.env ?? w.env,
    input: opts.input ?? '',
    encoding: 'utf8',
  });
}

function stayed(w: World, opts: Parameters<typeof handOver>[2] = {}, why?: string): void {
  const r = handOver(w, ['list'], opts);
  assert.deepEqual([r.status, r.stdout, r.stderr], [99, 'stayed guard:', ''], why);
  assert.equal(fs.existsSync(w.log), false, why);
}

interface World {
  home: string;
  npmRoot: string;
  pluginRoot: string;
  env: NodeJS.ProcessEnv;
  log: string;
}

/** A config dir with a kharos plugin whose launcher records what it was given, and an npm install beside it. */
function world(opts: { plugin?: boolean; exit?: number; version?: string } = {}): World {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-defer-'));
  const log = path.join(home, 'log');
  const npmRoot = path.join(home, 'lib', 'node_modules', 'kharos');
  fs.mkdirSync(npmRoot, { recursive: true });
  fs.writeFileSync(path.join(npmRoot, 'package.json'), JSON.stringify({ name: 'kharos', version: '0.6.0' }));
  const pluginRoot = path.join(home, '.claude', 'plugins', 'cache', 'kharos', 'kharos', opts.version ?? '0.6.1');
  if (opts.plugin !== false) {
    fs.mkdirSync(path.join(pluginRoot, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(pluginRoot, '.claude-plugin'), { recursive: true });
    fs.mkdirSync(path.join(pluginRoot, 'src'), { recursive: true });
    fs.writeFileSync(path.join(pluginRoot, 'src', 'cli.ts'), '');
    fs.writeFileSync(path.join(pluginRoot, 'package.json'), JSON.stringify({ name: 'kharos', version: opts.version ?? '0.6.1' }));
    fs.writeFileSync(path.join(pluginRoot, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'kharos' }));
    fs.writeFileSync(
      path.join(pluginRoot, 'scripts', 'kharos'),
      `#!/bin/sh\n{ echo "pid:$$"; echo "args:$#:$*"; echo "deferred:\${${DEFERRED_ENV}:-}"; echo "marker:\${MARKER:-}"; echo "stdin:$(cat)"; } > "${log}"\nexit ${opts.exit ?? 0}\n`,
      { mode: 0o755 },
    );
    fs.writeFileSync(
      path.join(home, '.claude', 'plugins', 'installed_plugins.json'),
      JSON.stringify({ version: 2, plugins: { 'kharos@kharos': [{ scope: 'user', installPath: pluginRoot, version: opts.version ?? '0.6.1' }] } }),
    );
  }
  return { home, npmRoot, pluginRoot, env: { HOME: home, PATH: process.env.PATH, MARKER: 'kept' }, log };
}

test('defer: the npm copy becomes the plugin copy, with the same arguments, environment, stdin and exit code', () => {
  const w = world({ exit: 3 });
  const r = handOver(w, ['send', 'two words'], { input: 'hello' });
  assert.equal(r.status, 3);
  assert.equal(r.stdout, '');
  const log = fs.readFileSync(w.log, 'utf8');
  assert.match(log, new RegExp(`^pid:${r.pid}$`, 'm'), 'the same process, so signals reach it');
  assert.match(log, /^args:2:send two words$/m);
  assert.match(log, /^marker:kept$/m);
  assert.match(log, /^deferred:1$/m);
  assert.match(log, /^stdin:hello$/m);
});

test('defer: a launcher that lost its executable bit still runs', () => {
  const w = world({ exit: 4 });
  fs.chmodSync(path.join(w.pluginRoot, 'scripts', 'kharos'), 0o644);
  assert.equal(handOver(w, ['list']).status, 4);
});

test('defer: without a usable plugin the npm copy runs itself, silently', () => {
  stayed(world({ plugin: false }), {}, 'no plugin');
  const other = world();
  fs.writeFileSync(path.join(other.pluginRoot, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'other' }));
  stayed(other, {}, 'not kharos');
  const noLauncher = world();
  fs.rmSync(path.join(noLauncher.pluginRoot, 'scripts'), { recursive: true });
  stayed(noLauncher, {}, 'no launcher');
  const noCli = world();
  fs.rmSync(path.join(noCli.pluginRoot, 'src'), { recursive: true });
  stayed(noCli, {}, 'no CLI');
  const garbage = world();
  fs.writeFileSync(path.join(garbage.home, '.claude', 'plugins', 'installed_plugins.json'), '{nope');
  stayed(garbage, {}, 'unreadable record');
});

test('defer: the plugin copy never hands over, and a handed-over command drops the guard', () => {
  const w = world();
  stayed(w, { root: w.pluginRoot }, 'the plugin copy is not the npm copy');
  stayed(w, { env: { ...w.env, [DEFERRED_ENV]: '1' } }, 'the guard stops a second hand-over');
});

test('defer: KHAROS_NO_DEFER=1 keeps the npm copy', () => {
  const w = world();
  stayed(w, { env: { ...w.env, [NO_DEFER_ENV]: '1' } });
});

/** A usable kharos plugin copy of `version` under the cache of `marketplace`, returning its root. */
function pluginCopy(w: World, marketplace: string, version: string): string {
  const root = path.join(w.home, '.claude', 'plugins', 'cache', marketplace, 'kharos', version);
  fs.cpSync(w.pluginRoot, root, { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'kharos', version }));
  return root;
}

test('defer: the newest of the recorded plugin installs is the one used', () => {
  const w = world({ version: '0.6.1' });
  const older = pluginCopy(w, 'kharos', '0.6.0');
  const newest = pluginCopy(w, 'fork', '0.10.0');
  const middle = pluginCopy(w, 'kharos', '0.9.0');
  const entry = (installPath: string) => ({ scope: 'user', installPath });
  fs.writeFileSync(
    path.join(w.home, '.claude', 'plugins', 'installed_plugins.json'),
    JSON.stringify({ version: 2, plugins: { 'kharos@kharos': [entry(older), entry(w.pluginRoot), entry(middle)], 'kharos@fork': [entry(newest)] } }),
  );
  assert.deepEqual(findPlugin(w.env), { version: '0.10.0', root: newest, marketplace: 'fork' });
  fs.rmSync(newest, { recursive: true });
  assert.deepEqual(findPlugin(w.env), { version: '0.9.0', root: middle, marketplace: 'kharos' }, 'an unusable newer copy is skipped');
  assert.equal(findPlugin({ ...w.env, CLAUDE_CONFIG_DIR: path.join(w.home, 'elsewhere') }), null);
});

function view(over: Partial<ReleaseView>): ReleaseView {
  return { installed: '0.6.1', install: { kind: 'plugin', marketplace: 'kharos' }, latest: '0.6.1', error: null, changes: null, npm: null, ...over };
}

function doctorText(release: ReleaseView, env: NodeJS.ProcessEnv = {}): string {
  const sb = sandbox();
  writeConfig(sb);
  const deps: DoctorDeps = {
    claudeVersion: () => '2.1.332 (Claude Code)',
    auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'pro', account: 'sha256:x' }),
    heads: () => HEADS_OK,
    ownerType: () => 'User',
    settings: () => ({ status: 'absent' }),
    hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
    managedPolicy: () => ({ status: 'absent', file: '/x' }),
    setupScript: () => ({ status: 'absent' }),
    repoRole: () => 'admin',
  };
  return formatChecks(runDoctor(sb.paths, { now: T0, env: { ...sb.env, ...env }, release }, deps), { verbose: true, look: WIDE });
}

test('doctor: warns when the plugin and the npm command are on different versions, with the update command of the older', () => {
  const npmOlder = doctorText(view({ npm: '0.6.0' }));
  assert.match(npmOlder, /warn {2}kharos copies: the plugin is 0\.6\.1 and the npm command is 0\.6\.0/);
  assert.match(npmOlder, /npm install -g kharos@0\.6\.1/);
  assert.doesNotMatch(npmOlder, /kharos npm/, 'the older npm command is told its update once');
  const pluginOlder = doctorText(view({ installed: '0.6.0', latest: '0.6.0', npm: '0.6.1' }));
  assert.match(pluginOlder, /warn {2}kharos copies: the plugin is 0\.6\.0 and the npm command is 0\.6\.1/);
  assert.match(pluginOlder, /claude plugin marketplace update kharos` and `claude plugin update kharos@kharos/);
});

test('doctor: from the npm command, the plugin found on disk is the other copy', () => {
  const text = doctorText(view({ installed: '0.6.0', latest: '0.6.0', install: { kind: 'npm' }, plugin: { version: '0.6.1', marketplace: 'kharos' } }));
  assert.match(text, /warn {2}kharos copies: the plugin is 0\.6\.1 and the npm command is 0\.6\.0/);
});

test('doctor: an older npm command is told to update to the latest release, and is not said to hand over', () => {
  const text = doctorText(view({ latest: '0.7.0', npm: '0.6.0' }));
  assert.match(text, /npm install -g kharos@0\.7\.0/);
  assert.doesNotMatch(text, /hands over/);
});

test('doctor: no warning when the versions agree or only one copy is installed', () => {
  assert.doesNotMatch(doctorText(view({ npm: '0.6.1' })), /warn {2}kharos copies/);
  assert.doesNotMatch(doctorText(view({})), /kharos copies/);
});

test('doctor: with KHAROS_NO_DEFER=1 the npm command is not said to hand over', () => {
  const bypass = { [NO_DEFER_ENV]: '1' };
  const same = doctorText(view({ npm: '0.6.1' }), bypass);
  assert.match(same, /info {2}kharos copies: the plugin and the npm command are both 0\.6\.1; KHAROS_NO_DEFER=1 keeps the npm command from handing over/);
  const pluginOlder = doctorText(view({ installed: '0.6.0', latest: '0.6.0', npm: '0.6.1' }), bypass);
  assert.match(pluginOlder, /warn {2}kharos copies: the plugin is 0\.6\.0 and the npm command is 0\.6\.1; KHAROS_NO_DEFER=1 keeps/);
  for (const text of [same, pluginOlder]) assert.doesNotMatch(text, /hands over/);
  assert.match(doctorText(view({ npm: '0.6.1' })), /the npm command hands over to the plugin/, 'without the bypass it does hand over');
});
