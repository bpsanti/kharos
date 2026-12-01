// Account detection for /kharos:setup: folders found by what they hold, asked who is logged in with a fake
// `claude auth status`, merged by account, named, and declared only on the person's confirmation. The fake
// creates a configuration in any folder it is asked about, as the real one does, so a folder it should not
// have been asked about shows it. No real account and no real claude are used.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { main } from '../src/cli.ts';
import { loadDeclared } from '../src/declared.ts';
import { detectAccounts, findConfigFolders, suggestName } from '../src/detect.ts';
import { accountsFile } from '../src/paths.ts';
import { captured } from './helpers.ts';

interface Home {
  dir: string;
  env: NodeJS.ProcessEnv;
  /** The folders `claude auth status` was run for: the CLAUDE_CONFIG_DIR, or `unset`. */
  asked: () => string[];
  run: (argv: string[]) => Promise<{ value: number; stdout: string; stderr: string }>;
}

function home(): Home {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-detect-')));
  const bin = path.join(dir, 'fake-bin', 'claude');
  const log = path.join(dir, 'fake-bin', 'calls.log');
  fs.mkdirSync(path.dirname(bin));
  // The login comes from a file of the test's own, never from .claude.json.
  fs.writeFileSync(
    bin,
    [
      '#!/bin/sh',
      `printf '%s\\n' "\${CLAUDE_CONFIG_DIR:-unset}" >> "${log}"`,
      'folder="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"',
      'if [ "$1" = auth ] && [ "$2" = status ]; then',
      '  if [ -f "$folder/test-login.json" ]; then cat "$folder/test-login.json"; grep -q \'"loggedIn":true\' "$folder/test-login.json"; exit $?; fi',
      '  mkdir -p "$folder/backups"; [ -f "$folder/.claude.json" ] || echo "{}" > "$folder/.claude.json"; : > "$folder/.claude.json.lock"',
      `  printf '%s\\n' '{"loggedIn":false,"authMethod":"none"}'; exit 1`,
      'fi',
      'exit 1',
    ].join('\n'),
    { mode: 0o755 },
  );
  const env: NodeJS.ProcessEnv = { HOME: dir, KHAROS_CLAUDE_BIN: bin, KHAROS_RELEASES_API: 'off', PATH: '/usr/bin:/bin' };
  return {
    dir,
    env,
    asked: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : []),
    run: (argv) => captured(() => main(argv, env, () => '')),
  };
}

/** A configuration folder as Claude Code leaves it, logged into `who` (email and organization), or logged out with null. */
function folder(h: Home, name: string, who: { email: string; org: string; orgName?: string; plan?: string } | null): string {
  const f = path.join(h.dir, name);
  fs.mkdirSync(path.join(f, 'projects'), { recursive: true });
  fs.writeFileSync(path.join(f, '.claude.json'), '{}');
  fs.writeFileSync(path.join(f, 'settings.json'), '{}');
  const login = who
    ? { loggedIn: true, authMethod: 'claude.ai', email: who.email, orgId: who.org, orgName: who.orgName ?? `${who.email}'s Organization`, subscriptionType: who.plan ?? 'max', configDirectory: f }
    : { loggedIn: false, authMethod: 'none' };
  fs.writeFileSync(path.join(f, 'test-login.json'), JSON.stringify(login));
  return f;
}

test('detect: folders are found by what they hold, at the top of the home directory only, and only those are asked', async () => {
  const h = home();
  const main = folder(h, '.claude', { email: 'me@example.com', org: 'org-me' });
  const work = folder(h, 'work-claude', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme Corp', plan: 'team' });
  const empty = path.join(h.dir, '.claude-empty');
  fs.mkdirSync(empty);
  const noConfig = path.join(h.dir, '.claude-notes');
  fs.mkdirSync(path.join(noConfig, 'projects'), { recursive: true });
  fs.writeFileSync(path.join(noConfig, 'settings.json'), '{}');
  fs.writeFileSync(path.join(h.dir, '.claude-file'), 'not a folder');
  fs.mkdirSync(path.join(h.dir, 'code'));
  const deep = folder(h, path.join('code', '.claude-deep'), { email: 'deep@example.com', org: 'org-deep' });

  assert.deepEqual(findConfigFolders(h.dir), [main, work], 'a folder not named .claude* counts; .claude* with no configuration does not; nothing deeper');
  const r = await h.run(['accounts', 'detect']);
  assert.equal(r.value, 0, r.stderr);
  assert.deepEqual(h.asked().sort(), ['unset', work].sort(), 'the default folder is asked with CLAUDE_CONFIG_DIR unset');
  for (const f of [empty, noConfig]) assert.deepEqual(fs.readdirSync(f).sort(), f === empty ? [] : ['projects', 'settings.json'], `${f} was not touched`);
  assert.ok(!fs.existsSync(path.join(deep, 'backups')));
  assert.match(r.stdout, /new account me: me@example\.com, organization me@example\.com's Organization, plan max; folder ~\/\.claude\n/);
  assert.match(r.stdout, /new account acme-corp: me@acme\.test, organization Acme Corp, plan team; folder ~\/work-claude\n/);
  assert.match(r.stdout, /folders outside the home directory, are not found: declare them with their folder, kharos accounts add <name> <folder>/);
  assert.match(r.stdout, /kharos accounts detect --declare 'me=.*\/\.claude,acme-corp=.*\/work-claude'\nnext: ask-accounts\n$/);
  assert.ok(!fs.existsSync(accountsFile(h.env)), 'nothing is written without the confirmation');
});

test('detect: the default folder counts with its configuration file beside it in the home directory', () => {
  const h = home();
  fs.mkdirSync(path.join(h.dir, '.claude'));
  assert.deepEqual(findConfigFolders(h.dir), []);
  fs.writeFileSync(path.join(h.dir, '.claude.json'), '{}');
  assert.deepEqual(findConfigFolders(h.dir), [path.join(h.dir, '.claude')]);
});

test('detect: folders are one account when their logins share both the organization and the email', () => {
  const h = home();
  const a = folder(h, '.claude-a', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme' });
  const b = folder(h, '.claude-b', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme' });
  folder(h, '.claude-c', { email: 'other@acme.test', org: 'org-acme', orgName: 'Acme' });
  folder(h, '.claude-d', { email: 'me@acme.test', org: 'org-side', orgName: 'Side Project' });
  const d = detectAccounts(h.env);
  const fresh = d.entries.filter((e) => e.state === 'new');
  assert.equal(fresh.length, 3, 'same organization with another email, or same email in another organization, is another account');
  const merged = fresh.find((e) => e.also.length) ?? assert.fail('the two folders of one account are one entry');
  assert.deepEqual([merged.folder, merged.also], [a, [b]]);
  assert.deepEqual(fresh.map((e) => e.name).sort(), ['acme', 'acme-other', 'side-project'], 'each name is unique');
});

test('detect: a name is suggested from the login, within the name rules', () => {
  const none = new Set<string>();
  assert.equal(suggestName({ email: 'Bruno.Santi@example.com', orgName: "bruno.santi@example.com's Organization" }, none), 'bruno-santi');
  assert.equal(suggestName({ email: 'me@acme.test', orgName: 'Ação Ágil Ltda.' }, none), 'acao-agil-ltda');
  assert.equal(suggestName({ email: 'me@acme.test', orgName: 'Acme' }, new Set(['acme'])), 'acme-me');
  assert.equal(suggestName({ email: 'me@acme.test', orgName: 'Acme' }, new Set(['acme', 'acme-me'])), 'acme-2');
  assert.equal(suggestName({ email: '42@numbers.test', orgName: '2024 Team' }, none), 'team');
  assert.equal(suggestName({ email: null, orgName: null }, none), 'account');
  const long = suggestName({ email: 'x@y.test', orgName: 'An Organization With A Very Long Name Indeed' }, none);
  assert.match(long, /^[a-z][a-z0-9-]{0,23}$/);
  assert.ok(!long.endsWith('-'));
});

test('detect: a logged-out folder is shown as such and is never declared', async () => {
  const h = home();
  const out = folder(h, '.claude-old', null);
  folder(h, '.claude-api', { email: 'x@example.com', org: 'org-x' });
  fs.writeFileSync(path.join(h.dir, '.claude-api', 'test-login.json'), JSON.stringify({ loggedIn: true, authMethod: 'api_key' }));
  const r = await h.run(['accounts', 'detect']);
  assert.match(r.stdout, /~\/\.claude-old: logged out; not declared\. To declare it later, log in there first: CLAUDE_CONFIG_DIR='.*\/\.claude-old' claude auth login/);
  assert.match(r.stdout, /~\/\.claude-api: logged in with api_key, not a claude\.ai account; not declared/);
  assert.match(r.stdout, /No new account to declare\.\nnext: none\n$/);
  const refused = await h.run(['accounts', 'detect', '--declare', `old=${out}`]);
  assert.equal(refused.value, 1);
  assert.match(refused.stderr, /is logged out; nothing was declared/);
  assert.ok(!fs.existsSync(accountsFile(h.env)));
});

test('detect: only what the person confirmed is declared, all or none, with the names they chose', async () => {
  const h = home();
  folder(h, '.claude', { email: 'me@example.com', org: 'org-me' });
  const work = folder(h, '.claude-work', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme' });
  const alt = folder(h, '.claude-alt', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme' });
  folder(h, '.claude-side', { email: 'me@side.test', org: 'org-side', orgName: 'Side' });

  const bad = await h.run(['accounts', 'detect', '--declare', `job=~/.claude-alt,Bad=~/.claude-side`]);
  assert.equal(bad.value, 1);
  assert.match(bad.stderr, /"Bad" is not an account name/);
  const twice = await h.run(['accounts', 'detect', '--declare', `job=${work},job2=${alt}`]);
  assert.match(twice.stderr, /same account as another folder of the list/);
  const elsewhere = await h.run(['accounts', 'detect', '--declare', 'x=/somewhere/else']);
  assert.match(elsewhere.stderr, /not a Claude Code folder found in .*kharos accounts add <name> <folder>/);
  assert.ok(!fs.existsSync(accountsFile(h.env)), 'a refused list declares nothing');

  const ok = await h.run(['accounts', 'detect', '--declare', 'job=~/.claude-alt']);
  assert.equal(ok.value, 0, ok.stderr);
  assert.match(ok.stdout, /^declared account job: .*\/\.claude-alt, me@acme\.test, organization Acme, plan max\n$/);
  assert.deepEqual(loadDeclared(h.env).accounts.map((a) => [a.name, a.folder]), [['job', alt]], 'another folder of the same account can be the one declared');
  const stored = fs.readFileSync(accountsFile(h.env), 'utf8');
  assert.doesNotMatch(stored, /example|acme\.test|org-|Acme/, 'only names and folders are kept');
});

test('detect: an existing declaration is never replaced; only what is new is offered', async () => {
  const h = home();
  const main = folder(h, '.claude', { email: 'me@example.com', org: 'org-me' });
  const work = folder(h, '.claude-work', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme' });
  folder(h, '.claude-work2', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme' });
  const side = folder(h, '.claude-side', { email: 'me@side.test', org: 'org-side', orgName: 'Side' });
  // An account declared under a folder outside the home directory is still known by its login.
  const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-outside-')));
  fs.writeFileSync(path.join(outside, '.claude.json'), '{}');
  fs.writeFileSync(path.join(outside, 'test-login.json'), JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', email: 'me@side.test', orgId: 'org-side', orgName: 'Side', subscriptionType: 'pro' }));
  for (const [n, f] of [['acme', work], ['personal', main], ['side', outside]] as const) assert.equal((await h.run(['accounts', 'add', n, f])).value, 0);
  const before = fs.readFileSync(accountsFile(h.env), 'utf8');

  const r = await h.run(['accounts', 'detect']);
  assert.match(r.stdout, /declared already as acme: .*folder ~\/\.claude-work; also logged in: ~\/\.claude-work2/);
  assert.match(r.stdout, /declared already as personal: .*folder ~\/\.claude\n/);
  assert.match(r.stdout, /declared already as side: .*; folder \/.*kharos-outside-[^;]*; also logged in: ~\/\.claude-side/);
  assert.match(r.stdout, /No new account to declare\.\nnext: none\n$/);

  for (const [pair, why] of [
    [`personal=${work}`, /declared already, as acme/],
    [`other=~/.claude-work2`, /declared already, as acme; nothing was declared, and a declaration is never replaced/],
    [`side2=${side}`, /declared already, as side/],
  ] as const) {
    const refused = await h.run(['accounts', 'detect', '--declare', pair]);
    assert.equal(refused.value, 1, pair);
    assert.match(refused.stderr, why);
  }
  assert.equal(fs.readFileSync(accountsFile(h.env), 'utf8'), before, 'the declaration is unchanged');

  // A new account next to declared ones: only it is offered, under a name no declared account has.
  folder(h, '.claude-new', { email: 'new@acme.test', org: 'org-acme', orgName: 'Acme' });
  const more = await h.run(['accounts', 'detect']);
  assert.match(more.stdout, /new account acme-new: new@acme\.test/);
  assert.match(more.stdout, /--declare 'acme-new=.*\/\.claude-new'\nnext: ask-accounts\n$/);
  const taken = await h.run(['accounts', 'detect', '--declare', 'acme=~/.claude-new']);
  assert.match(taken.stderr, /an account "acme" is declared already .*a declaration is never replaced/);
  assert.equal(fs.readFileSync(accountsFile(h.env), 'utf8'), before);
  assert.equal((await h.run(['accounts', 'detect', '--declare', 'acme-new=~/.claude-new'])).value, 0);
  assert.deepEqual(loadDeclared(h.env).accounts.map((a) => a.name), ['acme', 'personal', 'side', 'acme-new']);
});

test('detect: the printed --declare line declares a folder with a space as it is, and a folder with a comma is sent to accounts add', async () => {
  const h = home();
  const spaced = folder(h, 'Claude Work', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme' });
  const comma = folder(h, 'claude,side', { email: 'me@side.test', org: 'org-side', orgName: 'Side' });
  const r = await h.run(['accounts', 'detect']);
  assert.equal(r.value, 0, r.stderr);
  assert.match(r.stdout, /new account side: .*; its folder name has a comma, which --declare cannot take: declare it with kharos accounts add side '.*\/claude,side'\n/);
  const line = /^To declare what the person confirmed: kharos accounts detect --declare '([^']*)'$/m.exec(r.stdout);
  assert.ok(line, r.stdout);
  assert.equal(line[1], `acme=${spaced}`, 'the comma folder is left out of the line');
  const ok = await h.run(['accounts', 'detect', '--declare', line[1] as string]);
  assert.equal(ok.value, 0, ok.stderr);
  assert.deepEqual(loadDeclared(h.env).accounts.map((a) => [a.name, a.folder]), [['acme', spaced]]);
  const refused = await h.run(['accounts', 'detect', '--declare', `side=${comma}`]);
  assert.equal(refused.value, 1);
  assert.match(refused.stderr, /"side" is not one, and nothing was declared\. A folder whose name has a comma is declared with kharos accounts add <name> <folder>/);
  assert.equal(loadDeclared(h.env).accounts.length, 1);
});

test('detect: an account with a comma folder is offered under its other folder, and one with only comma folders is not offered to --declare', async () => {
  const h = home();
  folder(h, 'a,work', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme' });
  const plain = folder(h, 'b-work', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme' });
  const r = await h.run(['accounts', 'detect']);
  assert.equal(r.value, 0, r.stderr);
  assert.match(r.stdout, /new account acme: .*; folder ~\/b-work; also logged in: ~\/a,work\n/);
  assert.match(r.stdout, /--declare 'acme=.*\/b-work'\nnext: ask-accounts\n$/);
  assert.equal((await h.run(['accounts', 'detect', '--declare', `acme=${plain}`])).value, 0);
  assert.deepEqual(loadDeclared(h.env).accounts.map((a) => [a.name, a.folder]), [['acme', plain]]);

  const only = home();
  folder(only, 'c,side', { email: 'me@side.test', org: 'org-side', orgName: 'Side' });
  const o = await only.run(['accounts', 'detect']);
  assert.equal(o.value, 0, o.stderr);
  assert.match(o.stdout, /new account side: .*declare it with kharos accounts add side '.*\/c,side'\n/);
  assert.match(o.stdout, /No new account can be declared with --declare: declare the ones above with kharos accounts add, as shown\.\nnext: none\n$/);
  assert.doesNotMatch(o.stdout, /No new account to declare\./);
});

test('detect: with KHAROS_HOME set, accounts are shown and none is declared', async () => {
  const h = home();
  folder(h, '.claude-work', { email: 'me@acme.test', org: 'org-acme', orgName: 'Acme' });
  h.env.KHAROS_HOME = path.join(h.dir, 'kh');
  const r = await h.run(['accounts', 'detect']);
  assert.match(r.stdout, /KHAROS_HOME is set.*\nnext: none\n$/s);
  assert.equal((await h.run(['accounts', 'detect', '--declare', 'acme=~/.claude-work'])).value, 1);
});

test('detect: --declare goes only with detect', async () => {
  const h = home();
  const r = await h.run(['accounts', 'add', 'x', '~/.claude', '--declare', 'x=~/.claude']);
  assert.equal(r.value, 1);
  assert.match(r.stderr, /--declare goes only with detect/);
});
