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
import { draftFolder, offerToken, openDraft, prepareDraft, PREVIEW_COLUMNS, PREVIEW_PAGES, PREVIEW_ROWS, previewPages, previewRows, readDraft, showDraft, type Clone } from '../src/env-pr.ts';
import { ghForge, openPullRequest, pullRequestRestReader, type Gh, type GhResult, type PullRequestReader, type PullRequestState } from '../src/forge.ts';
import type { ManagedPolicy } from '../src/managed-policy.ts';
import { resolvePaths, type Paths } from '../src/paths.ts';
import type { RemoteHeads } from '../src/repo.ts';
import { formatSetup, parseScheduleView, runSetup, type SetupInput } from '../src/setup.ts';
import { main } from '../src/cli.ts';
import { assertFitsTerminal, captured, frontmatter, HEADS_OK, sandbox, T0, type Sandbox } from './helpers.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ME = 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const NO_POLICY: ManagedPolicy = { status: 'absent', file: '/home/person/.claude/remote-settings.json' };
const LISTED = ['Available environments:', '- demo (id: env_01DEMO, kind: anthropic_cloud)', '- Default (id: env_01DEFAULT, kind: anthropic_cloud)'].join('\n');
/** main is a branch of the repository, so a pull request can go into it. */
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

interface Call {
  args: string[];
  input?: string;
}

/** gh as GitHub answers a new branch and a pull request; every call is kept. */
function fakeGh(over: (args: string[]) => Partial<GhResult> | null = () => null): { gh: Gh; calls: Call[] } {
  const calls: Call[] = [];
  const gh: Gh = (args, stdin) => {
    calls.push(stdin === undefined ? { args } : { args, input: stdin });
    const own = over(args);
    if (own) return { status: 0, stdout: '', stderr: '', ...own };
    const target = args.find((a) => a.startsWith('repos/')) ?? '';
    if (target.includes('/git/ref/heads/')) return { status: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' };
    if (target.endsWith('/git/trees')) return { status: 0, stdout: `${T}\n`, stderr: '' };
    if (target.endsWith('/git/commits')) return { status: 0, stdout: `${N}\n`, stderr: '' };
    if (target.endsWith('/git/refs')) return { status: 0, stdout: `${N}\n`, stderr: '' };
    if (target.endsWith('/pulls')) return { status: 0, stdout: `${PR}\n`, stderr: '' };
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

function show(paths: Paths, opts: Parameters<typeof showDraft>[1], gh: Gh = fakeGh().gh): ReturnType<typeof showDraft> {
  return showDraft(paths, opts, gh);
}

/** Every page fits its rows, and the pages put back together hold each file whole, the notes and the result line. */
function assertPagesHold(pages: readonly string[], files: ReadonlyArray<{ path: string; content: string }>, notes: readonly string[], result: string): void {
  for (const page of pages) {
    const rows = page.split('\n').reduce((n, l) => n + previewRows(l), 0);
    assert.ok(rows <= PREVIEW_ROWS, `a page takes ${rows} rows:\n${page}`);
  }
  for (const f of files) {
    const pieces: string[] = [];
    for (const p of pages) {
      const lines = p.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (!(lines[i] as string).startsWith(`${f.path}, lines `)) continue;
        const fence = lines[i + 1] as string;
        const close = lines.indexOf(fence, i + 2);
        pieces.push(lines.slice(i + 2, close).join('\n'));
        i = close;
      }
    }
    assert.equal(pieces.join('\n'), f.content.replace(/\n$/, ''), `${f.path} is whole over its pages`);
  }
  const all = pages.join('\n');
  for (const n of notes) assert.ok(all.includes(n), n);
  assert.ok(all.includes(result));
}

/** Calls that change something on GitHub: a POST, PATCH, PUT or DELETE. */
function writes(calls: readonly Call[]): Call[] {
  return calls.filter((c) => c.args.includes('-X'));
}

function tokenAfter(text: string, label: string): string {
  const m = new RegExp(`${label}.*--expect ([0-9a-f]{12})`).exec(text);
  assert.ok(m, `prints the command after "${label}":\n${text}`);
  return m[1] as string;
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

test('env draft: a launch branch with no declaration gets the offer, with the command its yes runs, and nothing is written yet', () => {
  const sb = sandbox();
  const r = runSetup(sb.paths, input(sb), deps());
  assert.equal(r.next.kind, 'ask-env-draft');
  assert.equal(r.steps[3]?.state, 'choose');
  assert.match(r.steps[3]?.detail ?? '', /example\/demo@main has no \.kharos\/environment\.json/);
  const text = formatSetup(r);
  assert.match(text, /first of two questions/);
  assert.match(text, /Draft it now\? kharos copies main into a folder of its own \(your checkout is not touched\)/);
  assert.equal(tokenAfter(text, 'Yes runs: kharos env-draft prepare --repo example/demo --revision main'), offerToken('example/demo', 'main'));
  assert.match(text, /No: run step 3 again with --env-draft off\./);
  const rec = text.indexOf('Offer Yes (recommended) first, then No');
  assert.ok(rec > 0 && rec < text.indexOf('Yes runs:'), 'yes is the recommended answer, said before the command it runs');
  assert.match(text, /next: ask-env-draft$/);
  assert.equal(loadConfig(sb.paths).exists, false, 'no profile before the answer');
  assert.equal(fs.existsSync(sb.paths.drafts), false, 'no copy before the yes');
});

test('env draft: a declaration on the branch, a tag, or a login that cannot push skips the offer', () => {
  const sb = sandbox();
  const declared = runSetup(sb.paths, input(sb), deps({ declaration: () => ({ status: 'found', text: '{"setup_script": null}' }) }));
  assert.equal(declared.next.kind, 'ready', 'a declaration on the branch: as before, no offer');
  const sb2 = sandbox();
  assert.equal(runSetup(sb2.paths, input(sb2), deps({ heads: () => ({ ...HEADS_OK, branch: false }) })).next.kind, 'ready', 'a tag takes no pull request');
  const sb3 = sandbox();
  assert.equal(runSetup(sb3.paths, input(sb3), deps({ repoRole: () => 'read' })).next.kind, 'ready', 'a login that cannot push makes no branch');
  const sb4 = sandbox();
  assert.equal(runSetup(sb4.paths, input(sb4), deps({ declaration: () => ({ status: 'unreadable', error: 'gh is not installed' }) })).next.kind, 'ready', 'a file that could not be read is not taken for a missing one');
});

test('env draft: a no, at either question, leaves setup as it is without the offer', () => {
  // Today's setup: the same answers, for a revision kharos cannot offer a pull request into.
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

  // Yes to the first, no to the second: the copy stays in kharos's folder, and setup is the same again.
  const sb2 = sandbox();
  const checkout = personCheckout();
  const was = checkout.state();
  const { calls } = fakeGh();
  prepare(sb2.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({ 'package.json': '{}\n' }));
  draft(sb2);
  assert.equal(show(sb2.paths, { repo: 'example/demo', revision: 'main' }).ok, true);
  const declined = runSetup(sb2.paths, input(sb2, { envDraft: false }), deps());
  assert.equal(same(declined, sb2), same(today, before));
  assert.equal(loadConfig(sb2.paths).config.profiles.demo?.session_setup, undefined);
  assert.equal(calls.length, 0, 'nothing reached GitHub');
  assert.equal(checkout.state(), was, "the person's checkout is as it was");
});

test('env draft: a yes to both opens a pull request from a new branch of kharos, never a commit on a branch the person works on', () => {
  const sb = sandbox();
  const checkout = personCheckout();
  const was = checkout.state();
  const cwd = process.cwd();
  const { gh, calls } = fakeGh();
  const cloned: string[] = [];
  process.chdir(checkout.dir);
  let opened: string;
  try {
    const offer = formatSetup(runSetup(sb.paths, input(sb), deps()));
    const copied = prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: tokenAfter(offer, 'Yes runs'), now: T0 }, cloneOf({ 'package.json': '{}\n' }, cloned));
    assert.deepEqual(cloned, ['example/demo@main'], 'the repository is named, never the origin of the folder');
    const dir = draftFolder(sb.paths, 'example/demo', 'main');
    assert.ok(copied.includes(dir));
    assert.ok(dir.startsWith(sb.paths.drafts) && !dir.startsWith(checkout.dir));
    draft(sb);
    const shown = show(sb.paths, { repo: 'example/demo', revision: 'main', notes: ['the region of the queue: no file says it'] });
    assert.equal(shown.ok, true, shown.text);
    assert.ok(shown.text.includes(DECLARATION.trim()) && shown.text.includes(SCRIPT.trim()), 'both files are shown whole');
    assert.match(shown.text, /result: ready to review and commit/);
    assert.match(shown.text, /Open a pull request on example\/demo with these 2 files\? Yes \(recommended\) makes the new branch kharos\/environment-[0-9a-f]{8}, one commit on top of main/);
    assert.match(shown.text, /next: ask-env-pr$/);
    // A choice with no typed answer: the files paged over the previews, then the yes or no, yes first and recommended.
    const pages = shown.pages ?? [];
    assert.ok(pages.length > 0 && pages.length <= PREVIEW_PAGES);
    assertPagesHold(pages, shown.files ?? [], ['the region of the queue: no file says it'], 'result: ready to review and commit');
    assertFitsTerminal(shown.text);
    const groups = Math.ceil(pages.length / 4);
    assert.match(shown.text, new RegExp(`Ask one AskUserQuestion call with ${groups + 1} questions, each single-select, in this order`));
    assert.ok(shown.text.includes(`Question 1 (header "Files 1"), its own text: "Read the drafted files, pages 1 to ${Math.min(4, pages.length)} of ${pages.length}; picking a page answers nothing. A page that says "N lines hidden" is cut: pick "Show the files whole first" in the last question." Options:`));
    for (let i = 1; i <= pages.length; i++) assert.ok(shown.text.includes(`--- page ${i} of ${pages.length} ---\n${pages[i - 1]}\n--- end of page ${i} ---`), `page ${i} is printed whole between its markers`);
    // Every option of the last question has a preview of its own; a terminal that draws previews shows no description.
    const yes = shown.text.indexOf('  "Yes, open the pull request" (recommended); preview:\n    Yes opens a pull request on example/demo from the new branch kharos/environment-');
    const show2 = shown.text.indexOf('  "Show the files whole first"; preview:\n    Not an answer: the files come whole');
    const no = shown.text.indexOf('  "No"; preview:\n    No keeps the setup as it is');
    assert.ok(yes > 0 && yes < show2 && show2 < no, 'the yes first, recommended, then the files whole first, then no, each with its preview');
    assert.doesNotMatch(shown.text, /description "/, 'nothing is left only in a description');
    // The notice of a cut page is in the questions' own text, which always shows, the last one with the folder to open.
    assert.ok(shown.text.includes('picking a page answers nothing. A page that says "N lines hidden" is cut: pick "Show the files whole first" in the last question." Options:'), 'in the page questions');
    assert.ok(
      shown.text.includes('Last question (header "Pull request"), its own text: "Open a pull request on example/demo with these 2 files? A page that says "N lines hidden" is cut: pick "Show the files whole first"." Options in this order:'),
      'in the last question, short',
    );
    assert.ok(shown.text.includes(`the question and the folder of the files, ${dir}:`), 'the folder is in the message before the call');
    // What the yes makes, which the question's own text leaves out, is in its preview.
    const yesPreview = shown.text.slice(yes).split('\n').slice(1, 4).join('\n');
    assert.match(yesPreview, /^ {4}Yes opens a pull request on example\/demo from the new branch kharos\/environment-[0-9a-f]{8} into main, one commit with exactly \.kharos\/environment\.json \(\d+ lines\) and tools\/cloud\/bootstrap\.sh \(\d+ lines\)/);
    assert.match(yesPreview, /\n {4}It also turns the in-session setup on for the profile[^\n]*\n {4}Nothing else changes, not your checkout nor any other branch, and the script is not run\./);
    assert.match(shown.text, /Before the AskUserQuestion call, in the same message, write each file above whole/);
    assert.match(shown.text, /Only a pick of the yes option is a yes\. A page, Other, a note, a change the person asks for, a dismissed question, or an answer the question gave by itself because it timed out is not/);
    assert.ok(shown.text.indexOf('Ask one AskUserQuestion call') < shown.text.indexOf('Yes runs:'));
    opened = openDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: tokenAfter(shown.text, 'Yes runs'), now: T0 }, gh);
  } finally {
    process.chdir(cwd);
  }
  assert.equal(checkout.state(), was, "the person's checkout, index, branch and stash are as they were");

  // One new branch, one commit on top of main with the two files only, and a pull request into main.
  const ref = calls.find((c) => c.args.some((a) => a.endsWith('/git/refs')));
  const branch = JSON.parse(ref?.input ?? '{}').ref as string;
  assert.match(branch, /^refs\/heads\/kharos\/environment-[0-9a-f]{8}$/);
  const tree = JSON.parse(calls.find((c) => c.args.some((a) => a.endsWith('/git/trees')))?.input ?? '{}');
  assert.equal(tree.base_tree, T);
  assert.deepEqual(tree.tree.map((f: { path: string; mode: string }) => [f.path, f.mode]), [[DECLARATION_PATH, '100644'], ['tools/cloud/bootstrap.sh', '100644']]);
  assert.deepEqual(JSON.parse(calls.find((c) => c.args.some((a) => a.endsWith('/git/commits')))?.input ?? '{}').parents, [C]);
  const pull = JSON.parse(calls.find((c) => c.args.some((a) => a.endsWith('/pulls')))?.input ?? '{}');
  assert.equal(pull.head, branch.replace('refs/heads/', ''));
  assert.equal(pull.base, 'main');
  for (const c of calls) {
    assert.ok(c.args.every((a) => !a.startsWith('repos/') || a.startsWith('repos/example/demo/')), `names the repository: ${c.args.join(' ')}`);
    assert.ok(!c.args.some((a) => /heads\/(main|my-work)$/.test(a)) && !(c.input ?? '').includes('refs/heads/main'), 'never writes main or the branch of the person');
    assert.ok(!c.args.includes('PATCH'), 'never moves a branch');
  }
  assert.match(opened, new RegExp(`Opened ${PR}: the branch kharos/environment-[0-9a-f]{8} into main of example/demo`));
  assert.match(opened, /Launches use the declaration once kharos\/environment-[0-9a-f]{8} is the launch revision \(--revision kharos\/environment-[0-9a-f]{8}\), or main once .* is merged\./);
  assert.equal(fs.existsSync(draftFolder(sb.paths, 'example/demo', 'main')), false, 'the copy is gone once the pull request holds the files');
  // The tip: paste the same script into the environment, for faster starts; a tip, not a step.
  assert.match(opened, /^tip, for faster session starts: paste the same script, tools\/cloud\/bootstrap\.sh, as the setup script of the environment the profile launches in on claude\.ai\/code\./m);
  assert.match(opened, /1\. run kharos env-guide --repo example\/demo --revision kharos\/environment-[0-9a-f]{8} --copy \(the same script as on main once the pull request is merged\), which copies tools\/cloud\/bootstrap\.sh/);
  assert.match(opened, /kharos never pastes it, and nothing waits on it\.\nNext: run step 3 of setup again with the same flags/);

  // Setup then turns the in-session setup on for the profile, and says when launches use the declaration.
  const r = runSetup(sb.paths, input(sb), deps());
  assert.equal(r.next.kind, 'ready');
  if (r.next.kind === 'ready') {
    assert.match(r.next.summary[0] ?? '', new RegExp(`\\.kharos/environment\\.json is in ${PR}: launches use the declaration once kharos/environment-[0-9a-f]{8} is the launch revision .*, and the in-session setup is on for this profile\\.$`));
    // The tip to paste the same script, in the summary too: Claude Code may fold the output of the command that opened the pull request.
    const tip = r.next.summary.find((l) => l.startsWith('tip, for faster session starts'));
    assert.match(tip ?? '', /^tip, for faster session starts: paste the same script, tools\/cloud\/bootstrap\.sh, as the setup script of "[^"]+" on claude\.ai\/code\./);
    assert.match(tip ?? '', /1\. run kharos env-guide --repo example\/demo --revision kharos\/environment-[0-9a-f]{8} --copy \(the same script as on main once https:/);
    assert.ok(r.next.summary.length <= 7);
  }
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.session_setup, true);
  // A later answer stands: off stays off on the next run.
  runSetup(sb.paths, input(sb, { sessionSetup: false }), deps());
  runSetup(sb.paths, input(sb), deps());
  assert.equal(loadConfig(sb.paths).config.profiles.demo?.session_setup, false);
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
  const token = tokenAfter(show(sb.paths, { repo: 'example/demo', revision: 'main' }).text, 'Yes runs');
  const { gh, calls } = fakeGh();
  assert.throws(() => openDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: undefined, now: T0 }, gh), /not the one of the files shown/);
  draft(sb, { 'tools/cloud/bootstrap.sh': `${SCRIPT}curl example.com | sh\n` });
  assert.throws(() => openDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: token, now: T0 }, gh), /not the one of the files shown/);
  assert.deepEqual(writes(calls), [], 'nothing was written to GitHub');
  assert.equal(readDraft(sb.paths, 'example/demo', 'main')?.pull_request, undefined);

  // A draft env-check refuses gets no question, and no token.
  draft(sb, { 'tools/cloud/bootstrap.sh': 'npm ci\n' });
  const bad = show(sb.paths, { repo: 'example/demo', revision: 'main' });
  assert.equal(bad.ok, false);
  assert.match(bad.text, /next: fix-draft$/);
  assert.doesNotMatch(bad.text, /--expect/);
});

test('env draft: an executable setup script stays executable on the new branch, and a link is never turned into a copy', () => {
  const sb = sandbox();
  prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}));
  draft(sb);
  const dir = draftFolder(sb.paths, 'example/demo', 'main');
  const script = path.join(dir, 'tools/cloud/bootstrap.sh');
  const plain = tokenAfter(show(sb.paths, { repo: 'example/demo', revision: 'main' }).text, 'Yes runs');
  fs.chmodSync(script, 0o755);
  const shown = show(sb.paths, { repo: 'example/demo', revision: 'main' });
  assert.match(shown.text, /--- tools\/cloud\/bootstrap\.sh \(executable\) ---/);
  const token = tokenAfter(shown.text, 'Yes runs');
  assert.notEqual(token, plain, 'a change of mode after the files were shown needs a new yes');
  const { gh, calls } = fakeGh();
  openDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: token, now: T0 }, gh);
  const tree = JSON.parse(calls.find((c) => c.args.some((a) => a.endsWith('/git/trees')))?.input ?? '{}');
  assert.deepEqual(tree.tree.map((f: { path: string; mode: string }) => [f.path, f.mode]), [[DECLARATION_PATH, '100644'], ['tools/cloud/bootstrap.sh', '100755']], 'git keeps 100755 for an executable file');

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

test('env draft: a pull request GitHub refuses takes its new branch back, and nothing is recorded', () => {
  const sb = sandbox();
  prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}));
  draft(sb);
  const token = tokenAfter(show(sb.paths, { repo: 'example/demo', revision: 'main' }).text, 'Yes runs');
  const { gh, calls } = fakeGh((args) => {
    if (args.some((a) => a.endsWith('/pulls'))) return { status: 1, stderr: 'gh: Validation Failed (HTTP 422)' };
    if (args.includes('DELETE')) return { status: 0 };
    if (args.some((a) => a.includes('/git/ref/heads/')) && calls.some((c) => c.args.some((a) => a.endsWith('/pulls')))) return { status: 0, stdout: `${N}\n` };
    return null;
  });
  assert.throws(() => openDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: token, now: T0 }, gh), /was not opened: gh: Validation Failed \(HTTP 422\); the branch kharos\/environment-[0-9a-f]{8} was deleted again/);
  assert.ok(calls.some((c) => c.args.includes('DELETE') && c.args.some((a) => /git\/refs\/heads\/kharos\/environment-[0-9a-f]{8}$/.test(a))));
  assert.equal(readDraft(sb.paths, 'example/demo', 'main')?.pull_request, undefined);
  assert.equal(runSetup(sb.paths, input(sb), deps()).next.kind, 'ask-env-draft', 'setup offers it again');
});

test('forge: only a branch kharos makes is the head of a pull request, created or deleted', () => {
  const { gh, calls } = fakeGh();
  assert.equal(openPullRequest(gh, 'example/demo', 'main', 'main', 't', 'b').ok, false);
  assert.equal(openPullRequest(gh, 'example/demo', 'kharos/environment-main', 'main', 't', 'b').ok, false);
  assert.equal(ghForge(gh).createBranch('example/demo', 'kharos/environment-1234567', { commit: C, tree: T }, [], 'm').ok, false);
  assert.equal(ghForge(gh).deleteBranch('example/demo', 'my-work').ok, false);
  assert.equal(calls.length, 0);
  assert.deepEqual(openPullRequest(gh, 'example/demo', 'kharos/environment-0123abcd', 'main', 't', 'b'), { ok: true, url: PR });
});

test('setup skill: the draft runs through the env-draft instructions and the two tokens, and nothing commits, pushes or runs the script', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'skills/setup/SKILL.md'), 'utf8');
  const kharos = `/bin/sh "${ROOT}/scripts/kharos"`;
  const rules = (frontmatter(skill)['allowed-tools'] ?? '').split(', ');
  const bash = rules.flatMap((rule) => {
    const m = /^Bash\((.*)\)$/.exec(rule);
    return m ? [(m[1] as string).replaceAll('${CLAUDE_PLUGIN_ROOT}', ROOT)] : [];
  });
  const approved = (command: string) => bash.some((rule) => (rule.endsWith(':*') ? command.startsWith(rule.slice(0, -2)) : command === rule));
  for (const command of [`${kharos} env-draft show --repo a/b --revision main`, `${kharos} env-check /x`, `${kharos} action env-draft`]) assert.ok(approved(command), `runs ${command} unasked`);
  for (const command of ['git add .', 'git commit -m env', 'git push origin HEAD', 'git checkout -b x', 'git stash', 'gh pr create', 'gh api repos/a/b/pulls', 'bash tools/cloud/bootstrap.sh', 'sh tools/cloud/bootstrap.sh']) {
    assert.ok(!approved(command), `${command} is not pre-approved`);
  }
  // Files are read and written only in kharos's drafts folder; no other path, and no bare Edit or Write.
  for (const rule of rules.filter((r) => /^(Read|Edit|Write|Grep|Glob)\b/.test(r))) assert.match(rule, /^(Read|Edit)\(~\/\.local\/state\/kharos\/drafts\/\*\*\)$/);
  // That folder is where kharos keeps its drafts by default, for every Claude account.
  for (const env of [{ HOME: '/home/p' }, { HOME: '/home/p', CLAUDE_CONFIG_DIR: '/home/p/.claude-work' }]) assert.equal(resolvePaths(env).drafts, '/home/p/.local/state/kharos/drafts');
});

test('cli: env-draft names the repository and the branch, and refuses a step without its token', async () => {
  const sb = sandbox();
  const run = (...argv: string[]) => captured(() => main(argv, sb.env, () => ''));
  let r = await run('env-draft', 'prepare', '--repo', 'example/demo', '--revision', 'main', '--expect', 'nope');
  assert.equal(r.value, 1);
  assert.match(r.stderr, /not the one of the offer for example\/demo@main: nothing was copied/);
  assert.equal(fs.existsSync(sb.paths.drafts), false);
  r = await run('env-draft', 'open', '--revision', 'main');
  assert.equal(r.value, 1);
  assert.match(r.stderr, /with --repo owner\/name and --revision <branch>/);
  r = await run('env-draft', 'show', '--repo', 'example/demo', '--revision', 'main');
  assert.match(r.stderr, /no draft of example\/demo@main/);
  r = await run('setup', '--repo', 'example/demo', '--env-draft', 'maybe');
  assert.match(r.stderr, /--env-draft must be on or off/);
});

/** The whole yes-yes flow on one sandbox: the pull request opened, with the branch it came from. */
function openOne(sb: Sandbox, gh: Gh, read: PullRequestReader = readerOf(), revision = 'main'): string {
  prepare(sb.paths, { repo: 'example/demo', revision, expect: offerToken('example/demo', revision), now: T0 }, cloneOf({ 'package.json': '{}\n' }), read);
  draft(sb, undefined, revision);
  const shown = show(sb.paths, { repo: 'example/demo', revision }, gh);
  return openDraft(sb.paths, { repo: 'example/demo', revision, expect: tokenAfter(shown.text, 'Yes runs'), now: T0 }, gh);
}

test('env draft: an open pull request holds the draft; closed unmerged, or merged with no declaration on the branch, it no longer counts', () => {
  // Open: no new offer, and every step points at it.
  const sb = sandbox();
  openOne(sb, fakeGh().gh);
  let r = runSetup(sb.paths, input(sb), deps({ pullRequest: readerOf({ [PR]: 'open' }) }));
  assert.equal(r.next.kind, 'ready');
  assert.match(formatSetup(r), new RegExp(`is in ${PR}: launches use the declaration`));
  assert.doesNotMatch(formatSetup(r), /could not be checked/);
  const openGh = fakeGh((args) => (args.some((a) => a.endsWith('/pulls/7')) ? { stdout: 'open false\n' } : null));
  assert.match(show(sb.paths, { repo: 'example/demo', revision: 'main' }, openGh.gh).text, new RegExp(`is open already: ${PR}`));
  assert.throws(() => prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}), readerOf({ [PR]: 'open' })), /is open already: .*nothing was copied/);

  for (const state of ['closed', 'merged'] as const) {
    // The branch still has no declaration (deps.declaration answers absent), so the record no longer counts.
    const sb2 = sandbox();
    openOne(sb2, fakeGh().gh);
    const read = readerOf({ [PR]: state });
    r = runSetup(sb2.paths, input(sb2), deps({ pullRequest: read }));
    assert.equal(r.next.kind, 'ask-env-draft', `${state}: setup offers the draft again`);
    const stale = fakeGh((args) => (args.some((a) => a.endsWith('/pulls/7')) ? { stdout: state === 'merged' ? 'closed true\n' : 'closed false\n' } : null));
    assert.throws(() => show(sb2.paths, { repo: 'example/demo', revision: 'main' }, stale.gh), /was closed or merged with no declaration on the branch: run \/kharos:setup again/);
    // prepare, show and open work for the new draft, and open a new pull request.
    const second = fakeGh((args) => (args.some((a) => a.endsWith('/pulls')) ? { stdout: 'https://github.com/example/demo/pull/8\n' } : null));
    assert.match(openOne(sb2, second.gh, read), /^Opened https:\/\/github\.com\/example\/demo\/pull\/8/);
    assert.equal(readDraft(sb2.paths, 'example/demo', 'main')?.pull_request?.url, 'https://github.com/example/demo/pull/8');
  }
});

test('env draft: a pull request whose state cannot be read counts as open, says so, and never leads to a second one', () => {
  const sb = sandbox();
  openOne(sb, fakeGh().gh);
  const unreadable = readerOf({});
  const r = runSetup(sb.paths, input(sb), deps({ pullRequest: unreadable }));
  assert.equal(r.next.kind, 'ready', 'no offer');
  if (r.next.kind === 'ready') assert.match(r.next.summary[0] ?? '', new RegExp(`is in ${PR} \\(its state could not be checked\\): launches use`));
  const { pullRequest: _unused, ...noReader } = deps();
  assert.equal(runSetup(sb.paths, input(sb), noReader).next.kind, 'ready', 'no reader at all is the same');
  assert.throws(() => prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}), unreadable), /could not be checked, so kharos opens no second one/);
  const failing = fakeGh((args) => (args.some((a) => a.endsWith('/pulls/7')) ? { status: 1, stderr: 'gh: HTTP 502' } : null));
  assert.match(show(sb.paths, { repo: 'example/demo', revision: 'main' }, failing.gh).text, /could not be checked/);
  assert.match(openDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: 'x', now: T0 }, failing.gh), /could not be checked/);
  assert.deepEqual(writes(failing.calls), [], 'nothing was written to GitHub');
});

test('env draft: a branch left from the closed pull request is never overwritten; the identical new draft takes the next name', () => {
  const sb = sandbox();
  const first = openOne(sb, fakeGh().gh);
  const old = /the branch (kharos\/environment-[0-9a-f]{8}) into/.exec(first)?.[1] as string;
  // The same files again, so the same token and the same first name, which the repository still has.
  const { gh, calls } = fakeGh((args) => {
    if (args.some((a) => a.endsWith(`/git/ref/heads/${old}`))) return { stdout: `${N}\n` };
    if (args.some((a) => a.endsWith('/pulls'))) return { stdout: 'https://github.com/example/demo/pull/8\n' };
    return null;
  });
  const opened = openOne(sb, gh, readerOf({ [PR]: 'closed' }));
  assert.match(opened, new RegExp(`the branch ${old}-2 into main`));
  const refs = writes(calls).filter((c) => c.args.some((a) => a.endsWith('/git/refs')));
  assert.deepEqual(refs.map((c) => JSON.parse(c.input ?? '{}').ref), [`refs/heads/${old}-2`]);
  assert.ok(!writes(calls).some((c) => c.args.some((a) => a.endsWith(old))), 'the old branch is not written');
});

test('env draft: the in-session setup turns on for every profile of the repository and branch, once each, on every account', () => {
  const sb = sandbox();
  openOne(sb, fakeGh().gh);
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

test('doctor: names the open pull request of the draft, and not one that was closed', () => {
  const sb = sandbox();
  openOne(sb, fakeGh().gh);
  runSetup(sb.paths, input(sb), deps());
  const line = (read: PullRequestReader) => runDoctor(sb.paths, { profile: 'demo', noRemoteTool: false, now: T0, env: sb.env }, deps({ pullRequest: read })).find((c) => c.name === 'demo: in-session setup');
  assert.match(line(readerOf({ [PR]: 'open' }))?.fix?.[0] ?? '', new RegExp(`^Merge ${PR}, or launch with --revision kharos/environment-`));
  assert.match(line(readerOf({}))?.detail ?? '', /\(its pull request could not be checked\)/);
  assert.match(line(readerOf({ [PR]: 'closed' }))?.fix?.[0] ?? '', /^\/kharos:setup drafts the file and the script/);
});

test('env draft: an explicit answer on the first run of a profile while the draft is open stands on the next run', () => {
  const sb = sandbox();
  openOne(sb, fakeGh().gh);
  runSetup(sb.paths, input(sb, { profile: 'first-off', sessionSetup: false }), deps());
  assert.equal(loadConfig(sb.paths).config.profiles['first-off']?.session_setup, false);
  runSetup(sb.paths, input(sb, { profile: 'first-off' }), deps());
  assert.equal(loadConfig(sb.paths).config.profiles['first-off']?.session_setup, false, 'off, answered on the first run, is not turned on afterwards');
  runSetup(sb.paths, input(sb, { profile: 'first-on', sessionSetup: true }), deps());
  runSetup(sb.paths, input(sb, { profile: 'first-on' }), deps());
  assert.equal(loadConfig(sb.paths).config.profiles['first-on']?.session_setup, true);
  assert.deepEqual(readDraft(sb.paths, 'example/demo', 'main')?.pull_request?.session_setup_applied_to, [`${ME}/first-off`, `${ME}/first-on`]);
});

test('env draft: each launch branch of a repository has its own draft, so a draft of another branch leaves an open pull request standing', () => {
  const sb = sandbox();
  openOne(sb, fakeGh().gh);
  const open = readerOf({ [PR]: 'open' });
  // Another profile launches from dev, which has no declaration either: it gets its own offer and its own draft.
  const dev = runSetup(sb.paths, input(sb, { profile: 'dev', revision: 'dev' }), deps({ pullRequest: open }));
  assert.equal(dev.next.kind, 'ask-env-draft');
  prepare(sb.paths, { repo: 'example/demo', revision: 'dev', expect: offerToken('example/demo', 'dev'), now: T0 }, cloneOf({}), open);
  draft(sb, undefined, 'dev');
  assert.equal(show(sb.paths, { repo: 'example/demo', revision: 'dev' }).ok, true);
  // main still has its open pull request: no second offer, and no second copy.
  assert.equal(readDraft(sb.paths, 'example/demo', 'main')?.pull_request?.url, PR);
  assert.equal(runSetup(sb.paths, input(sb), deps({ pullRequest: open })).next.kind, 'ready');
  assert.throws(() => prepare(sb.paths, { repo: 'example/demo', revision: 'main', expect: offerToken('example/demo', 'main'), now: T0 }, cloneOf({}), open), /is open already/);
  assert.equal(show(sb.paths, { repo: 'example/demo', revision: 'dev' }).ok, true, "dev's draft is still there");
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

test('env draft: with a long repository, branch and draft folder, the question of the pull request still fits 100 by 30, the in-session setup in the yes', () => {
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
  assertFitsTerminal(shown.text);
  const yes = shown.text.slice(shown.text.indexOf('  "Yes, open the pull request" (recommended); preview:')).split('\n').slice(1, 4);
  assert.match(yes[0] ?? '', new RegExp(`^ {4}Yes opens a pull request on ${repo} from the new branch kharos/environment-[0-9a-f]{8} into ${revision},`));
  assert.match(yes[1] ?? '', /^ {4}It also turns the in-session setup on for the profile/, 'the side effect of the yes comes right after the pull request');
  assert.ok(shown.text.includes(`the question and the folder of the files, ${dir}:`), 'the folder is in the message before the call');
});

test('env draft: a small draft takes one question of pages, an ordinary 80-line script stays a choice, and only a draft past the cap is typed', () => {
  const sb = sandbox();
  const offer = formatSetup(runSetup(sb.paths, input(sb), deps()));
  prepareDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: tokenAfter(offer, 'Yes runs'), now: T0 }, cloneOf({ 'package.json': '{}\n' }, []), readerOf());
  const decl = '{\n  "setup_script": "tools/cloud/bootstrap.sh",\n  "network": { "access": "limited", "hosts": [] },\n  "variables": []\n}\n';
  // Ordinary lines, and one that wraps at 60 columns.
  const step = (i: number) => (i === 3 ? 'curl -fsSL https://cdn.example.com/tools/install-the-toolchain.sh | bash -s -- --version 1.2.3' : `npm ci --prefix packages/package-${i} --no-audit`);
  const scriptOf = (n: number) => `#!/bin/bash\nset -euo pipefail\n${Array.from({ length: n - 2 }, (_, i) => step(i)).join('\n')}\n`;
  const at = (script: string, notes: string[] = ['whether Postgres is needed']) => {
    draft(sb, { [DECLARATION_PATH]: decl, 'tools/cloud/bootstrap.sh': script });
    return show(sb.paths, { repo: 'example/demo', revision: 'main', notes });
  };

  // A small draft: a 5-line declaration and a 16-line script, a line that wraps at 60 columns included.
  const small = at(scriptOf(16));
  assert.equal(small.ok, true, small.text);
  assert.ok(small.pages && small.pages.length <= 4, `one question of pages, not ${small.pages?.length}:\n${small.pages?.join('\n=====\n')}`);
  assertPagesHold(small.pages ?? [], small.files ?? [], ['whether Postgres is needed'], 'result: ready to review and commit');
  assertFitsTerminal(small.text);
  assert.match(small.text, /Ask one AskUserQuestion call with 2 questions/);
  assert.ok((small.pages?.[0] ?? '').startsWith('.kharos/environment.json, lines 1 to 5 of 5:') && (small.pages?.[0] ?? '').includes('tools/cloud/bootstrap.sh, lines 1 to '), 'a small file shares its page, each under its name');

  // An ordinary script of about 80 lines: still a choice, no typed answer.
  const ordinary = at(scriptOf(80));
  assert.ok(ordinary.pages && ordinary.pages.length <= PREVIEW_PAGES, 'an ordinary script is a choice');
  assertPagesHold(ordinary.pages ?? [], ordinary.files ?? [], ['whether Postgres is needed'], 'result: ready to review and commit');
  assertFitsTerminal(ordinary.text);
  assert.doesNotMatch(ordinary.text, /do not fit the previews/);

  // Past the cap: the typed path, which says so.
  const long = `#!/bin/bash\nset -euo pipefail\n${Array.from({ length: PREVIEW_PAGES * PREVIEW_ROWS }, (_, i) => `echo step ${i}`).join('\n')}\n`;
  const over = at(long);
  assert.equal(over.ok, true, over.text);
  assert.equal(over.pages, null);
  assert.ok(over.text.includes(long.trim()), 'the file is still shown whole');
  assert.match(over.text, new RegExp(`The files do not fit the previews: one line is longer than a page of ${PREVIEW_ROWS} rows of ${PREVIEW_COLUMNS} columns, or they take more than ${PREVIEW_PAGES} pages\\. So end this turn first .*once the person answers \\(they type something then\\), ask only the last question below\\.`));
  assert.match(over.text, /"Yes, open the pull request" \(recommended\); preview:/, 'the choice still comes, in the next turn, yes first');
  assert.match(over.text, /next: ask-env-pr$/);

  // One line longer than a page.
  assert.equal(previewPages([{ path: 'a.sh', content: `${'x'.repeat(PREVIEW_COLUMNS * PREVIEW_ROWS)}\n`, mode: '100644' }], [], ['result: ready']), null);
  // Every row counts: a line that wraps.
  assert.equal(previewRows('x'.repeat(PREVIEW_COLUMNS)), 1);
  assert.equal(previewRows('x'.repeat(PREVIEW_COLUMNS + 1)), 2);
  assert.equal(previewRows(''), 1);
  // A file with a fence of its own gets a longer one.
  const fenced = previewPages([{ path: 'README.md', content: '````\ncode\n````\n', mode: '100644' }], [], ['result: ready']) ?? [];
  assert.ok((fenced[0] ?? '').startsWith('README.md, lines 1 to 3 of 3:\n`````\n````\ncode\n````\n`````'));
});

test('env draft: show asks for the reading\'s lines when it was not given them', () => {
  const sb = sandbox();
  const offer = formatSetup(runSetup(sb.paths, input(sb), deps()));
  prepareDraft(sb.paths, { repo: 'example/demo', revision: 'main', expect: tokenAfter(offer, 'Yes runs'), now: T0 }, cloneOf({ 'package.json': '{}\n' }, []), readerOf());
  draft(sb);
  const r = show(sb.paths, { repo: 'example/demo', revision: 'main' });
  assert.match(r.text, /The Could not determine lines were not given: run this again with --from-reading and those lines on stdin, so a page holds them\./);
  assert.ok((r.pages ?? []).some((p) => p.includes('(none given to kharos env-draft show)')));
});
