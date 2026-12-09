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

/** The real call with stdin from /dev/null, so the fake launcher's `cat` does not wait on the test runner's. */
const quiet = ((cmd: string, args: string[], o: { env: NodeJS.ProcessEnv }) =>
  spawnSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], env: o.env })) as unknown as typeof spawnSync;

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
    fs.writeFileSync(path.join(pluginRoot, 'package.json'), JSON.stringify({ name: 'kharos', version: opts.version ?? '0.6.1' }));
    fs.writeFileSync(path.join(pluginRoot, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'kharos' }));
    fs.writeFileSync(
      path.join(pluginRoot, 'scripts', 'kharos'),
      `#!/bin/sh\n{ echo "args:$*"; echo "deferred:\${${DEFERRED_ENV}:-}"; echo "marker:\${MARKER:-}"; echo "stdin:$(cat)"; } > "${log}"\nexit ${opts.exit ?? 0}\n`,
      { mode: 0o755 },
    );
    fs.writeFileSync(
      path.join(home, '.claude', 'plugins', 'installed_plugins.json'),
      JSON.stringify({ version: 2, plugins: { 'kharos@kharos': [{ scope: 'user', installPath: pluginRoot, version: opts.version ?? '0.6.1' }] } }),
    );
  }
  return { home, npmRoot, pluginRoot, env: { HOME: home, PATH: process.env.PATH, MARKER: 'kept' }, log };
}

test('defer: the npm copy hands over to the plugin with the same arguments, environment, stdin and exit code', () => {
  const w = world({ exit: 3 });
  const code = deferToPlugin(['list', '--json'], w.env, w.npmRoot, quiet);
  assert.equal(code, 3);
  const log = fs.readFileSync(w.log, 'utf8');
  assert.match(log, /^args:list --json$/m);
  assert.match(log, /^marker:kept$/m);
  assert.match(log, new RegExp(`^deferred:1$`, 'm'));
});

test('defer: stdin reaches the plugin copy', () => {
  const w = world();
  const input = path.join(w.home, 'in');
  fs.writeFileSync(input, 'hello');
  const fd = fs.openSync(input, 'r');
  // The same call as the real one, with a file as stdin where the process would hand its own down.
  const run = ((cmd: string, args: string[], o: { env: NodeJS.ProcessEnv }) => spawnSync(cmd, args, { stdio: [fd, 'inherit', 'inherit'], env: o.env })) as unknown as typeof spawnSync;
  const r = deferToPlugin(['x'], w.env, w.npmRoot, run);
  fs.closeSync(fd);
  assert.equal(r, 0);
  assert.match(fs.readFileSync(w.log, 'utf8'), /^stdin:hello$/m);
});

test('defer: without the plugin, or with one that is not kharos or has no launcher, the npm copy runs itself, silently', () => {
  const none = world({ plugin: false });
  assert.equal(deferToPlugin(['list'], none.env, none.npmRoot, quiet), null);
  const broken = world();
  fs.writeFileSync(path.join(broken.pluginRoot, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'other' }));
  assert.equal(deferToPlugin(['list'], broken.env, broken.npmRoot, quiet), null);
  const noLauncher = world();
  fs.rmSync(path.join(noLauncher.pluginRoot, 'scripts'), { recursive: true });
  assert.equal(deferToPlugin(['list'], noLauncher.env, noLauncher.npmRoot, quiet), null);
  const garbage = world();
  fs.writeFileSync(path.join(garbage.home, '.claude', 'plugins', 'installed_plugins.json'), '{nope');
  assert.equal(deferToPlugin(['list'], garbage.env, garbage.npmRoot, quiet), null);
  assert.equal(fs.existsSync(none.log), false);
});

test('defer: the plugin copy and a git install never hand over, and a hand-over never loops', () => {
  const w = world();
  assert.equal(deferToPlugin(['list'], w.env, w.pluginRoot, quiet), null, 'the plugin copy is not the npm copy');
  assert.equal(deferToPlugin(['list'], { ...w.env, [DEFERRED_ENV]: '1' }, w.npmRoot, quiet), null, 'the guard stops a second hand-over');
});

test('defer: KHAROS_NO_DEFER=1 keeps the npm copy', () => {
  const w = world();
  assert.equal(deferToPlugin(['list'], { ...w.env, [NO_DEFER_ENV]: '1' }, w.npmRoot, quiet), null);
  assert.equal(fs.existsSync(w.log), false);
  assert.equal(deferToPlugin(['list'], w.env, w.npmRoot, quiet), 0, 'unset, it hands over');
});

test('defer: a launcher that cannot start falls back to the npm copy', () => {
  const w = world();
  fs.chmodSync(path.join(w.pluginRoot, 'scripts', 'kharos'), 0o644);
  assert.equal(deferToPlugin(['list'], w.env, w.npmRoot, quiet), null);
});

test('defer: the newest of the recorded plugin installs is the one used', () => {
  const w = world({ version: '0.6.1' });
  assert.equal(findPlugin(w.env)?.version, '0.6.1');
  assert.equal(findPlugin({ ...w.env, CLAUDE_CONFIG_DIR: path.join(w.home, 'elsewhere') }), null);
});

function view(over: Partial<ReleaseView>): ReleaseView {
  return { installed: '0.6.1', install: { kind: 'plugin', marketplace: 'kharos' }, latest: '0.6.1', error: null, changes: null, npm: null, ...over };
}

function doctorText(release: ReleaseView): string {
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
  return formatChecks(runDoctor(sb.paths, { now: T0, env: sb.env, release }, deps), { verbose: true, look: WIDE });
}

test('doctor: warns when the plugin and the npm command are on different versions, with the update command of the older', () => {
  const npmOlder = doctorText(view({ npm: '0.6.0' }));
  assert.match(npmOlder, /warn {2}kharos copies: the plugin is 0\.6\.1 and the npm command is 0\.6\.0/);
  assert.match(npmOlder, /npm install -g kharos@0\.6\.1/);
  const pluginOlder = doctorText(view({ installed: '0.6.0', latest: '0.6.0', npm: '0.6.1' }));
  assert.match(pluginOlder, /warn {2}kharos copies: the plugin is 0\.6\.0 and the npm command is 0\.6\.1/);
  assert.match(pluginOlder, /claude plugin marketplace update kharos` and `claude plugin update kharos@kharos/);
});

test('doctor: from the npm command, the plugin found on disk is the other copy', () => {
  const text = doctorText(view({ installed: '0.6.0', latest: '0.6.0', install: { kind: 'npm' }, plugin: { version: '0.6.1', marketplace: 'kharos' } }));
  assert.match(text, /warn {2}kharos copies: the plugin is 0\.6\.1 and the npm command is 0\.6\.0/);
});

test('doctor: no warning when the versions agree or only one copy is installed', () => {
  assert.doesNotMatch(doctorText(view({ npm: '0.6.1' })), /warn {2}kharos copies/);
  assert.doesNotMatch(doctorText(view({})), /kharos copies/);
});
