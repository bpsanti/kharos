// The local CLI: `kharos <command>`. It never opens a network connection to Anthropic and never reads a
// credential; the skills drive RemoteTrigger, and the hooks (`kharos hook <event>`) read its answers.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { accountPlan, readAuthStatus } from './account.ts';
import { action } from './actions.ts';
import { appendLine, StateError } from './fsutil.ts';
import * as cmd from './commands.ts';
import { ConfigError, loadConfig, normalizeRepo, pickProfile, repoSlug, type OutputConfig } from './config.ts';
import { deferToPlugin } from './defer.ts';
import { formatChecks, realDeps, runDoctor } from './doctor.ts';
import {
  buildGuide,
  copyToClipboard,
  CREATE_URL,
  formatGuide,
  GuideError,
  openBrowser,
} from './environment.ts';
import { checkDraft } from './draft.ts';
import { listLocalText, prepareDraft, realClone, reviewLocal, saveDraft, shareLocal, showDraft, showLocal, type DraftDeps } from './env-pr.ts';
import { deleteLocal, draftedInTheWay, effective, listLocal, loadLocal, localFile, localLabel, readOnce, repoKey, scriptOf, shownFile } from './local-env.ts';
import { DECLARATION_PATH } from './declaration.ts';
import { hooksBlocked, readManagedPolicy } from './managed-policy.ts';
import { cannotPush, MANAGED_HOOKS_ONLY } from './setup-hook.ts';
import { kick, KICKS_QUEUE, permissionDenied, postToolUse, postToolUseFailure, preToolUse, sessionStart, stop, type Ctx, type HookInput } from './hook.ts';
import { dispatchQueued, kickQueue } from './queue.ts';
import { LaunchError, preflightLine, prepare, readInstruction, setupLine } from './launch.ts';
import { ghForge, pullRequestRestReader, realGh } from './forge.ts';
import { configDirOf, resolvePaths, sharedPaths, type Paths } from './paths.ts';
import { accountPolicy, readAccountPolicy } from './org-confirmations.ts';
import { formatSetup, parseScheduleView, readShownSetup, runSetup, saveShownSetup, SetupError, setupView } from './setup.ts';
import { formatHookDecisions } from './approvals.ts';
import { applyUnblockAll, showUnblockAll, withNoOrgSettings } from './unblock-all.ts';
import { preflight, readRemoteFile } from './permissions.ts';
import { answerRule, formatRuleDecisions, revokeRule } from './rule-decisions.ts';
import { initialCommit, readRemoteHeads, readRepoRole } from './repo.ts';
import { addIntent } from './state.ts';
import { readOutbox } from './events.ts';
import { deliver } from './outputs/index.ts';
import { checkTarget, DEDICATED_FOOTER } from './outputs/firstmate.ts';
import path from 'node:path';
import { detachFollower, followLoop, sendAndFollow, startFollowers } from './follow.ts';
import { accountRows, launchLines, withUsage } from './usage.ts';
import { addAccount, claudeOn, configDirNote, launchTarget, loadDeclared, locate, otherAccounts, relabel, removeAccount, sameLogin, type Located } from './declared.ts';
import { declareDetected, detectAccounts, formatDetection } from './detect.ts';
import { elsewhereNote, healthAll, listView, pinAccount, showAccounts } from './account-commands.ts';
import { renderListView, type ListView } from './list-view.ts';
import { lookFor, PLAIN } from './render.ts';
import { fireElsewhere, fireHint, readElsewhere } from './fire.ts';
import type { Session } from './registry.ts';
import { acknowledge, ROLE_ENV, wait, WAIT_DEFAULTS } from './wait.ts';
import { applyUpdate, backgroundCheck, formatRelease, readReleaseView, realClaudeRunner, realReleaseDeps, updateNotice } from './release.ts';

/** The flags each command reads: the rest are refused, so none is taken for another's value or ignored. */
interface FlagSpec {
  booleans: readonly string[];
  values: readonly string[];
}

const NO_FLAGS: FlagSpec = { booleans: [], values: [] };

export const COMMAND_FLAGS: Record<string, FlagSpec> = {
  prepare: {
    booleans: ['no-push', 'queue'],
    values: ['account', 'profile', 'model', 'revision', 'title', 'file', 'session', 'output', 'status-file', 'firstmate-home', 'firstmate-mode'],
  },
  fire: NO_FLAGS,
  accounts: { booleans: ['declare'], values: ['profile'] },
  action: { booleans: [], values: ['session'] },
  resume: NO_FLAGS,
  rearm: NO_FLAGS,
  show: NO_FLAGS,
  list: { booleans: ['all', 'json'], values: [] },
  log: { booleans: ['full'], values: ['session'] },
  send: NO_FLAGS,
  result: NO_FLAGS,
  close: { booleans: ['ask-stop'], values: [] },
  dispatch: { booleans: [], values: ['retry'] },
  environments: { booleans: [], values: ['session', 'repo'] },
  'env-check': NO_FLAGS,
  'env-draft': { booleans: ['from-reading'], values: ['repo', 'revision', 'expect'] },
  env: { booleans: [], values: ['revision', 'expect'] },
  'env-guide': { booleans: ['copy', 'open'], values: ['repo', 'revision', 'profile'] },
  doctor: { booleans: ['no-remote-tool', 'verbose'], values: ['profile', 'update'] },
  'release-check': NO_FLAGS,
  setup: {
    booleans: ['from-schedule', 'confirmed', 'no-remote-tool', 'no-org-settings', 'json', 'last'],
    values: ['repo', 'profile', 'revision', 'environment', 'permissions', 'max-open', 'unblock-expect', 'adopt', 'session-setup', 'env-draft'],
  },
  'repo-init': NO_FLAGS,
  'permissions unblock-all': { booleans: ['no-org-settings'], values: ['expect'] },
  'permissions preflight': { booleans: ['stdin'], values: ['account', 'profile', 'revision', 'file'] },
  'permissions approvals': { booleans: ['all'], values: ['session', 'limit'] },
  'permissions rules': { booleans: [], values: ['account', 'repo', 'expect'] },
  wait: { booleans: [], values: ['since', 'max', 'min-interval', 'max-interval'] },
  followers: NO_FLAGS,
  follow: { booleans: ['detach'], values: ['since'] },
  health: NO_FLAGS,
};

const PERMISSION_FLAGS_GONE = 'was removed with the per-checkout permission commands; /kharos:permissions (unblock all) replaces them';

/** What a caller of a flag kharos no longer takes is told instead. */
const REMOVED_FLAGS: Record<string, string> = {
  refresh: 'was removed: the followers keep the registry fresh',
  cached: 'was removed: a shell read without --session already prints the stored events',
  json: 'was removed',
  model: 'was removed from setup: set the model per launch with /kharos:run, or in the configuration file',
  deadline:
    'was removed: kharos never ends a session at a time any more. A session ends with its own KHAROS-DONE, with /kharos:close, once every pull request it opened is merged or closed, or when the platform archives or removes it; launch again without --deadline',
  stopped: 'was removed: /kharos:close ends the session and frees its watch.max_open slot at once',
  tools: 'was removed',
  connectors: 'was removed',
  'no-connectors': 'was removed',
  default: 'was removed',
  'account-mode': 'was removed: /kharos:permissions (unblock all) sets the account mode',
  'account-expect': 'was removed: /kharos:permissions (unblock all) sets the account mode',
  launch: 'was removed: permissions preflight always reads the branch a launch starts on',
  ...Object.fromEntries(
    ['mirror', 'unmirror', 'uninstall', 'broad', 'unblock', 'no-unblock', 'org-confirmed', 'allow', 'allow-prefix', 'drop', 'fingerprint'].map((f) => [f, PERMISSION_FLAGS_GONE]),
  ),
};

export interface Args {
  positional: string[];
  flags: Record<string, string | true>;
}

/** The command as COMMAND_FLAGS names it: `permissions` with its subcommand. */
function commandName(command: string | undefined, rest: readonly string[]): string {
  return command === 'permissions' ? `permissions ${rest[0] ?? ''}` : (command ?? '');
}

export function parseArgs(argv: string[], spec: FlagSpec, command: string): Args {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  const refuse = (name: string): never => {
    const gone = Object.hasOwn(REMOVED_FLAGS, name) ? REMOVED_FLAGS[name] : undefined;
    throw new cmd.CommandError(gone ? `--${name} ${gone}` : `${command} does not take --${name}`);
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const name = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (spec.booleans.includes(name)) {
        if (eq > 0) throw new cmd.CommandError(`--${name} takes no value`);
        flags[name] = true;
      } else if (spec.values.includes(name)) {
        let v: string | undefined;
        if (eq > 0) v = a.slice(eq + 1);
        else {
          v = argv[i + 1];
          if (v === undefined) throw new cmd.CommandError(`--${name} needs a value`);
          if (v.startsWith('--')) throw new cmd.CommandError(`--${name} needs a value, but the next argument is ${v}`);
          i++;
        }
        if (v === '') throw new cmd.CommandError(`--${name} needs a value, but it is empty`);
        flags[name] = v;
      } else refuse(name);
      continue;
    }
    positional.push(a);
  }
  return { positional, flags };
}

function flag(args: Args, name: string): string | undefined {
  const v = args.flags[name];
  return typeof v === 'string' ? v : undefined;
}

function intFlag(args: Args, name: string): number | undefined {
  const v = flag(args, name);
  if (v === undefined) return undefined;
  if (!/^\d+$/.test(v) || Number(v) <= 0) throw new cmd.CommandError(`--${name} must be a positive whole number`);
  return Number(v);
}

function onOff(v: string, name: string): boolean {
  if (v !== 'on' && v !== 'off') throw new cmd.CommandError(`--${name} must be on or off`);
  return v === 'on';
}

function readStdin(): string {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function need(args: Args, i: number, what: string): string {
  const v = args.positional[i];
  if (!v) throw new cmd.CommandError(`missing ${what}`);
  return v;
}

const USAGE = `usage: kharos <command>
  prepare [--account a] [--profile p] [--model m] [--revision r] [--title t] [--file f] [--no-push] [--queue] [--session id]   (instruction on stdin)
          [--output firstmate --status-file <home>/state/<task>.status --firstmate-home <home> [--firstmate-mode shared|dedicated]]
  accounts | accounts detect [--declare <name>=<folder>...] | accounts add <name> <folder> | accounts remove <name> | accounts pin <name> [--profile p] | accounts unpin [--profile p]   (the Claude accounts declared on this machine, with their usage; a launch goes to the one a person names or pins, never to one kharos picks)
  fire <id>   (the create and the one run of a launch prepared for another account than the one in use, through that account's own claude)
  resume <id> | rearm <id> | show <id> | list [--all] [--json] | log <id> [lines] [--full] (stored events, from a shell) | log <id> [lines] --session id (a read, from Claude Code)
  send <id>   (text on stdin) | result <id> | close <id> [--ask-stop]
  doctor [--profile p] [--no-remote-tool] [--verbose] | doctor --update <version>   (updates the kharos plugin to that release, after the person said yes) | environments --session id [--repo url]
  env-guide (--repo url [--revision r] | [--profile p]) [--copy] [--open] | repo-init <owner/name>
  env-check [folder]   (the .kharos/environment.json and the setup script of a checkout, checked; nothing is run or written)
  env-draft prepare --repo owner/name --revision r --expect token | env-draft show --repo owner/name --revision r [--from-reading (its Could not determine lines, on stdin)] | env-draft save --repo owner/name --revision r --expect token
        (used by /kharos:setup: a copy of the branch to draft the environment in, its summary, and the drafted environment kept on this machine, each after the person's yes)
  env | env show <owner/name> | env share <owner/name> [--revision r] [--expect token] | env review <owner/name> [--revision r] [--expect token] | env delete <owner/name>
        (the cloud environments /kharos:setup saved on this machine: shared with the team as a pull request, a changed repository script kept, or one deleted)
  setup --repo owner/name [--profile name] [--revision r] [--from-schedule (what /schedule listed, on stdin)] [--environment <name|env_...|new>] [--confirmed]
        [--permissions <as-is|unblock-all [--unblock-expect token [--no-org-settings]]>] [--session-setup <on|off>] [--env-draft off] [--adopt <profile,...|none>] [--max-open n] [--no-remote-tool] [--json]
        | setup --last --json   (the list the last setup printed, as data: the kharos mod of Claude Code draws it under that call)
  permissions unblock-all show [on|off] | permissions unblock-all <on|off> --expect <token> [--no-org-settings, with on]   (everything kharos can free for this account, in one step, or what it turned on taken back)
  permissions preflight [--account a] [--profile p] [--revision r] (--stdin | --file f)   (the prompts a launch is likely to hit; the instruction on stdin or in a file)
  permissions approvals [--all] [--session k-0001] [--limit n]   (what the permission hook allowed, as kharos read it from the session logs)
  permissions rules [--account a] [--repo owner/name] | permissions rules <confirm|decline> <rule> --repo owner/name [--account a] --expect <token> | permissions rules revoke <rule> --repo owner/name [--account a]   (the wide rules you confirmed or declined; the preflight prints the commands)
  wait <id> [--since key] [--max s] [--min-interval s] [--max-interval s] | followers [id] | health
  follow <id> [--detach] [--since key]   (the follower's loop without a model: one JSON line per change, until the session ends)
  action [name] [--session id] | dispatch [--retry ids] | release-check | hook <pre-tool-use|post-tool-use|post-tool-use-failure|permission-denied|session-start|stop>   (used by the plugin itself)`;

export async function main(argv: string[], env: NodeJS.ProcessEnv = process.env, stdin: () => string = readStdin): Promise<number> {
  const paths = resolvePaths(env);
  const now = Date.now();
  const [command, ...rest] = argv;

  if (command === 'hook') return runHook(rest[0] ?? '', { paths, now, env }, stdin);

  try {
    // A command kharos does not have gets no flag parsing: the switch below says so.
    const name = commandName(command, rest);
    const spec = Object.hasOwn(COMMAND_FLAGS, name) ? COMMAND_FLAGS[name] : undefined;
    const args: Args = spec ? parseArgs(rest, spec, name) : { positional: rest, flags: {} };
    const out = (text: string) => process.stdout.write(text.endsWith('\n') ? text : text + '\n');
    // The session a command names, with the files and the environment of the account that launched it.
    const session = (): Located => locate(paths, env, need(args, 0, 'session id'));
    const say = (at: Located, text: string) => out(relabel(text, at));
    // The line about a newer kharos, at most once a day, on the commands a person runs to launch and look.
    const notice = () => {
      const line = updateNotice(paths, env, now);
      if (line) out(line);
    };
    switch (command) {
      case 'prepare': {
        const extra = launchOutputs(args);
        const target = launchTarget(paths, env, { account: flag(args, 'account'), profile: flag(args, 'profile') });
        const to = target.accounts;
        const usage = to ? await withUsage(accountRows(to.declared, paths, env), env, now) : [];
        const launch = () => prepare(target.paths, {
          extra_outputs: extra.outputs,
          footer_lines: extra.footer,
          ...(args.flags['no-push'] === true ? { no_push: true } : {}),
          ...(args.flags.queue === true ? { queue: true } : {}),
          instruction: readInstruction(flag(args, 'file'), stdin),
          ...(target.profile !== undefined ? { profile: target.profile } : {}),
          ...(to ? { account: { name: to.account?.name ?? null, config_dir: configDirOf(target.env), elsewhere: to.elsewhere } } : {}),
          ...(flag(args, 'model') !== undefined ? { model: flag(args, 'model') as string } : {}),
          ...(flag(args, 'revision') !== undefined ? { revision: flag(args, 'revision') as string } : {}),
          ...(flag(args, 'title') !== undefined ? { title: flag(args, 'title') as string } : {}),
          claude_session: flag(args, 'session') ?? null,
          now,
          env: target.env,
        });
        let s: Session;
        try {
          s = launch();
        } catch (err) {
          if (err instanceof LaunchError && to?.elsewhere && to.account) throw new LaunchError([...err.lines, elsewhereNote(to.account)]);
          throw err;
        }
        // Which account the launch goes to, and how much each one has used, before anything is fired.
        const accountLines = to ? launchLines(usage, to) : [];
        const dirNote = configDirNote(env, to?.declared ?? { accounts: [] });
        if (dirNote) accountLines.push(`account note: ${dirNote}`);
        const pre = [preflightLine(s), setupLine(s), ...accountLines].filter((l) => l !== null && l !== '').join('\n');
        if (s.step === 'queued') {
          out(
            `${s.id} queued: every watch.max_open slot is taken. It fires by itself when one frees: kharos then creates and runs it from a headless Claude Code in auto mode, a paid action with nobody present, and a follower process follows it.${pre ? `\n${pre}` : ''}\nkharos list shows its place; /kharos:close ${s.id} cancels it. Do not call RemoteTrigger for it now.`,
          );
          notice();
          return 0;
        }
        const next = to?.elsewhere
          ? `Next: run the kharos command with \`fire ${s.id}\`, once. Do not call RemoteTrigger for it: it would act on the account in use. A headless Claude Code of account ${to.account?.name} then creates it and runs it, in auto mode, where Claude Code's classifier reviews each call.`
          : `Next: call RemoteTrigger with action "create" and body {"kharos_launch":"${s.id}"}.`;
        out(`${s.id} prepared: ${s.profile}, ${s.model}${s.no_push ? ', no push asked' : ''}.${pre ? `\n${pre}` : ''}\n${next}`);
        notice();
        return 0;
      }
      case 'action':
        out(action(args.positional[0], flag(args, 'session'), env.CLAUDE_PLUGIN_ROOT));
        return 0;
      case 'resume':
        {
          const at = session();
          const text = cmd.resume(at.paths, at.ref);
          // Read again: a queued launch that takes a free slot is prepared now.
          say(at, fireHint(session()) ?? text);
        }
        return 0;
      case 'rearm': {
        const at = session();
        say(at, cmd.rearm(at.paths, at.ref, now));
        return 0;
      }
      case 'show': {
        const at = session();
        say(at, cmd.show(at.paths, at.ref, lookFor(process.stdout, env)));
        return 0;
      }
      case 'fire': {
        const at = session();
        const r = await fireElsewhere(at);
        await deliver({ paths: at.paths, env: at.env, now: Date.now(), platform: process.platform, inHook: false });
        say(at, r.text);
        return r.ok ? 0 : 1;
      }
      case 'accounts': {
        const [what, name, folder, more] = args.positional;
        const profile = flag(args, 'profile');
        const declare = args.flags.declare === true;
        if (profile !== undefined && what !== 'pin' && what !== 'unpin') throw new cmd.CommandError('--profile goes only with pin and unpin');
        if (declare && what !== 'detect') throw new cmd.CommandError('--declare goes only with detect');
        if (what === undefined) out(await showAccounts(paths, env, now));
        else if (what === 'detect' && !declare && name === undefined) out(formatDetection(detectAccounts(env), env));
        else if (what === 'detect' && declare && name !== undefined) out(declareDetected(env, args.positional.slice(1)));
        else if (what === 'add' && name && folder && more === undefined) out(addAccount(env, name, folder));
        else if (what === 'remove' && name && folder === undefined) out(removeAccount(env, name));
        else if (what === 'pin' && name && folder === undefined) out(pinAccount(paths, env, name, profile));
        else if (what === 'unpin' && name === undefined) out(pinAccount(paths, env, null, profile));
        else throw new cmd.CommandError('accounts takes detect [--declare <name>=<folder>...], add <name> <folder>, remove <name>, pin <name> [--profile p] or unpin [--profile p]; alone, it shows them');
        return 0;
      }
      case 'list': {
        const opts = { all: args.flags.all === true, now };
        // The same list as data, for a program that draws it (the kharos mod of Claude Code): no color, the update
        // notice as a field, and the text `kharos list` prints, for where that program draws nothing.
        if (args.flags.json === true) {
          const view = await listView(paths, env, opts);
          const notice = updateNotice(paths, env, now);
          out(JSON.stringify({ ...view, notice, text: renderListView(view, PLAIN) + (notice ? `\n${notice}` : '') } satisfies ListView));
          return 0;
        }
        out(renderListView(await listView(paths, env, opts), lookFor(process.stdout, env)));
        notice();
        return 0;
      }
      case 'log': {
        const lines = args.positional[1] ? Number(args.positional[1]) : 15;
        if (!Number.isInteger(lines) || lines <= 0 || lines > 200) throw new cmd.CommandError('lines must be between 1 and 200');
        // From a shell (no Claude Code session to make the read): what the last read stored.
        const by = flag(args, 'session');
        const at = session();
        // This Claude Code cannot read another account's session, so a reader of that account does.
        if (at.elsewhere && by !== undefined && args.flags.full !== true) {
          const problem = await readElsewhere(at, now);
          say(at, cmd.cachedLog(at.paths, at.ref, lines));
          if (problem) out(`not read now (${problem}): the lines above are from the last read.`);
          return 0;
        }
        if (args.flags.full === true || by === undefined) {
          say(at, cmd.cachedLog(at.paths, at.ref, lines, args.flags.full === true));
          if (by === undefined) out('Newer events are read by the follower, or by /kharos:log in Claude Code.');
          return 0;
        }
        out(cmd.logRequest(at.paths, at.ref, lines, by, now));
        return 0;
      }
      case 'send': {
        const at = session();
        sameLogin(at);
        say(at, sendAndFollow(at.paths, at.ref, stdin(), at.env));
        return 0;
      }
      case 'result': {
        const at = session();
        say(at, cmd.result(at.paths, at.ref, at.env, at.elsewhere ? claudeOn(configDirOf(at.env)) : undefined));
        return 0;
      }
      case 'close': {
        const at = session();
        if (args.flags['ask-stop'] === true) sameLogin(at);
        say(at, cmd.close(at.paths, at.ref, now, ghForge(realGh(at.env)), { askStop: args.flags['ask-stop'] === true, env: at.env }));
        // No follower reads a closed session, so what the close queued goes out from here.
        await deliver({ paths: at.paths, env: at.env, now, platform: process.platform, inHook: false });
        // A slot may be free now for a queued launch.
        kickQueue(at.paths, now, at.env);
        return 0;
      }
      case 'dispatch':
        // Started detached by kharos itself when a queued launch fits in a free slot.
        // Each line as it happens, with its time: the dispatcher's log is read after the fact.
        if ((await dispatchQueued(paths, { env, retry: (flag(args, 'retry') ?? '').split(',').filter(Boolean), say: (line) => out(`${new Date().toISOString()} ${line}`) })).length === 0) out('dispatch: nothing to fire');
        return 0;
      case 'environments':
        addIntent(paths, { kind: 'environments', claude_session: flag(args, 'session') ?? '', account: readAuthStatus(env)?.account ?? null, repo: flag(args, 'repo') ?? null }, now);
        out('Call RemoteTrigger with action "list" (no other field); its answer becomes the list of environments your routines use.');
        return 0;
      case 'env-guide':
        out(envGuide(args, paths, env));
        return 0;
      case 'env-check': {
        const r = checkDraft(path.resolve(args.positional[0] ?? '.'));
        out(r.lines.join('\n'));
        return r.ok ? 0 : 1;
      }
      case 'release-check':
        // Started detached by kharos itself, at most once a day; it prints nothing.
        await backgroundCheck(paths, env, now);
        return 0;
      case 'doctor': {
        const release = await readReleaseView(paths, env, now, realReleaseDeps(env));
        const expect = flag(args, 'update');
        if (expect !== undefined) {
          if (flag(args, 'profile') !== undefined || args.flags.verbose === true || args.flags['no-remote-tool'] === true) throw new cmd.CommandError('doctor --update takes no other flag');
          const r = applyUpdate(release, expect, realClaudeRunner(env));
          out(r.lines.join('\n'));
          return r.ok ? 0 : 1;
        }
        const checks = runDoctor(
          paths,
          { ...(flag(args, 'profile') !== undefined ? { profile: flag(args, 'profile') as string } : {}), noRemoteTool: args.flags['no-remote-tool'] === true, shared: sharedPaths(env), release, declared: loadDeclared(env), now, env },
          realDeps(env),
        );
        out(formatChecks(checks, { verbose: args.flags.verbose === true, look: lookFor(process.stdout, env) }));
        const changes = formatRelease(release);
        if (changes) out(`\n${changes}`);
        return checks.some((c) => c.level === 'fail') ? 1 : 0;
      }
      case 'setup': {
        // The list the last setup printed, as data: what the kharos mod draws under that call.
        if (args.flags.last === true) {
          if (args.flags.json !== true || Object.keys(args.flags).length !== 2 || args.positional.length) throw new cmd.CommandError('setup --last takes --json and nothing else');
          const shown = readShownSetup(paths);
          if (!shown) throw new cmd.CommandError('no setup list was printed on this account yet');
          out(JSON.stringify(shown));
          return 0;
        }
        const repo = flag(args, 'repo') ?? args.positional[0];
        if (!repo) throw new cmd.CommandError('missing --repo (owner/name)');
        const r = runSetup(
          paths,
          {
            repo,
            ...(flag(args, 'profile') !== undefined ? { profile: flag(args, 'profile') as string } : {}),
            ...(flag(args, 'revision') !== undefined ? { revision: flag(args, 'revision') as string } : {}),
            ...(flag(args, 'environment') !== undefined ? { environment: flag(args, 'environment') as string } : {}),
            ...(flag(args, 'permissions') !== undefined ? { permissions: flag(args, 'permissions') as string } : {}),
            ...(intFlag(args, 'max-open') !== undefined ? { maxOpen: intFlag(args, 'max-open') as number } : {}),
            ...(flag(args, 'unblock-expect') !== undefined ? { unblockExpect: flag(args, 'unblock-expect') as string } : {}),
            ...(args.flags['no-org-settings'] === true ? { noOrgSettings: true } : {}),
            view: args.flags['from-schedule'] === true ? parseScheduleView(stdin()) : null,
            here: currentRepo(env),
            shared: sharedPaths(env),
            confirmed: args.flags.confirmed === true,
            ...(flag(args, 'session-setup') !== undefined ? { sessionSetup: onOff(flag(args, 'session-setup') as string, 'session-setup') } : {}),
            ...(flag(args, 'env-draft') !== undefined ? { envDraft: onOff(flag(args, 'env-draft') as string, 'env-draft') } : {}),
            adopt: flag(args, 'adopt') === undefined ? null : (flag(args, 'adopt') as string).split(',').map((n) => n.trim()).filter((n) => n && n !== 'none'),
            noRemoteTool: args.flags['no-remote-tool'] === true,
            now,
            env,
          },
          realDeps(env),
        );
        if (args.flags.json === true) out(JSON.stringify(setupView(r)));
        else {
          out(formatSetup(r, lookFor(process.stdout, env)));
          // Only for drawing it again: a setup that could not keep it has still done its work and printed it.
          try {
            saveShownSetup(paths, setupView(r), now);
          } catch {
            // The mod finds no list and draws nothing; the model still shows the printed one.
          }
        }
        return r.next.kind === 'not-ready' ? 1 : 0;
      }
      case 'env-draft': {
        const [sub, extra] = args.positional;
        const repo = flag(args, 'repo');
        const revision = flag(args, 'revision');
        if (sub === 'open') throw new cmd.CommandError('setup no longer opens a pull request: kharos env-draft save keeps the drafted environment on this machine, and kharos env share <owner/name> opens the pull request when you want to share it');
        if (extra !== undefined || repo === undefined || revision === undefined || (sub !== 'prepare' && sub !== 'show' && sub !== 'save')) {
          throw new cmd.CommandError('env-draft takes prepare, show or save, with --repo owner/name and --revision <branch> (prepare and save also with --expect <token>)');
        }
        if (sub === 'show') {
          if (flag(args, 'expect') !== undefined) throw new cmd.CommandError('env-draft show takes no --expect');
          // The Could not determine lines of the reading, on stdin, for the files "See the files first" shows: shown, never followed.
          const notes = args.flags['from-reading'] === true ? stdin().split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() !== '') : undefined;
          const r = showDraft(paths, { repo, revision, account: readAuthStatus(env)?.account ?? null, ...(notes ? { notes } : {}) }, draftDeps(paths, env));
          out(r.text);
          return r.ok ? 0 : 1;
        }
        if (args.flags['from-reading'] === true) throw new cmd.CommandError(`env-draft ${sub} takes no --from-reading`);
        const opts = { repo, revision, expect: flag(args, 'expect'), now };
        out(sub === 'prepare' ? prepareDraft(paths, opts, realClone(env), pullRequestRestReader(realGh(env))) : saveDraft(paths, { ...opts, account: readAuthStatus(env)?.account ?? null }, draftDeps(paths, env)));
        return 0;
      }
      case 'env': {
        const [sub, repo, extra] = args.positional;
        const flagsGiven = flag(args, 'revision') !== undefined || flag(args, 'expect') !== undefined;
        if (sub === undefined) {
          if (flagsGiven) throw new cmd.CommandError('env alone lists the saved environments, and takes no flag');
          out(listLocalText(paths, listLocal(paths)));
          return 0;
        }
        if (!['show', 'share', 'review', 'delete'].includes(sub) || repo === undefined || extra !== undefined) {
          throw new cmd.CommandError('env takes show, share, review or delete, with owner/name (share and review also --revision <branch> and --expect <token>)');
        }
        if ((sub === 'show' || sub === 'delete') && flagsGiven) throw new cmd.CommandError(`env ${sub} takes no flag`);
        if (sub === 'show') {
          out(showLocal(paths, repo));
          return 0;
        }
        if (sub === 'delete') {
          const slug = repoKey(repo);
          const file = localFile(paths, slug);
          out(deleteLocal(paths, slug) ? `Deleted ${localLabel(slug)} (${shownFile(paths, file)}): launches of ${slug} no longer carry it, and a .kharos/environment.json on the launch branch is all kharos reads.` : `no environment of ${slug} is saved on this machine: nothing was deleted`);
          return 0;
        }
        const account = readAuthStatus(env)?.account ?? null;
        const defaultBranch = (slug: string) => readRemoteHeads(normalizeRepo(slug), 'HEAD', env).defaultBranch;
        const opts = { repo, ...(flag(args, 'revision') !== undefined ? { revision: flag(args, 'revision') as string } : {}), ...(flag(args, 'expect') !== undefined ? { expect: flag(args, 'expect') as string } : {}), now, account };
        const r = sub === 'share'
          ? shareLocal(paths, opts, { gh: realGh(env), defaultBranch, refusal: draftDeps(paths, env).refusal })
          : reviewLocal(paths, opts, { read: (slug, revision, file) => readRemoteFile(normalizeRepo(slug), revision, file, env), defaultBranch });
        out(r.text);
        return r.ok ? 0 : 1;
      }
      case 'repo-init': {
        const r = initialCommit(need(args, 0, 'repository'), env);
        out(r.ok ? r.detail : `not done: ${r.detail}`);
        return r.ok ? 0 : 1;
      }
      case 'permissions': {
        const sub = args.positional[0];
        if (sub === 'unblock-all') {
          const [what, target] = [args.positional[1], args.positional[2]];
          const statement = args.flags['no-org-settings'] === true;
          if (statement && what !== 'on') throw new cmd.CommandError('--no-org-settings goes only with on: it is a statement made when unblock all is turned on');
          const policy = withNoOrgSettings(readAccountPolicy(paths, env), statement);
          if (what === 'show' && (target === undefined || target === 'on' || target === 'off')) {
            // The plan settles the statement of no organization settings on a plan of one person; only turning it on asks it.
            const on = target !== 'off';
            out(showUnblockAll(paths, env, on ? 'on' : 'off', policy, on ? accountPlan(readAuthStatus(env)) : null));
          }
          else if ((what === 'on' || what === 'off') && target === undefined) out(applyUnblockAll(paths, env, what, flag(args, 'expect'), now, policy));
          else throw new cmd.CommandError('permissions unblock-all takes show [on|off], or on or off with --expect <token> (on also with --no-org-settings, when show offered it)');
        } else if (sub === 'preflight') {
          if (args.positional[1] !== undefined) throw new cmd.CommandError('permissions preflight reads the branch a launch profile starts on, not a checkout folder');
          const file = flag(args, 'file');
          const instruction = file !== undefined ? readInstruction(file, stdin) : args.flags.stdin === true ? stdin() : '';
          const target = launchTarget(paths, env, { account: flag(args, 'account'), profile: flag(args, 'profile') });
          const elsewhere = target.accounts?.elsewhere ? target.accounts.account?.name : undefined;
          out(preflight(target.paths, { ...(target.profile !== undefined ? { profile: target.profile } : {}), ...(flag(args, 'revision') !== undefined ? { revision: flag(args, 'revision') as string } : {}), ...(elsewhere !== undefined ? { account: elsewhere } : {}), instruction }, target.env));
        } else if (sub === 'approvals') {
          const of = flag(args, 'session');
          const at = of === undefined ? null : locate(paths, env, of);
          out(formatHookDecisions(at?.paths ?? paths, { all: args.flags.all === true, session: at?.ref ?? null, limit: intFlag(args, 'limit') ?? 50 }));
        } else if (sub === 'rules') {
          const [what, rule, extra] = [args.positional[1], args.positional[2], args.positional[3]];
          const at = flag(args, 'account') === undefined ? paths : launchTarget(paths, env, { account: flag(args, 'account') }).paths;
          const repo = flag(args, 'repo');
          if (what === undefined) out(formatRuleDecisions(at, repo ?? null));
          else if ((what === 'confirm' || what === 'decline' || what === 'revoke') && rule !== undefined && extra === undefined) {
            if (repo === undefined) throw new cmd.CommandError(`permissions rules ${what} needs --repo owner/name, the repository the rule is for`);
            if (what === 'revoke') out(revokeRule(at, repo, rule) ? `forgot your answer to ${rule} for ${repoSlug(repo)}: the next launch with automatic preflight asks again` : `no answer to ${rule} is recorded for ${repoSlug(repo)}`);
            else out(answerRule(at, repo, rule, what === 'confirm' ? 'confirmed' : 'declined', flag(args, 'expect'), now, flag(args, 'account')));
          } else throw new cmd.CommandError('permissions rules takes no argument (the list), confirm or decline <rule> with --repo and --expect, or revoke <rule> with --repo');
        } else throw new cmd.CommandError('permissions takes unblock-all, preflight, approvals or rules');
        return 0;
      }
      case 'wait': {
        const since = flag(args, 'since');
        const at = session();
        const o = await wait(at.paths, {
          id: at.ref,
          since: since === undefined || since === '' ? null : since,
          maxMs: (intFlag(args, 'max') ?? WAIT_DEFAULTS.maxS) * 1000,
          minIntervalMs: (intFlag(args, 'min-interval') ?? WAIT_DEFAULTS.minIntervalS) * 1000,
          maxIntervalMs: (intFlag(args, 'max-interval') ?? WAIT_DEFAULTS.maxIntervalS) * 1000,
          env: at.env,
        });
        out(JSON.stringify({ ...o, report: relabel(o.report, at) }));
        // Printed to the agent, which ends with its report: the alerts in it are handed on.
        acknowledge(at.paths, o, 'agent', Date.now());
        return 0;
      }
      case 'followers': {
        if (args.positional[0] === undefined) {
          out(startFollowers(paths, null, now, env));
          return 0;
        }
        const at = session();
        say(at, startFollowers(at.paths, at.ref, now, at.env));
        return 0;
      }
      case 'follow': {
        const at = session();
        if (args.flags.detach === true) {
          say(at, detachFollower(at.paths, at.ref, now, at.env));
          return 0;
        }
        const since = flag(args, 'since');
        return await followLoop(at.paths, { id: at.ref, env: at.env, write: out, since: since === undefined || since === '' ? null : since });
      }
      case 'health': {
        const h = healthAll(paths, env, now);
        out(h.line);
        return h.ok ? 0 : 1;
      }
      case undefined:
      case 'help':
      case '--help':
        out(USAGE);
        return command === undefined ? 2 : 0;
      default:
        process.stderr.write(`kharos: unknown command "${command}"\n${USAGE}\n`);
        return 2;
    }
  } catch (err) {
    if (err instanceof LaunchError) {
      process.stdout.write(`not launched:\n${err.lines.map((l) => '  ' + l).join('\n')}\n`);
      return 1;
    }
    if (err instanceof StateError) {
      process.stderr.write(`${err.message}\n`);
      return 1;
    }
    if (err instanceof cmd.CommandError || err instanceof ConfigError || err instanceof GuideError || err instanceof SetupError) {
      process.stderr.write(`kharos: ${err.message}\n`);
      return 1;
    }
    throw err;
  }
}

/** What to paste into a new cloud environment for a repository, put on the clipboard and the browser when asked. */
function envGuide(args: Args, paths: Paths, env: NodeJS.ProcessEnv): string {
  let repo = flag(args, 'repo');
  let revision = flag(args, 'revision');
  if (repo === undefined) {
    const { profile } = pickProfile(loadConfig(paths).config, flag(args, 'profile'));
    repo = profile.repo;
    revision ??= profile.revision;
  }
  const url = normalizeRepo(repo);
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(url)) throw new cmd.CommandError('--repo must be a GitHub repository (owner/name or https://github.com/owner/name)');
  revision ??= readRemoteHeads(url, 'HEAD', env).defaultBranch ?? 'HEAD';
  const heads = revision === 'HEAD' ? null : readRemoteHeads(url, revision, env);
  // gh answers a missing branch like a missing file, which would pass for a repository without a setup script.
  if (heads?.readable && !heads.hasRevision) throw new cmd.CommandError(`"${revision}" is not a branch or tag of ${repoSlug(url)}`);
  // The environment saved on this machine stands in for a declaration the branch does not have.
  const branch = readOnce((file) => readRemoteFile(url, revision as string, file, env));
  const chosen = effective(branch(DECLARATION_PATH), loadLocal(paths, url));
  const blocked = draftedInTheWay(chosen.local, `${repoSlug(url)}@${revision}`, (f) => branch(f).status === 'found');
  if (blocked) throw new cmd.CommandError(`${blocked.reason}: ${blocked.fix}`);
  const built = buildGuide(url, revision, (file) => (file === DECLARATION_PATH ? chosen.file : scriptOf(chosen.local, `${repoSlug(url)}@${revision}`, file, branch)));
  const guide = chosen.local ? { ...built, saved: { label: localLabel(url), drafted: chosen.local.env.script?.from === 'kharos' } } : built;
  return formatGuide(guide, {
    ...(args.flags.copy === true && guide.script !== '' ? { copied: copyToClipboard(guide.script, env) } : {}),
    ...(args.flags.open === true ? { opened: openBrowser(CREATE_URL, env) } : {}),
  });
}

/** What drafting and saving an environment read from outside: GitHub, and why sessions could not run its script. */
function draftDeps(paths: Paths, env: NodeJS.ProcessEnv): DraftDeps {
  return {
    forge: ghForge(realGh(env)),
    refusal: (repo) => (hooksBlocked(accountPolicy(paths, readManagedPolicy(env))) ? MANAGED_HOOKS_ONLY : readRepoRole(normalizeRepo(repo), env) === 'read' ? cannotPush(repoSlug(repo)) : null),
  };
}

/** owner/name of the current folder's GitHub origin: the repository the /schedule skill checks Claude's access to. */
function currentRepo(env: NodeJS.ProcessEnv): string | null {
  const r = spawnSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8', timeout: 10_000, env: { ...env, GIT_TERMINAL_PROMPT: '0' } });
  if (r.error || r.status !== 0) return null;
  const url = normalizeRepo(r.stdout.trim());
  return /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(url) ? repoSlug(url) : null;
}

/** How long delivery may run inside each hook that delivers, well inside its timeout in hooks.json. */
const DELIVERY_BUDGET_MS: Record<string, number> = {
  'post-tool-use': 20_000,
  'post-tool-use-failure': 10_000,
  stop: 5_000,
};

/** The hooks that deliver the events of the account in use; every hook above delivers those of the other declared accounts. */
const DELIVERS_IN_USE: ReadonlySet<string> = new Set(['post-tool-use', 'post-tool-use-failure']);

const HOOKS: Record<string, (ctx: Ctx, input: HookInput) => Record<string, unknown> | null> = {
  'pre-tool-use': preToolUse,
  'post-tool-use': postToolUse,
  'post-tool-use-failure': postToolUseFailure,
  'permission-denied': permissionDenied,
  'session-start': sessionStart,
  stop,
};

/**
 * A hook never breaks the session: an internal error is logged to the state folder and the call passes.
 * The pre-tool-use handler denies a kharos launch step itself when kharos state cannot be read.
 * An unknown event exits 1, a non-blocking error, so a hooks.json that names a missing handler shows up.
 */
export async function runHook(event: string, ctx: Ctx, stdin: () => string = readStdin): Promise<number> {
  const handler = HOOKS[event];
  if (!handler) {
    process.stderr.write(`kharos: unknown hook event "${event}"\n`);
    return 1;
  }
  try {
    const raw = stdin();
    if (raw.trim() === '') return 0;
    // KHAROS_DEBUG_HOOKS=1 keeps every hook input, to study an answer format that changed.
    if (ctx.env.KHAROS_DEBUG_HOOKS === '1') {
      try {
        appendLine(`${ctx.paths.state}/hook-inputs.jsonl`, JSON.stringify({ at: new Date(ctx.now).toISOString(), event, input: JSON.parse(raw) as unknown }));
      } catch {
        // a debug copy never changes what the hook does
      }
    }
    const out = handler(ctx, JSON.parse(raw) as HookInput);
    if (out) {
      const text = JSON.stringify(out);
      await new Promise<void>((resolve) => process.stdout.write(text, () => resolve()));
    }
    // Events go out right away from the hook, where the plugin's sensitive options are set.
    const budget = DELIVERY_BUDGET_MS[event];
    if (budget !== undefined) {
      const deadline = Date.now() + (ctx.deliveryBudgetMs ?? budget);
      if (DELIVERS_IN_USE.has(event) && readOutbox(ctx.paths).length) {
        await deliver({ paths: ctx.paths, env: ctx.env, now: ctx.now, platform: process.platform, inHook: true, deadline, ...(ctx.fetch ? { fetch: ctx.fetch } : {}) });
      }
      await deliverOthers(ctx, event, deadline);
    }
    if (KICKS_QUEUE.has(event)) kick(ctx);
  } catch (err) {
    logHookError(ctx, event, err);
  }
  return 0;
}

function logHookError(ctx: Ctx, event: string, err: unknown): void {
  try {
    appendLine(`${ctx.paths.state}/hook-errors.log`, `${new Date(ctx.now).toISOString()} ${event}: ${(err as Error).stack ?? String(err)}`);
  } catch {
    // nothing else to do: the session must go on
  }
}

/**
 * The events of each other declared account, with that account's files, configuration and environment, after
 * those of the account in use and within the same deadline. Only the Slack output looks for its webhook in this
 * hook's environment. An account that cannot be read is logged and holds up no other.
 */
async function deliverOthers(ctx: Ctx, event: string, deadline: number): Promise<void> {
  if (ctx.env[ROLE_ENV]) return;
  let others: ReturnType<typeof otherAccounts> = [];
  try {
    others = otherAccounts(ctx.env, ctx.paths);
  } catch (err) {
    logHookError(ctx, event, err);
  }
  for (const o of others) {
    if (Date.now() >= deadline) return;
    try {
      if (readOutbox(o.paths).length) await deliver({ paths: o.paths, env: o.env, webhooks: ctx.env, now: ctx.now, platform: process.platform, inHook: true, deadline, ...(ctx.fetch ? { fetch: ctx.fetch } : {}) });
    } catch (err) {
      logHookError(ctx, event, err);
    }
  }
}

/** The outputs given to one launch on the command line: today, the firstmate adapter. */
export function launchOutputs(args: Args): { outputs: OutputConfig[]; footer: string[] } {
  const kind = flag(args, 'output');
  if (kind === undefined) return { outputs: [], footer: [] };
  if (kind !== 'firstmate') throw new cmd.CommandError('--output takes only "firstmate"; other outputs go in the configuration');
  const status = flag(args, 'status-file');
  const home = flag(args, 'firstmate-home');
  if (!status || !home) throw new cmd.CommandError('--output firstmate needs --status-file <home>/state/<task>.status and --firstmate-home <home>');
  const mode = flag(args, 'firstmate-mode') ?? 'shared';
  if (mode !== 'shared' && mode !== 'dedicated') throw new cmd.CommandError('--firstmate-mode is shared or dedicated');
  const target = { status_file: path.resolve(status), home: path.resolve(home), mode } as const;
  const problem = checkTarget(target);
  if (problem) throw new cmd.CommandError(problem);
  return { outputs: [{ type: 'firstmate', ...target, events: ['*'] }], footer: mode === 'dedicated' ? [DEDICATED_FOOTER] : [] };
}

// src/cli.ts in a git install, dist/src/cli.js in the npm package.
if (/\/src\/cli\.[jt]s$/.test(process.argv[1] ?? '')) {
  // The npm copy hands over to the plugin before any work of its own (see defer.ts).
  const deferred = deferToPlugin(process.argv.slice(2));
  process.exitCode = deferred ?? (await main(process.argv.slice(2)));
}
