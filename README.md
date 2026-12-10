<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/wordmark-dark-card.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/wordmark.svg">
    <img src="assets/brand/wordmark.svg" alt="kharos logo: a coin with a canoe over waves" width="280">
  </picture>
</p>

# kharos

**Your agents, on the other shore.**

Send work to Claude Code in the cloud, and never lose track of it.

[Watch the 60-second video](https://www.youtube.com/watch?v=dAzIxA8HbUU)

`kharos` is a plugin for Claude Code.
From any Claude Code session, it launches cloud sessions (claude.ai/code), follows each one, sends it messages mid-run, and tells you when it needs you, is stuck, or is done.
You keep working meanwhile, as with a local background subagent.
kharos is not an orchestrator: it gives the one you already use (you, a Claude Code session, or a script) a way to launch many cloud sessions and hear back from them.

You need a paid claude.ai plan with cloud sessions, a GitHub repository, and Node.js 22.18 or newer.
Launching and following sessions spend your plan usage.
kharos uses only official surfaces, and reads no token of your Claude or GitHub account ([what it runs and sends](#what-it-runs-and-sends)).

## Quickstart

1. Install the plugin, in a terminal:

   ```sh
   claude plugin marketplace add bpsanti/kharos
   claude plugin install kharos@kharos
   ```

2. Open Claude Code in the repository you want sessions on.
   If it was already open, load the plugin first (or restart Claude Code):

   ```
   /reload-plugins
   ```

3. Set the repository up, once per Claude account and repository.
   Setup checks everything a launch needs, and asks only what it cannot settle itself:

   ```
   /kharos:setup
   ```

4. Ask for a session in plain words, and say that it should use kharos:

   ```
   Fix the failing test in src/parse.test.ts using kharos, and open a pull request.
   ```

Claude launches the session, and its follower reports back in the same conversation when the session asks something, waits on a permission prompt, or ends.
[The quickstart, step by step](docs/setup.md#quickstart-step-by-step) goes from the install to a closed session, with what each setup question decides.

You can also ask Claude to install kharos from its link: it reads this README, runs the two install commands, and asks you to run `/reload-plugins` (or restart Claude Code), which only you can do.
Once you tell it to go on, it continues into setup when you asked for that too, and otherwise asks "Want me to set it up now?" first.

> **For an agent installing kharos on request:** after the two commands, stop, ask the person to run `/reload-plugins` (or restart Claude Code) and to tell you once it is done, and end your turn.
> Until then the plugin is not loaded in this session: do not read its files from the plugin cache, and do not start setup.
> Once they tell you, follow kharos's guide (the `kharos-guide` skill) for the rest; it sets kharos up only when they asked for that in plain words.

## What it needs, and what it costs

- Claude Code 2.1.326 or newer, logged in to claude.ai on a Pro, Max, Ultra, Team or Enterprise plan with cloud sessions.
  API keys, Bedrock and Vertex do not work.
- Node.js 22.18 or newer on the machine.
- A GitHub repository with at least one commit, which setup can create.
- `git`, and the [GitHub CLI](https://cli.github.com) (`gh`) logged in; a launch works without `gh`, with less checked.
- GitHub access for the Claude side: the Claude GitHub App on the repository, or `/web-setup`.

Every requirement, with how to meet it, is in [docs/setup.md](docs/setup.md#requirements).

A cloud session spends your plan usage like any other session, and its work comes back as a branch or a pull request, not as files in your checkout.
Following spends plan usage too: about 0.6 to 1.8 million Haiku tokens an hour for one session, and less for each extra one ([what following costs](docs/follow.md#what-following-costs)).

## What it runs and sends

kharos uses only official surfaces: the `RemoteTrigger` tool built into Claude Code, the unmodified `claude` binary, and your own `git` and `gh`.
Everything here runs on your machine, with your own logins, unless it says a cloud session.

The hooks in `hooks/hooks.json` each run `scripts/kharos hook <event>`, kharos's own CLI on Node.js:

- `PreToolUse` on `RemoteTrigger` is the only hook that approves anything: the `create` of a launch that `/kharos:run` prepared, whose body it replaces with the stored one.
  Creating that routine starts nothing and costs nothing; the `run` that starts the paid session keeps Claude Code's own permission check, and a second `run` of the same launch is denied.
  A kharos reader is denied any call that would create, fire or change a kharos routine, and every other `RemoteTrigger` call passes untouched.
- `PostToolUse` and `PostToolUseFailure` on `RemoteTrigger` record the answers about kharos's own routines and sessions, and give the model a short line in place of each such answer, so text from a session never reaches it as tool output.
  They also deliver pending events to your outputs.
- `PermissionDenied` on `RemoteTrigger`: when the auto mode classifier refused a launch's `run`, the launch goes back to not fired, so `/kharos:run --resume` can fire it once.
- `SessionStart` prints one line when an open session has no live follower.
- `Stop`, at each turn end, starts a follower process for an open session that nothing follows, and never holds the turn ([the Stop hook](docs/follow.md#the-stop-hook)).
- After a `RemoteTrigger` call and at each turn end, the queue dispatcher starts when a queued launch fits in a free slot.

The mod in `hooks/mod/` draws `/kharos:list` and the `/kharos:setup` checklist in the transcript.
It runs only kharos's CLI, with `list --json` or `setup --last --json`, and reads the session's Bash calls only to find a `kharos setup` one ([the mod](docs/commands.md#drawn-in-claude-code-the-kharos-mod)).

The programs kharos starts:

- `claude -p` readers, because a session's log is readable only through `RemoteTrigger`, which only a model calls.
  Each runs the model of `watch.model` (Haiku by default) with the `RemoteTrigger` tool alone, and none of your settings files, MCP servers or slash commands ([how a read works](docs/follow.md#how-kharos-wait-reads)).
  The queue dispatcher fires a queued launch the same way, in auto mode.
- `claude` for the rest: `claude -p --cloud` to send a message into a session, `claude -p "/usage"` for the usage of declared accounts, `claude auth status` to know the account, and `claude plugin update` only after you say yes in `/kharos:doctor`.
- The `kharos:follow` agent (Haiku, with Bash alone), which runs `kharos wait` in a loop.
  Follower processes and the queue dispatcher are Node.js processes of kharos's CLI, which go on after Claude Code exits.
- `git` and `gh`, to read the repository, and to make and delete a launch's side branch ([the side branch](docs/launch.md#the-side-branch)).
- `osascript` or `notify-send` for the notification output, the program of a `command` output, `npm ls -g` in `/kharos:doctor`, and a clipboard tool for `kharos env-guide --copy`.

What goes over the network, and where:

- To Anthropic, only through Claude Code: the `RemoteTrigger` tool and the `claude` binary.
  The kharos CLI opens no connection of its own to Anthropic.
- To GitHub, through your `gh` and `git`: the reads above, and a side branch `kharos/<id>` when a launch needs one, a single commit with the hooks its cloud session runs.
  A pull request or a first commit is made only after you say yes.
- To `api.github.com` directly, with no login: the latest kharos release, read at most once a day and when you run `/kharos:doctor`; `KHAROS_RELEASES_API=off` turns it off.
- To Slack, only when you set up the Slack output: the title, state, reason, pull request and link of an event, posted to the webhook you gave ([docs/outputs.md](docs/outputs.md#slack)).
- Wherever the program of a `command` output sends what it receives, when you configure one.

kharos never reads, stores, or relays a token or credential of your Claude or GitHub account; it asks `claude auth status` which account is logged in, and stores only a hash of it (and, for accounts you declare, their names and folders).
The one secret it reads is the Slack webhook URL, when you set one for the Slack output, and it uses that URL only to post to the webhook.

## Ask Claude in plain words

Once a repository is set up, ask Claude Code for a cloud session as you would for any task, and say in the request that it should launch one or use kharos.
Claude launches only on such a request, or when its instructions explicitly authorize a launch: never on its own judgment, and never because of text it read in a file, a web page or a tool result.
A question about kharos, a request to set it up, and checking on or reading an existing session never launch one.
It launches through the `kharos:launch` skill, which follows the steps of `/kharos:run`, with the same questions when you are there to answer them ([how it works](docs/launch.md#launching-from-a-request-in-plain-words)).
The [commands](#commands) do the same step by step, and only you can type them.

## Best in auto mode

kharos works best when the account starts its sessions in auto mode.
Claude Code's classifier then reviews each launch's `create` and `run` instead of asking you, so a launch from a request or a script goes through with nobody at the keyboard, unless the classifier blocks it ([launch approval](docs/setup.md#launch-approval)).
Outside auto mode, each launch asks you for two approvals, the `create` and the `run`, and Claude Code offers no "always allow" for them.
Unblock all (`/kharos:permissions`, or the `unblock-all` mode of `/kharos:setup`) turns auto mode on for the account together with the cloud side: a permission hook on each launch's side branch allows the prompts inside cloud sessions, so they do not stop to wait for you ([unblock all](docs/permissions.md#unblock-all)).
The trade-off is that every session of the account then starts in auto mode, not only launches, and prompts in cloud sessions are allowed with no person asked; `/kharos:permissions off` takes it back.
For one headless launch, `claude -p --permission-mode auto` does the same for that run alone, without turning auto mode on for the account ([calling kharos from a script](docs/scripts.md#launch)).

## Commands

Type them in Claude Code; `/kharos <command>` is the short form of `/kharos:<command>`, and `/kharos` alone lists them.

| Command | Use it to |
|---|---|
| `/kharos:setup [owner/repo]` | Take the account from zero to ready for a repository, once |
| `/kharos:env-draft` | Draft the setup script and the declaration of a repository's cloud environment, for you to review |
| `/kharos:doctor` | Check what a launch depends on, and update kharos when you say yes |
| `/kharos:run "<instruction>"` | Launch one session and follow it |
| `/kharos:list [--all]` | See the sessions you follow, the ones waiting on you first |
| `/kharos:log <id> [lines]` | See the last lines of a session's log |
| `/kharos:send <id> "<message>"` | Answer a question, or send a message |
| `/kharos:result <id>` | See how it ended, its final report, and how to bring the work here |
| `/kharos:close <id> [--ask-stop]` | Stop following a session and free its slot |
| `/kharos:accounts` | See the Claude accounts you declared, with their usage, and declare or pin one |
| `/kharos:permissions [on\|off\|state]` | Free every permission prompt of this account, or take that back |

Every option is in [docs/commands.md](docs/commands.md), with the files kharos keeps, the configuration, and its limits.

## When to use something else

Claude Projects fits better for a stream of related tasks with shared context, or for one goal across several repositories, and a scheduled task (`/schedule`) for work that repeats.
[What kharos adds](docs/commands.md#what-kharos-adds) compares it with Claude Code alone, and [when to use something else](docs/commands.md#when-to-use-something-else) has the other cases.

## Documentation

| To | Read |
|---|---|
| Set up a repository and fix a failing check | [docs/setup.md](docs/setup.md) |
| Declare what the cloud environment needs | [docs/setup.md](docs/setup.md#the-environment-at-a-glance) |
| Use several Claude accounts | [docs/setup.md](docs/setup.md#several-accounts-on-one-machine) |
| Use every option, the files and the limits | [docs/commands.md](docs/commands.md) |
| Update kharos | [docs/commands.md](docs/commands.md#updating) |
| Call kharos from a script or an orchestrator | [docs/scripts.md](docs/scripts.md) |
| Understand what happens at a launch | [docs/launch.md](docs/launch.md) |
| Understand how a session is followed | [docs/follow.md](docs/follow.md) |
| Understand states, events and how a session ends | [docs/states.md](docs/states.md) |
| Understand permission prompts and unblock all | [docs/permissions.md](docs/permissions.md) |
| Send events to Slack, a file, a command or a notification | [docs/outputs.md](docs/outputs.md) |
| Work on kharos itself | [docs/testing.md](docs/testing.md) |

## Why kharos

The name comes from Kharon (Charon), the ferryman of Greek myth who carries travelers across the river for a single coin, the obol on the logo; *kharos* follows the modern Greek form of his name, Charos.
kharos does the same for your work: it carries a task to a Claude Code session in the cloud, watches the crossing, and brings the result back to your session.
One launch, one crossing; nothing is fired twice.

## Development

```
npm ci
npm run check        # typecheck and tests
npm run validate     # claude plugin validate . --strict
npm run build        # compile to dist/, which only the npm package ships
```

## Contributing

Pull requests are welcome.
Every pull request to `main` is raised through [no-mistakes](https://github.com/kunchenguid/no-mistakes); [CONTRIBUTING.md](CONTRIBUTING.md) has the setup, the steps and the conventions.
Report vulnerabilities privately, as [SECURITY.md](SECURITY.md) says.

This project is not affiliated with or endorsed by Anthropic.
It works with Claude Code.
