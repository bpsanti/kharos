import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CommandError } from '../src/commands.ts';
import { loadConfig } from '../src/config.ts';
import { DECLARATION_PATH } from '../src/declaration.ts';
import { runDoctor, type DoctorDeps } from '../src/doctor.ts';
import { draftFolder, offerToken, prepareDraft, readDraft, saveDraft, showDraft, type Clone, type DraftDeps } from '../src/env-pr.ts';
import { ghForge, openPullRequest, pullRequestRestReader, type Forge, type Gh, type GhResult, type PullRequestReader, type PullRequestState, type RepoSnapshot } from '../src/forge.ts';
import { writeJsonAtomic } from '../src/fsutil.ts';
import { loadLocal, localFile } from '../src/local-env.ts';
import type { ManagedPolicy } from '../src/managed-policy.ts';
import { resolvePaths, type Paths } from '../src/paths.ts';
import type { RemoteHeads } from '../src/repo.ts';
import { formatSetup, parseScheduleView, runSetup, type SetupInput } from '../src/setup.ts';
import { main } from '../src/cli.ts';
import { assertListFits, captured, frontmatter, HEADS_OK, listOf, sandbox, T0, type Sandbox, WIDE } from './helpers.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ME = 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const NO_POLICY: ManagedPolicy = { status: 'absent', file: '/home/person/.claude/remote-settings.json' };
const LISTED = ['Available environments:', '- demo (id: env_01DEMO, kind: anthropic_cloud)', '- Default (id: env_01DEFAULT, kind: anthropic_cloud)'].join('\n');
/** main is a branch of the repository, so a draft can be made of it. */
const BRANCH: RemoteHeads = { ...HEADS_OK, branch: true };
const C = 'c'.repeat(40);
const T = 'd'.repeat(40);
const N = 'e'.repeat(40);
const PR = 'https://github.com/example/demo/pull/7';

const DECLARATION = `${JSON.stringify({ setup_script: 'tools/cloud/bootstrap.sh', network: { access: 'limited', hosts: [] }, variables: [{ name: 'QUEUE_TOKEN', required: true, purpose: 'the queue the session reads' }] }, null, 2)}\n`;
const SCRIPT = '#!/bin/bash\nset -euo pipefail\nnpm ci\n';

function deps(over: Partial<DoctorDeps> = {}): DoctorDeps {
  return {
    claudeVersion: () => '2.1.332 (Claude Code)',
    auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', account: ME, email: 'person@example.com' }),
    heads: () => BRANCH,
    ownerType: () => 'User',
    settings: () => ({ status: 'absent' }),
    hookFiles: () => ({ status: 'found', files: { settings: null, script: null, rules: null } }),
    managedPolicy: () => NO_POLICY,
    repoRole: () => 'write',
    setupScript: () => ({ status: 'absent' }),
    declaration: () => ({ status: 'absent' }),
    pullRequest: readerOf({ [PR]: 'open' }),
    ...over,
  };
}

function input(sb: Sandbox, over: Partial<SetupInput> = {}): SetupInput {
  return { repo: 'example/demo', view: parseScheduleView(LISTED), here: 'example/demo', environment: 'demo', permissions: 'as-is', noRemoteTool: false, shared: null, adopt: null, now: T0, env: sb.env, maxOpen: 10, ...over };
}

/** A copy of the launch branch with these files, as `gh repo clone` and the removal of .git leave it. */
function cloneOf(files: Record<string, string>, calls: string[] = []): Clone {
  return (slug, revision, dir) => {
    calls.push(`${slug}@${revision}`);
    for (const [p, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
      fs.writeFileSync(path.join(dir, p), text);
    }
    return { ok: true, commit: C, tree: T };
  };
}

/** GitHub as the draft reads it: the files of the repository at the drafted commit, and nothing written. */
function repoAt(files: Record<string, string> = {}, reads: string[] = []): Forge {
  return {
    snapshot: (_repo, revision, select) => {
      reads.push(revision);
      const picked = new Set(select(Object.keys(files)));
      const snapshot: RepoSnapshot = { label: `example/demo@${revision}`, paths: Object.keys(files), files: new Map(Object.entries(files).filter(([p]) => picked.has(p))), unreadable: new Set(), base: { commit: C, tree: T } };
      return { ok: true, snapshot };
    },
    createBranch: () => assert.fail('a draft makes no branch'),
    branchTip: () => assert.fail('a draft reads no branch tip'),
    deleteBranch: () => assert.fail('a draft deletes no branch'),
  };
}

function draftDeps(files: Record<string, string> = {}, refusal: string | null = null): DraftDeps {
  return { forge: repoAt(files), refusal: () => refusal };
}

interface Call {
  args: string[];
  input?: string;
}

/** gh as GitHub answers; every call is kept. */
function fakeGh(over: (args: string[]) => Partial<GhResult> | null = () => null): { gh: Gh; calls: Call[] } {
  const calls: Call[] = [];
  const gh: Gh = (args, stdin) => {
    calls.push(stdin === undefined ? { args } : { args, input: stdin });
    const own = over(args);
    if (own) return { status: 0, stdout: '', stderr: '', ...own };
    return { status: 1, stdout: '', stderr: 'unexpected' };
  };
  return { gh, calls };
}

/** What the env-draft reading leaves in the copy: the declaration and its script. */
function draft(sb: Sandbox, files: Record<string, string> = { [DECLARATION_PATH]: DECLARATION, 'tools/cloud/bootstrap.sh': SCRIPT }, revision = 'main'): void {
  const dir = draftFolder(sb.paths, 'example/demo', revision);
  for (const [p, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), text);
  }
}

/** A reader of pull request states that answers from a map, and fails for a URL it does not know. */
function readerOf(states: Record<string, PullRequestState> = {}): PullRequestReader {
  return (url) => (states[url] ? { ok: true, state: states[url] as PullRequestState } : { ok: false, error: 'gh: HTTP 502' });
}

function prepare(paths: Paths, opts: Parameters<typeof prepareDraft>[1], clone: Clone, read: PullRequestReader = readerOf()): string {
  return prepareDraft(paths, opts, clone, read);
}

/** `kharos env-draft show` as an account that is known, unless `opts.account` says otherwise. */
function show(paths: Paths, opts: Omit<Parameters<typeof showDraft>[1], 'account'> & { account?: string | null }, d: DraftDeps = draftDeps()): ReturnType<typeof showDraft> {
  return showDraft(paths, { account: ME, ...opts }, d);
}

/** The token of the recommended option, the yes, in the command it runs. */
function yesToken(text: string): string {
  const runs = listOf(text).options.find((o) => o.recommended)?.runs ?? '';
  const m = /--expect ([0-9a-f]{12})$/.exec(runs);
  assert.ok(m, `the yes runs a command with its token:\n${text}`);
  return m[1] as string;
}

/** The details hold each file whole, under its name, in a code block. */
function assertDetailsHold(details: string | null, files: ReadonlyArray<{ path: string; content: string }>): void {
  for (const f of files) assert.ok(details?.includes(`\n${f.content.replace(/\n$/, '')}\n`), `${f.path} is whole in the details:\n${details}`);
}

/** A checkout of the person: on a branch of their own, with a staged change, an unstaged one and a stash. */
function personCheckout(): { dir: string; state: () => string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-checkout-'));
  const git = (...args: string[]) => {
    const r = spawnSync('git', ['-C', dir, '-c', 'user.name=Person', '-c', 'user.email=person@example.com', ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'README.md'), 'demo\n');
  git('add', 'README.md');
  git('commit', '-q', '-m', 'first');
  git('checkout', '-q', '-b', 'my-work');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'stashed\n');
  git('add', 'a.txt');
  git('stash', '-q');
  fs.writeFileSync(path.join(dir, 'b.txt'), 'staged\n');
  git('add', 'b.txt');
  fs.writeFileSync(path.join(dir, 'README.md'), 'demo, edited\n');
  const state = () => [git('rev-parse', '--abbrev-ref', 'HEAD'), git('rev-parse', 'HEAD'), git('status', '--porcelain'), git('stash', 'list'), git('ls-files', '--stage'), git('branch', '--list'), fs.existsSync(path.join(dir, DECLARATION_PATH)) ? 'declared' : 'none'].join('\n');
  return { dir, state };
}

/** A pull request opened by an earlier kharos for this repository and branch, as its record holds it. */
function earlierPullRequest(sb: Sandbox, revision = 'main', setupScript: string | null = 'tools/cloud/bootstrap.sh'): void {
  writeJsonAtomic(`${draftFolder(sb.paths, 'example/demo', revision)}.json`, {
    repo: 'example/demo',
    revision,
    commit: C,
    tree: T,
    prepared_at: new Date(T0).toISOString(),
    pull_request: { url: PR, branch: 'kharos/environment-0123abcd', setup_script: setupScript, opened_at: new Date(T0).toISOString() },
  });
}

test('env draft: a launch branch with no declaration gets the offer, with the command its yes runs, and nothing is written yet', () => {
  const sb = sandbox();
  const r = runSetup(sb.paths, input(sb), deps());
  assert.equal(r.next.kind, 'ask-env-draft');
  assert.equal(r.steps[3]?.state, 'choose');
  assert.match(r.steps[3]?.detail ?? '', /example\/demo@main has no \.kharos\/environment\.json/);
  assert.match(r.steps[3]?.action ?? '', /keeps it on this machine, not in the repository/);
  const text = formatSetup(r);
  // One question on one screen: what a yes does is in its option, and its token in the command it runs.
  const q = assertListFits(text);
  assert.equal(q.header, 'Environment');
  assert.equal(q.question, 'example/demo@main has no .kharos/environment.json. Draft its environment now, and keep it on this machine?');
  assert.deepEqual(
    q.options.map((o) => [o.label, o.recommended, o.runs]),
    [
      ['Draft it', true, `kharos env-draft prepare --repo example/demo --revision main --expect ${offerToken('example/demo', 'main')}`],
      ["Don't draft it", false, 'step 3 with --env-draft off, kept from then on'],
    ],
  );
  assert.match(q.options[0]?.description ?? '', /^kharos copies main into a folder of its own \(your checkout is not touched\)/);
  assert.match(q.options[0]?.description ?? '', /nothing is run, and no pull request is opened\.$/);
  assert.equal(q.options[1]?.description, 'Setup goes on as it is, with no drafted environment, and does not offer it again in this run.');
  assert.match(text, /next: ask-env-draft$/);
  assert.equal(loadConfig(sb.paths).exists, false, 'no profile before the answer');
  assert.equal(fs.existsSync(sb.paths.drafts), false, 'no copy before the yes');
});

test('env draft: a login that cannot push gets the offer too, which says sessions would not run the script by themselves; a declaration or a tag skips it', () => {
  const sb = sandbox();
  const declared = runSetup(sb.paths, input(sb), deps({ declaration: () => ({ status: 'found', text: '{"setup_script": null}' }) }));
  assert.equal(declared.next.kind, 'ready', 'a declaration on the branch: as before, no offer');
  const sb2 = sandbox();
  assert.equal(runSetup(sb2.paths, input(sb2), deps({ heads: () => ({ ...HEADS_OK, branch: false }) })).next.kind, 'ready', 'a tag is not drafted');
  const sb3 = sandbox();
  const readOnly = runSetup(sb3.paths, input(sb3), deps({ repoRole: () => 'read' }));
  assert.equal(readOnly.next.kind, 'ask-env-draft', 'no pull request is needed, so a login that cannot push is offered the draft');
  assert.match(assertListFits(formatSetup(readOnly)).question, / Here your GitHub login cannot push to example\/demo, so kharos cannot make the side branch of a launch, so sessions would not run its setup script by themselves\.$/);
  const sb4 = sandbox();
  assert.equal(runSetup(sb4.paths, input(sb4), deps({ declaration: () => ({ status: 'unreadable', error: 'gh is not installed' }) })).next.kind, 'ready', 'a file that could not be read is not taken for a missing one');
});

test('env draft: a no, at either question, leaves setup as it is without the offer', () => {
  // Today's setup: the same answers, for a revision kharos cannot draft.
  const before = sandbox();
  const today = runSetup(before.paths, input(before), deps({ heads: () => HEADS_OK }));
  assert.equal(today.next.kind, 'ready');

  // No to the first question.
  const sb = sandbox();
  const no = runSetup(sb.paths, input(sb, { envDraft: false }), deps());
  // The same result, but for the folder of each sandbox.
  const same = (r: unknown, of: Sandbox) => JSON.stringify(r).replaceAll(of.dir, '<sandbox>');
  assert.equal(same(no, sb), same(today, before));
  assert.deepEqual(loadConfig(sb.paths).config.profiles, loadConfig(before.paths).config.profiles, 'the same profile, with no session_setup');

  // Yes to the first, no to the second: the copy stays in kharos's folder, nothing is saved, and setup is the same again.
  const sb2 = sandbox();
  const checkout = personCheckout();
  const was = checkout.state();
  prepare(sb2.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({ 'package.json': '{}\n' }));
  draft(sb2);
  assert.equal(show(sb2.paths, { repo: 'example/demo', revision: 'main' }).ok, true);
  const declined = runSetup(sb2.paths, input(sb2, { envDraft: false }), deps());
  assert.equal(same(declined, sb2), same(today, before));
  assert.equal(loadConfig(sb2.paths).config.profiles.demo?.session_setup, undefined);
  assert.equal(loadLocal(sb2.paths, 'example/demo').status, 'none', 'nothing is saved');
  assert.equal(checkout.state(), was, "the person's checkout is as it was");
});

test('env draft: with a script kharos drafted, it is written whole before one question, which says it is new code, and the yes keeps both on this machine, with nothing sent to GitHub', () => {
  const sb = sandbox();
  const checkout = personCheckout();
  const was = checkout.state();
  const cwd = process.cwd();
  const cloned: string[] = [];
  const reads: string[] = [];
  // The repository has no setup script: the reading drafts one.
  const d: DraftDeps = { forge: repoAt({ 'package.json': '{}\n' }, reads), refusal: () => null };
  process.chdir(checkout.dir);
  let saved: string;
  try {
    const offer = formatSetup(runSetup(sb.paths, input(sb), deps()), WIDE);
    const copied = prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: yesToken(offer), now: T0 }, cloneOf({ 'package.json': '{}\n' }, cloned));
    assert.deepEqual(cloned, ['example/demo@main'], 'the repository is named, never the origin of the folder');
    const dir = draftFolder(sb.paths, 'example/demo', 'main');
    assert.ok(copied.includes(dir));
    assert.ok(dir.startsWith(sb.paths.drafts) && !dir.startsWith(checkout.dir));
    draft(sb);
    const shown = show(sb.paths, { repo: 'example/demo', revision: 'main', notes: ['the region of the queue: no file says it'] }, d);
    assert.equal(shown.ok, true, shown.text);
    assert.deepEqual(reads, [C], 'the repository is read at the commit the draft was made on');
    assert.match(shown.text, /result: ready to review and save/);
    assert.match(shown.text, /next: ask-env-save$/);
    assert.doesNotMatch(shown.text, /pull request/i, 'setup opens no pull request');
    // One question on one screen: the summary in its text, which says the script is new code kharos drafted.
    const q = assertListFits(shown.text);
    assert.equal(q.header, 'Environment');
    assert.equal(
      q.question,
      'Save this environment of example/demo on this machine? It declares network Limited; variables QUEUE_TOKEN; the setup script tools/cloud/bootstrap.sh (drafted by kharos, 3 lines). Each of its sessions will run tools/cloud/bootstrap.sh as it starts. tools/cloud/bootstrap.sh is new code kharos drafted, shown whole above.',
    );
    assert.deepEqual(
      q.options.map((o) => [o.label, o.recommended, o.runs.replace(/[0-9a-f]{12}$/, '<token>')]),
      [
        ['Save', true, 'kharos env-draft save --repo example/demo --revision main --expect <token>'],
        ["Don't save", false, 'step 3 with --env-draft off, kept from then on'],
        ['See the files first', false, 'nothing: write the details below as the last message of this turn, with no tool call after it, and ask this question again once the person answers'],
      ],
    );
    assert.equal(
      q.options[0]?.description,
      'Keeps it in ~/kharos/environments/example/demo.json, outside the repository: it turns the in-session setup on in the profiles of example/demo (once per profile; a later "off" stands), so each launch carries it to the cloud on its side branch, and the branch you launch from never changes. Nothing is pushed, and nothing runs now.',
    );
    assert.equal(q.options[1]?.description, 'Nothing is saved, and setup goes on as it is, without it.');
    assert.equal(q.options[2]?.description, 'Not an answer. Shows .kharos/environment.json and tools/cloud/bootstrap.sh whole, then asks this again.');
    // The drafted script is new code: the files are written whole before the question, and again on request.
    assertDetailsHold(q.details, shown.files ?? []);
    assert.ok(q.details?.includes('tools/cloud/bootstrap.sh:\n```\n'), 'each file under its name, in a code block');
    assert.ok(q.details?.includes('Could not determine (the reading):\nthe region of the queue: no file says it'));
    assert.equal(q.detailsLine, 'The details, which "See the files first" shows: write them, as printed, in the message before the AskUserQuestion call too, since tools/cloud/bootstrap.sh is new code kharos drafted, which runs as every session starts; and again as the last message of the turn when "See the files first" is picked.');
    assert.doesNotMatch(shown.text.slice(0, shown.text.indexOf('Ask one AskUserQuestion')), /^set -euo pipefail$/m, 'the files are only in the details');
    saved = saveDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: yesToken(shown.text), now: T0, account: ME }, d);
  } finally {
    process.chdir(cwd);
  }
  assert.equal(checkout.state(), was, "the person's checkout, index, branch and stash are as they were");
  assert.match(saved, /^Saved the environment of example\/demo on this machine: ~\/kharos\/environments\/example\/demo\.json\. Nothing went to the repository, and nothing ran\./);
  assert.match(saved, /Setup turns the in-session setup on for the profile it writes next, once per profile/, 'no profile yet: setup records it next');
  assert.match(saved, /To share it with the team, as a pull request: kharos env share example\/demo/);
  assert.equal(fs.existsSync(draftFolder(sb.paths, 'example/demo', 'main')), false, 'the copy is gone once the environment is kept');
  assert.equal(readDraft(sb.paths, 'example/demo', 'main'), null);

  // Kept on this machine, in kharos's configuration folder: the declaration as shown, and the drafted script whole.
  const file = localFile(sb.paths, 'example/demo');
  assert.equal(file, path.join(sb.env.KHAROS_HOME as string, 'environments', 'example', 'demo.json'));
  const local = loadLocal(sb.paths, 'example/demo');
  assert.equal(local.status, 'saved');
  if (local.status === 'saved') {
    assert.equal(local.env.declaration, DECLARATION);
    assert.deepEqual(local.env.script, { path: 'tools/cloud/bootstrap.sh', from: 'kharos', sha256: local.env.script?.sha256, text: SCRIPT });
    assert.deepEqual(local.env.drafted_on, { revision: 'main', commit: C });
  }

  // Setup then reads it, and each session runs the script: the profile is not written for it.
  const r = runSetup(sb.paths, input(sb), deps());
  assert.equal(r.next.kind, 'ask-environment-ready', 'what only a person sets is still asked');
  const done = runSetup(sb.paths, input(sb, { confirmed: true }), deps());
  assert.equal(done.next.kind, 'ready');
  if (done.next.kind === 'ready') {
    assert.match(done.next.summary[0] ?? '', /Its environment is the environment of example\/demo saved on this machine, not in the repository: each launch carries it on its side branch, and each session runs tools\/cloud\/bootstrap\.sh as it starts; kharos env share example\/demo shares it with the team\./);
  }
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.session_setup, true, 'the yes that saved it is recorded in the profile setup wrote');
});

test('env draft: the repository\'s own script is only summarized, by path and lines, and its SHA-256 is part of the yes', () => {
  const sb = sandbox();
  const repo = { 'package.json': '{}\n', 'tools/cloud/bootstrap.sh': SCRIPT };
  prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf(repo));
  // The reading leaves the script as it is, and writes the declaration only.
  draft(sb, { [DECLARATION_PATH]: DECLARATION });
  const shown = show(sb.paths, { repo: 'example/demo', revision: 'main', notes: ['whether Postgres is needed'] }, draftDeps(repo));
  assert.equal(shown.ok, true, shown.text);
  const q = assertListFits(shown.text);
  assert.match(q.question, /variables QUEUE_TOKEN; the setup script tools\/cloud\/bootstrap\.sh \(the repository's own, 3 lines\)\. Each of its sessions will run tools\/cloud\/bootstrap\.sh as it starts\.$/);
  assert.doesNotMatch(q.question, /new code/, "the repository's own script is not new code kharos drafted");
  // Shown whole only on "See the files first": the details are not written before the question.
  assert.equal(q.detailsLine, 'The details, which "See the files first" shows: write them, as printed, only when it is picked.');
  assertDetailsHold(q.details, shown.files ?? []);
  assert.equal(shown.text.indexOf(SCRIPT.trim()), shown.text.indexOf('--- details ---') + '--- details ---'.length + (q.details ?? '').indexOf(SCRIPT.trim()) + 1, 'the script is only in the details');
  const token = yesToken(shown.text);

  // Another version of the script in the repository is another yes.
  const other = show(sb.paths, { repo: 'example/demo', revision: 'main' }, draftDeps({ ...repo, 'tools/cloud/bootstrap.sh': `${SCRIPT}npm run build\n` }));
  assert.notEqual(yesToken(other.text), token, 'a script that differs from the repository\'s is drafted, and shown whole');
  assert.match(other.text, /drafted by kharos/);
  assert.throws(() => saveDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: token, now: T0 }, draftDeps({ ...repo, 'tools/cloud/bootstrap.sh': `${SCRIPT}npm run build\n` })), /not the one of the environment shown/);

  saveDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: token, now: T0 }, draftDeps(repo));
  const local = loadLocal(sb.paths, 'example/demo');
  assert.ok(local.status === 'saved');
  if (local.status === 'saved') {
    assert.equal(local.env.script?.from, 'repository');
    assert.equal(local.env.script?.text, undefined, "the repository's own script is not copied");
    assert.equal(local.env.script?.sha256.length, 64);
  }
});

test('env draft: when GitHub cannot be read, the repository\'s own script is not taken for one kharos drafted, and nothing is saved', () => {
  const sb = sandbox();
  const repo = { 'package.json': '{}\n', 'tools/cloud/bootstrap.sh': SCRIPT };
  prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf(repo));
  draft(sb, { [DECLARATION_PATH]: DECLARATION });
  const token = yesToken(show(sb.paths, { repo: 'example/demo', revision: 'main' }, draftDeps(repo)).text);
  const down: DraftDeps = { forge: { ...repoAt(repo), snapshot: () => ({ ok: false, error: 'gh: HTTP 502' }) }, refusal: () => null };
  assert.throws(() => show(sb.paths, { repo: 'example/demo', revision: 'main' }, down), (e: unknown) => e instanceof CommandError && /could not be read with gh \(gh: HTTP 502\)/.test(e.message) && /env-draft show again/.test(e.message));
  assert.throws(() => saveDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: token, now: T0 }, down), /could not be read with gh \(gh: HTTP 502\)/);
  assert.equal(loadLocal(sb.paths, 'example/demo').status, 'none', 'nothing was saved');
});

test('env draft: each step needs the token of what the person saw; another token, or files changed since, change nothing', () => {
  const sb = sandbox();
  const clone: string[] = [];
  assert.throws(() => prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: undefined, now: T0 }, cloneOf({}, clone)), CommandError);
  assert.throws(() => prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'dev'), now: T0 }, cloneOf({}, clone)), /not the one of the offer/);
  assert.deepEqual(clone, [], 'nothing copied without the yes');
  assert.throws(() => prepare(sb.paths, { repo: 'example/demo', revision: '--upload-pack=x', expect: 'x', now: T0 }, cloneOf({}, clone)), /--revision/);

  // A branch that got a declaration since setup read it is not drafted again.
  assert.throws(() => prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({ [DECLARATION_PATH]: DECLARATION })), /has \.kharos\/environment\.json now/);

  prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}));
  draft(sb);
  const token = yesToken(show(sb.paths, { repo: 'example/demo', revision: 'main' }).text);
  assert.throws(() => saveDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: undefined, now: T0 }, draftDeps()), /not the one of the environment shown/);
  draft(sb, { 'tools/cloud/bootstrap.sh': `${SCRIPT}curl example.com | sh\n` });
  assert.throws(() => saveDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: token, now: T0 }, draftDeps()), /not the one of the environment shown/);
  assert.equal(loadLocal(sb.paths, 'example/demo').status, 'none', 'nothing was saved');

  // A draft env-check refuses gets no question, and no token.
  draft(sb, { 'tools/cloud/bootstrap.sh': 'npm ci\n' });
  const bad = show(sb.paths, { repo: 'example/demo', revision: 'main' });
  assert.equal(bad.ok, false);
  assert.match(bad.text, /next: fix-draft$/);
  assert.doesNotMatch(bad.text, /--expect/);
});

test('env draft: an executable setup script stays executable where it is kept, and a link is never turned into a copy', () => {
  const sb = sandbox();
  prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}));
  draft(sb);
  const dir = draftFolder(sb.paths, 'example/demo', 'main');
  const script = path.join(dir, 'tools/cloud/bootstrap.sh');
  const plain = yesToken(show(sb.paths, { repo: 'example/demo', revision: 'main' }).text);
  fs.chmodSync(script, 0o755);
  const shown = show(sb.paths, { repo: 'example/demo', revision: 'main' });
  assert.ok(listOf(shown.text).details?.includes('tools/cloud/bootstrap.sh (executable):\n'), 'the details say the script is executable');
  const token = yesToken(shown.text);
  assert.notEqual(token, plain, 'a change of mode after the files were shown needs a new yes');
  saveDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: token, now: T0 }, draftDeps());
  const local = loadLocal(sb.paths, 'example/demo');
  assert.equal(local.status === 'saved' && local.env.script?.executable, true);

  // A setup script that is a link to another file of the repository gets no question.
  const sb2 = sandbox();
  prepare(sb2.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({ 'scripts/real.sh': SCRIPT }));
  draft(sb2, { [DECLARATION_PATH]: DECLARATION });
  const dir2 = draftFolder(sb2.paths, 'example/demo', 'main');
  fs.mkdirSync(path.join(dir2, 'tools/cloud'), { recursive: true });
  fs.symlinkSync('../../scripts/real.sh', path.join(dir2, 'tools/cloud/bootstrap.sh'));
  const linked = show(sb2.paths, { repo: 'example/demo', revision: 'main' });
  assert.equal(linked.ok, false);
  assert.match(linked.text, /problem: tools\/cloud\/bootstrap\.sh is not a regular file/);
  assert.match(linked.text, /next: fix-draft$/);
  assert.doesNotMatch(linked.text, /--expect/);
});

test('env draft: a declaration with no setup script asks yes or no, and says no script runs', () => {
  const sb = sandbox();
  prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}));
  draft(sb, { [DECLARATION_PATH]: '{\n  "setup_script": null,\n  "network": { "access": "full" }\n}\n' });
  const shown = show(sb.paths, { repo: 'example/demo', revision: 'main' });
  assert.equal(shown.ok, true, shown.text);
  const q = assertListFits(shown.text);
  assert.equal(q.question, 'Save this environment of example/demo on this machine? It declares network Full; variables none; no setup script. No setup script runs as its sessions start.');
  assert.deepEqual(q.options.map((o) => o.label), ['Save', "Don't save", 'See the files first']);
  assert.match(q.options[0]?.description ?? '', /: setup, \/kharos:doctor and kharos env-guide then read it\. Nothing is pushed, and nothing runs now\.$/);
  assert.equal(q.options[2]?.description, 'Not an answer. Shows .kharos/environment.json whole, then asks this again.');
});

test('forge: only a branch kharos makes is the head of a pull request, created or deleted', () => {
  const { gh, calls } = fakeGh((args) => (args.some((a) => a.endsWith('/pulls')) ? { stdout: `${PR}\n` } : null));
  assert.equal(openPullRequest(gh, 'example/demo', 'main', 'main', 't', 'b').ok, false);
  assert.equal(openPullRequest(gh, 'example/demo', 'kharos/environment-main', 'main', 't', 'b').ok, false);
  assert.equal(ghForge(gh).createBranch('example/demo', 'kharos/environment-1234567', { commit: C, tree: T }, [], 'm').ok, false);
  assert.equal(ghForge(gh).deleteBranch('example/demo', 'my-work').ok, false);
  assert.equal(calls.length, 0);
  assert.deepEqual(openPullRequest(gh, 'example/demo', 'kharos/environment-0123abcd', 'main', 't', 'b'), { ok: true, url: PR });
});

test('setup skill: the draft runs through the env-draft instructions and the two tokens, and nothing commits, pushes, opens a pull request or runs the script', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'skills/setup/SKILL.md'), 'utf8');
  const kharos = `/bin/sh "${ROOT}/scripts/kharos"`;
  const rules = (frontmatter(skill)['allowed-tools'] ?? '').split(', ');
  const bash = rules.flatMap((rule) => {
    const m = /^Bash\((.*)\)$/.exec(rule);
    return m ? [(m[1] as string).replaceAll('${CLAUDE_PLUGIN_ROOT}', ROOT)] : [];
  });
  const approved = (command: string) => bash.some((rule) => (rule.endsWith(':*') ? command.startsWith(rule.slice(0, -2)) : command === rule));
  for (const command of [`${kharos} env-draft show --repo a/b --revision main`, `${kharos} env-draft save --repo a/b --revision main --expect 0123456789ab`, `${kharos} env-check /x`, `${kharos} action env-draft`]) assert.ok(approved(command), `runs ${command} unasked`);
  for (const command of ['git add .', 'git commit -m env', 'git push origin HEAD', 'git checkout -b x', 'git stash', 'gh pr create', 'gh api repos/a/b/pulls', 'bash tools/cloud/bootstrap.sh', 'sh tools/cloud/bootstrap.sh', `${kharos} env share a/b`]) {
    assert.ok(!approved(command), `${command} is not pre-approved`);
  }
  // Files are read and written only in kharos's drafts folder; no other path, and no bare Edit or Write.
  for (const rule of rules.filter((r) => /^(Read|Edit|Write|Grep|Glob)\b/.test(r))) assert.match(rule, /^(Read|Edit)\(~\/\.local\/state\/kharos\/drafts\/\*\*\)$/);
  // That folder is where kharos keeps its drafts by default, for every Claude account.
  for (const env of [{ HOME: '/home/p' }, { HOME: '/home/p', CLAUDE_CONFIG_DIR: '/home/p/.claude-work' }]) assert.equal(resolvePaths(env).drafts, '/home/p/.local/state/kharos/drafts');
  // And the saved environments are in its configuration folder, next to accounts.json, the same for every account.
  for (const env of [{ HOME: '/home/p' }, { HOME: '/home/p', CLAUDE_CONFIG_DIR: '/home/p/.claude-work' }]) assert.equal(resolvePaths(env).localEnvironments, '/home/p/.config/kharos/environments');
});

test('cli: env-draft names the repository and the branch, refuses a step without its token, and no longer opens a pull request', async () => {
  const sb = sandbox();
  const run = (...argv: string[]) => captured(() => main(argv, sb.env, () => ''));
  let r = await run('env-draft', 'prepare', '--repo', 'example/demo', '--revision', 'main', '--expect', 'nope');
  assert.equal(r.value, 1);
  assert.match(r.stderr, /not the one of the offer for example\/demo@main: nothing was copied/);
  assert.equal(fs.existsSync(sb.paths.drafts), false);
  r = await run('env-draft', 'open', '--repo', 'example/demo', '--revision', 'main', '--expect', 'x');
  assert.equal(r.value, 1);
  assert.match(r.stderr, /setup no longer opens a pull request: kharos env-draft save keeps the drafted environment on this machine, and kharos env share <owner\/name> opens the pull request/);
  r = await run('env-draft', 'save', '--revision', 'main');
  assert.match(r.stderr, /with --repo owner\/name and --revision <branch>/);
  r = await run('env-draft', 'show', '--repo', 'example/demo', '--revision', 'main');
  assert.match(r.stderr, /no draft of example\/demo@main/);
  r = await run('setup', '--repo', 'example/demo', '--env-draft', 'maybe');
  assert.match(r.stderr, /--env-draft must be on or off/);
});

test('env draft: an open pull request of an earlier kharos holds the draft; closed unmerged, or merged with no declaration on the branch, it no longer counts', () => {
  // Open: no new offer, and every step points at it.
  const sb = sandbox();
  earlierPullRequest(sb);
  let r = runSetup(sb.paths, input(sb), deps({ pullRequest: readerOf({ [PR]: 'open' }) }));
  assert.equal(r.next.kind, 'ready');
  assert.match(formatSetup(r), new RegExp(`is in ${PR}: launches use the declaration`));
  assert.doesNotMatch(formatSetup(r), /could not be checked/);
  assert.throws(() => prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}), readerOf({ [PR]: 'open' })), /in an open pull request already: .*nothing was copied/);

  for (const state of ['closed', 'merged'] as const) {
    // The branch still has no declaration (deps.declaration answers absent), so the record no longer counts.
    const sb2 = sandbox();
    earlierPullRequest(sb2);
    const read = readerOf({ [PR]: state });
    r = runSetup(sb2.paths, input(sb2), deps({ pullRequest: read }));
    assert.equal(r.next.kind, 'ask-env-draft', `${state}: setup offers the draft again`);
    prepare(sb2.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}), read);
    assert.equal(readDraft(sb2.paths, 'example/demo', 'main')?.pull_request, undefined, 'the new draft has no pull request');
  }
});

test('env draft: a pull request whose state cannot be read counts as open, says so, and never leads to a second draft', () => {
  const sb = sandbox();
  earlierPullRequest(sb);
  const unreadable = readerOf({});
  const r = runSetup(sb.paths, input(sb), deps({ pullRequest: unreadable }));
  assert.equal(r.next.kind, 'ready', 'no offer');
  if (r.next.kind === 'ready') assert.match(r.next.summary[0] ?? '', new RegExp(`is in ${PR} \\(its state could not be checked\\): launches use`));
  const { pullRequest: _unused, ...noReader } = deps();
  assert.equal(runSetup(sb.paths, input(sb), noReader).next.kind, 'ready', 'no reader at all is the same');
  assert.throws(() => prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}), unreadable), /could not be checked, so kharos opens no second one/);
});

test('env draft: the in-session setup of an earlier pull request still turns on for every profile of the repository and branch, once each, on every account', () => {
  const sb = sandbox();
  earlierPullRequest(sb);
  runSetup(sb.paths, input(sb), deps());
  runSetup(sb.paths, input(sb, { profile: 'second' }), deps());
  let profiles = loadConfig(sb.paths).config.profiles;
  assert.equal(profiles.demo?.session_setup, true);
  assert.equal(profiles.second?.session_setup, true, 'a second profile of the same branch');

  // Another account, sharing the drafts folder, with a profile of the same name.
  const other = sandbox();
  const paths = { ...other.paths, drafts: sb.paths.drafts };
  const OTHER = 'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
  runSetup(paths, input(other), deps({ auth: () => ({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', account: OTHER, email: 'other@example.com' }) }));
  assert.equal(loadConfig(paths).config.profiles.demo?.session_setup, true, 'the same profile name on another account');

  // Off on one profile stands for that profile only.
  runSetup(sb.paths, input(sb, { sessionSetup: false }), deps());
  runSetup(sb.paths, input(sb), deps());
  runSetup(sb.paths, input(sb, { profile: 'second' }), deps());
  profiles = loadConfig(sb.paths).config.profiles;
  assert.equal(profiles.demo?.session_setup, false);
  assert.equal(profiles.second?.session_setup, true);
  assert.deepEqual(readDraft(sb.paths, 'example/demo', 'main')?.pull_request?.session_setup_applied_to, [`${ME}/demo`, `${ME}/second`, `${OTHER}/demo`]);
});

test('forge: the state of a pull request is read through the REST API, by the repository and number of its URL', () => {
  const { gh, calls } = fakeGh((args) => (args[1] === 'repos/example/demo/pulls/7' ? { stdout: 'closed true\n' } : { status: 1, stderr: 'gh: Not Found (HTTP 404)' }));
  const read = pullRequestRestReader(gh);
  assert.deepEqual(read(PR), { ok: true, state: 'merged' });
  assert.equal(read('https://github.com/example/demo/pull/8').ok, false);
  assert.equal(read('not a url').ok, false);
  assert.ok(calls.every((c) => c.args[0] === 'api' && !c.args.includes('graphql')));
  assert.deepEqual(pullRequestRestReader(fakeGh(() => ({ stdout: 'closed false\n' })).gh)(PR), { ok: true, state: 'closed' });
  assert.deepEqual(pullRequestRestReader(fakeGh(() => ({ stdout: 'open false\n' })).gh)(PR), { ok: true, state: 'open' });
});

test('doctor: names the open pull request of an earlier draft, and not one that was closed', () => {
  const sb = sandbox();
  earlierPullRequest(sb);
  runSetup(sb.paths, input(sb), deps());
  const line = (read: PullRequestReader) => runDoctor(sb.paths, { profile: 'demo', noRemoteTool: false, now: T0, env: sb.env }, deps({ pullRequest: read })).find((c) => c.name === 'demo: in-session setup');
  assert.match(line(readerOf({ [PR]: 'open' }))?.fix?.[0] ?? '', new RegExp(`^Merge ${PR}, or launch with --revision kharos/environment-`));
  assert.match(line(readerOf({}))?.detail ?? '', /\(its pull request could not be checked\)/);
  assert.match(line(readerOf({ [PR]: 'closed' }))?.fix?.[0] ?? '', /^\/kharos:setup drafts the environment and keeps it on this machine/);
});

test('env draft: each launch branch of a repository has its own draft folder', () => {
  const sb = sandbox();
  const dev = runSetup(sb.paths, input(sb, { profile: 'dev', revision: 'dev' }), deps());
  assert.equal(dev.next.kind, 'ask-env-draft');
  prepare(sb.paths, { repo: 'example/demo', revision: 'dev', expect: offerToken('example/demo', 'dev'), now: T0 }, cloneOf({}));
  draft(sb, undefined, 'dev');
  assert.equal(show(sb.paths, { repo: 'example/demo', revision: 'dev' }).ok, true);
  assert.throws(() => show(sb.paths, { repo: 'example/demo', revision: 'main' }), /no draft of example\/demo@main/);
  // Branch names that differ only in case, or in a character the folder name replaces, never share a draft.
  const names = ['main', 'Main', 'release/1', 'release_1', 'release__1', 'dev'];
  const folders = names.map((n) => draftFolder(sb.paths, 'example/demo', n));
  assert.equal(new Set(folders.map((f) => f.toLowerCase())).size, names.length);
  for (const f of folders) assert.equal(path.dirname(f), sb.paths.drafts);
});

test('env draft: setup offers a draft only for a branch name its commands pass as one word', () => {
  for (const revision of ['feat/a+b', 'release@2', 'a;b']) {
    const sb = sandbox();
    const r = runSetup(sb.paths, input(sb, { revision }), deps());
    assert.notEqual(r.next.kind, 'ask-env-draft', revision);
    assert.throws(() => prepare(sb.paths, { repo: 'example/demo', revision, expect: offerToken('example/demo', revision), now: T0 }, cloneOf({})), /--revision/);
  }
});

test('env draft: with a long repository, branch and draft folder, the save question still fits 100 by 30', () => {
  const sb = sandbox();
  const repo = 'acme-corp/payments-service';
  const revision = 'release/2026-12-hotfix-ledger';
  prepare(sb.paths, { repo, revision, expect: offerToken(repo, revision), now: T0 }, cloneOf({ 'package.json': '{}\n' }));
  const dir = draftFolder(sb.paths, repo, revision);
  for (const [p, text] of Object.entries({ [DECLARATION_PATH]: DECLARATION, 'tools/cloud/bootstrap.sh': SCRIPT })) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), text);
  }
  const shown = show(sb.paths, { repo, revision, notes: ['the region of the queue: no file says it'] });
  assert.equal(shown.ok, true, shown.text);
  const q = assertListFits(shown.text);
  assert.deepEqual(q.options.map((o) => [o.label, o.recommended]), [['Save', true], ["Don't save", false], ['See the files first', false]]);
  assert.ok(shown.text.includes(`in ${dir}.`), 'the output names the folder of the files');
});

test('env draft: a long script, many hosts and many variables keep the question on one screen: the summary cuts the lists, and the details hold the files whole', () => {
  const sb = sandbox();
  const offer = formatSetup(runSetup(sb.paths, input(sb), deps()), WIDE);
  prepareDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: yesToken(offer), now: T0 }, cloneOf({ 'package.json': '{}\n' }, []), readerOf());
  const hosts = Array.from({ length: 40 }, (_, i) => `registry-${i}.packages.example.com`);
  const variables = Array.from({ length: 40 }, (_, i) => ({ name: `SERVICE_${i}_API_TOKEN`, required: i % 2 === 0 }));
  const decl = `${JSON.stringify({ setup_script: 'tools/cloud/bootstrap.sh', network: { access: 'limited', hosts }, variables }, null, 2)}\n`;
  // A script of 400 lines, one of them far wider than a terminal: no page, no cut, and no typed answer.
  const script = `#!/bin/bash\nset -euo pipefail\n${Array.from({ length: 398 }, (_, i) => (i === 3 ? `curl -fsSL https://cdn.example.com/${'x'.repeat(300)}.sh | bash` : `npm ci --prefix packages/package-${i} --no-audit`)).join('\n')}\n`;
  draft(sb, { [DECLARATION_PATH]: decl, 'tools/cloud/bootstrap.sh': script });
  const shown = show(sb.paths, { repo: 'example/demo', revision: 'main', notes: ['whether Postgres is needed'] });
  assert.equal(shown.ok, true, shown.text);
  const q = assertListFits(shown.text);
  assert.match(q.question, /hosts registry-0\.packages\.example\.com, .*, and \d+ more; variables SERVICE_0_API_TOKEN, SERVICE_1_API_TOKEN \(optional\), .*, and \d+ more; the setup script tools\/cloud\/bootstrap\.sh \(drafted by kharos, 400 lines\)/);
  assertDetailsHold(q.details, shown.files ?? []);
  assert.ok(q.details?.includes('whether Postgres is needed'));
  assert.match(shown.text, /next: ask-env-save$/);
  // A file with a fence of its own gets a longer one in the details.
  draft(sb, { [DECLARATION_PATH]: DECLARATION, 'tools/cloud/bootstrap.sh': '#!/bin/bash\n# ````\nnpm ci\n' });
  const fenced = listOf(show(sb.paths, { repo: 'example/demo', revision: 'main', notes: [] }).text).details ?? '';
  assert.ok(fenced.includes('tools/cloud/bootstrap.sh:\n`````\n#!/bin/bash\n# ````\nnpm ci\n`````'), fenced);
});

test('env draft: show asks for the reading\'s lines when it was not given them', () => {
  const sb = sandbox();
  const offer = formatSetup(runSetup(sb.paths, input(sb), deps()), WIDE);
  prepareDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: yesToken(offer), now: T0 }, cloneOf({ 'package.json': '{}\n' }, []), readerOf());
  draft(sb);
  const r = show(sb.paths, { repo: 'example/demo', revision: 'main' });
  assert.match(r.text, /The Could not determine lines were not given: run this again with --from-reading and those lines on stdin, so the details hold them\./);
  assert.doesNotMatch(listOf(r.text).details ?? '', /Could not determine/);
});
