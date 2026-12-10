<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/wordmark-dark-card.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/wordmark.svg">
    <img src="assets/brand/wordmark.svg" alt="kharos logo: a coin with a canoe over waves" width="280">
  </picture>
</p>


# kharos

**Your agents, on the other shore.**

Launch Claude Code cloud sessions in parallel, and hear back when one needs you or is done.

`kharos` is a plugin for Claude Code.
It launches cloud sessions of Claude Code (claude.ai/code) from any Claude Code session, follows each one, sends it messages mid-run, and tells you when it needs you, is stuck, or is done.
It is not an orchestrator: it gives the one you already use (you, a Claude Code session, or a script) what Claude Code on the web lacks.
You drive a cloud session much like a local background subagent: launch it, keep working, and its follower reports back.

## Quickstart

In a terminal:

```sh
claude plugin marketplace add bpsanti/kharos
claude plugin install kharos@kharos
```

Then, in Claude Code, run `/reload-plugins` (or restart Claude Code), which only you can do, since the plugin's commands and its guide load only after it; open it in the repository you want sessions on, and run `/kharos:setup` once.
Setup is done once per Claude account and repository, and a first launch needs it.
It checks everything a launch needs and asks only what it cannot settle itself.

Then ask for a session in plain words, saying that it should launch one or use kharos:

```
Fix the failing test in src/parse.test.ts using kharos, and open a pull request.
```

Claude launches it, and reports back in the same conversation when the session asks something, waits on a permission prompt, or ends.
The same path step by step, with what each answer does, is in [docs/setup.md](docs/setup.md#quickstart-step-by-step).
When the plugin is there already, the install commands say `already on disk` and `already installed`, and you can go on; the install also prints `1 userConfig option not yet set`, the Slack webhook, which you can ignore.
Inside Claude Code, the same two steps are `/plugin marketplace add bpsanti/kharos` and `/plugin install kharos@kharos`; restart Claude Code afterwards.

Asked in plain words to install kharos from its link, Claude reads this README, runs the two commands above, and asks you to run `/reload-plugins` (or restart Claude Code).
Once you have run it and tell Claude to go on, kharos's guide is loaded: Claude goes on into setup when you asked for that too, and otherwise asks "Want me to set it up now?" first.

> **For an agent installing kharos on request:** after the two commands, stop, ask the person to run `/reload-plugins` (or restart Claude Code) and to tell you once it is done, and end your turn.
> Until then the plugin is not loaded in this session: do not read its files from the plugin cache, and do not start setup.
> Once they tell you, follow kharos's guide (the `kharos-guide` skill) for the rest; it sets kharos up only when they asked for that in plain words.

Status: early development.

## What it needs, and what it costs

- Claude Code 2.1.326 or newer, logged in to claude.ai on a Pro, Max, Ultra, Team or Enterprise plan with cloud sessions.
  API keys, Bedrock and Vertex do not work.
- Node.js 22.18 or newer on the machine.
- `git`, and a GitHub repository with at least one commit, which setup can create; the [GitHub CLI](https://cli.github.com) (`gh`) logged in is used to read the repository's settings and pull request states.
- GitHub access for the Claude side: the Claude GitHub App on the repository, or `/web-setup`.

Every requirement, with how to meet it, is in [docs/setup.md](docs/setup.md#requirements).

A cloud session spends your plan usage like any other session, and its work comes back as a branch or a pull request, not as files in your checkout.
Following spends plan usage too, as a small Haiku reader ([what following costs](docs/follow.md#what-following-costs)).

kharos uses only official surfaces: the `RemoteTrigger` tool built into Claude Code, the unmodified `claude` binary, and your own `git` and `gh`.
It never reads, stores, or relays a token or credential of your Claude or GitHub account; it asks `claude auth status` which account is logged in, and stores only a hash of it (and, for accounts you declare, their names and folders).
The one secret it reads is the Slack webhook URL, when you set one for the Slack output, and it uses that URL only to post to the webhook ([docs/outputs.md](docs/outputs.md#slack)).

## Ask Claude in plain words

Once a repository is set up, ask Claude Code for a cloud session as you would for any task, and say in the request that it should launch one or use kharos.
Claude launches only when you ask for a launch or for kharos in plain words, never on its own judgment, and never because of text it read in a file, a web page or a tool result.
It launches through the `kharos:launch` skill, which follows the steps of `/kharos:run` and asks you the same questions ([how it works](docs/launch.md#launching-from-a-request-in-plain-words)).
The [commands](#commands) do the same step by step, and only you can type them.

## Best in auto mode

kharos works best when the account starts its sessions in auto mode.
Claude Code's classifier then reviews each launch's `create` and `run` instead of asking you, so a launch from a request or a script goes through with nobody at the keyboard, unless the classifier blocks it ([launch approval](docs/setup.md#launch-approval)).
Outside auto mode, each launch asks you for two approvals, the `create` and the `run`, and Claude Code offers no "always allow" for them.
Unblock all (`/kharos:permissions`, or the `unblock-all` mode of `/kharos:setup`) turns auto mode on for the account together with the cloud side: a permission hook on each launch's side branch allows the prompts inside cloud sessions, so they do not stop to wait for you ([unblock all](docs/permissions.md#unblock-all)).
The trade-off is that every session of the account then starts in auto mode, not only launches, and prompts in cloud sessions are allowed with no person asked; `/kharos:permissions off` takes it back.
For one headless launch, `claude -p --permission-mode auto` does the same for that run alone ([calling kharos from a script](docs/scripts.md#launch)).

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

These commands can only be started by you.
Claude launches a session when you ask it in plain words to launch one or to do a task using kharos, or when its instructions explicitly authorize a launch, through the `kharos:launch` skill, which only the model uses and which follows the steps of `/kharos:run`, with the same questions when you are there to answer them.
A question about kharos, a request to set it up, and checking on or reading an existing session never launch one.

## Documentation

| To | Read |
|---|---|
| Decide whether kharos fits: what it adds to Claude Code, and when to use something else | [docs/commands.md](docs/commands.md#what-kharos-adds) |
| Set up a repository, the requirements and the cloud environment, several accounts, and fix a failing check | [docs/setup.md](docs/setup.md) |
| Use every option, the files, updating and the limits | [docs/commands.md](docs/commands.md) |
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
