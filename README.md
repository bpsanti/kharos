<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/wordmark-dark-card.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/wordmark.svg">
    <img src="assets/brand/wordmark.svg" alt="kharos logo: a coin with a canoe over waves" width="280">
  </picture>
</p>

# kharos

**Your agents, on the other shore.**

`kharos` is a plugin for Claude Code.
It launches cloud sessions of Claude Code (claude.ai/code) from any terminal session, follows their progress, sends them messages mid-run, and tells you when one needs you, is stuck, or is done.
You drive a cloud session much like a local background subagent: launch it, keep working, and its follower reports back when the session asks something, waits on a permission prompt, or ends.

It uses only official surfaces: the `RemoteTrigger` tool built into Claude Code, the unmodified `claude` binary, and your own `git` and `gh`.
It never reads, stores, or relays a token or credential; it asks `claude auth status` which account is logged in, and stores only a hash of it.

Status: early development.

## Where to start

| You are | Start at |
|---|---|
| Deciding whether kharos fits | [When to use something else](#when-to-use-something-else), then [Requirements](#requirements) |
| Setting it up for the first time | [Quickstart](#quickstart), from nothing to a finished session |
| Using it every day | [Commands](#commands) and [docs/commands.md](docs/commands.md) |
| Calling it from a script or an orchestrator | [docs/scripts.md](docs/scripts.md) |

## When to use something else

| You want | Use |
|---|---|
| A stream of related tasks with shared context, followed on the web, desktop or phone | Claude Projects |
| One goal across several repositories, with a pull request each | Claude Projects |
| One isolated task, with no need for the terminal or outside notices | `claude --cloud "<task>"` or claude.ai/code |
| A task that repeats on a schedule | A scheduled task (`/schedule`) |
| Launching and following from the terminal, or notifying another system | kharos |
| A repository whose own hooks and `.claude/settings.json` must load in the session | kharos (a session on one repository loads them) |

A cloud session spends your plan usage like any other session, and its work comes back as a branch or a pull request, not as files in your checkout.

## Requirements

- Claude Code 2.1.323 or newer (`claude --version`).
- A claude.ai login (`claude auth status`) on a Pro, Max, Ultra, Team or Enterprise plan.
  API keys, Bedrock and Vertex do not work, and `ANTHROPIC_API_KEY` must not be set, because it takes precedence over the login.
  On Team and Enterprise, an owner can turn off cloud sessions or scheduled tasks; then the `RemoteTrigger` tool does not appear.
- Node.js 22.18 or newer on the machine, found on your `PATH` or in the usual install folders; `KHAROS_NODE` names another one.
- `git`, and the [GitHub CLI](https://cli.github.com) (`gh`) logged in: kharos reads the repository's settings and pull request states with your `gh`, and setup uses it to create a first commit.
  A launch works without `gh`, with less checked.
- A GitHub repository with at least one commit, which setup can create.
- GitHub access for the Claude side, one of:
  - the Claude GitHub App installed with access to the repository (https://github.com/apps/claude); in an organization only an owner can install it;
  - or `/web-setup` in Claude Code, which sends your `gh` token to your Claude account.
- A cloud environment on claude.ai/code: Claude Code creates a first one when the account has none.

## Quickstart

From nothing to one finished session, in about 10 minutes.
Setup is done once per Claude account and repository.

### 1. Install the plugin

Check the [requirements](#requirements) first: `claude --version`, `claude auth status`, `node --version` and `gh auth status`.
Then, in a terminal:

```sh
claude plugin marketplace add bpsanti/kharos
claude plugin install kharos@kharos
```

When the plugin is there already, they say `already on disk` and `already installed`, and you can go on.
The install prints `1 userConfig option not yet set`: that is the Slack webhook, which you can ignore.
Inside Claude Code, the same two steps are `/plugin marketplace add bpsanti/kharos` and `/plugin install kharos@kharos`; restart Claude Code afterwards.

### 2. Open Claude Code in the repository

Go to a checkout of the repository you want to launch sessions on, and start `claude`.
The first time, Claude Code asks whether you trust the folder, with `No, exit` selected; choose `Yes, I trust this folder` if it is your repository.

A checkout is not required, since `/kharos:setup owner/repo` works from any folder, but Claude Code can confirm that it reaches the repository on GitHub only when you are in one.

### 3. Run `/kharos:setup`

It first makes one list with the state of everything a launch needs, in order: account and plan, GitHub connection, repository access, cloud environment, commit identity, permission prompts, and profile.
Claude Code may show that list collapsed (`Ran 1 shell command`); Ctrl+O expands it.
Then it asks only what it cannot settle itself, in two rounds: first the environment and the number of open sessions, then the permission mode, after a text on everything `unblock-all` would free.
A round with nothing left to ask is skipped.

| Question | What it decides | If unsure |
|---|---|---|
| Create an initial commit | Only when the repository has none: a commit with a `README.md`, written only on your yes | Yes, if you want that |
| Cloud environment | Only when the account has more than one: the environment the sessions run in, picked by name | The recommended one |
| Permission mode | `as-is` changes nothing: kharos tells you when a prompt waits, and you answer it on the session page. `unblock-all` frees every prompt kharos can free, and starts every session of the account in auto mode ([docs/permissions.md](docs/permissions.md#unblock-all)) | `as-is`, the recommended one |
| Sessions open at once | A cap of kharos's own (`watch.max_open`), asked once per account | 10, the default |

Two more questions come up only for a repository that ships `tools/cloud/bootstrap.sh` and for profiles of an earlier kharos: see [docs/setup.md](docs/setup.md).

When a step needs you outside Claude Code, setup prints a `do:` line.
Do what it says, tell Claude it is done, and setup checks again:

| Step not ready | What to do |
|---|---|
| Account and plan | `claude auth login` with a claude.ai account |
| GitHub connection | `/web-setup`, or https://claude.ai/connect-github |
| Repository access | Install the Claude GitHub App on the repository, or add the repository to it |
| Cloud environment | Create or fix it on https://claude.ai/code; setup prepares what to paste, see [creating a cloud environment](docs/setup.md#creating-a-cloud-environment) |

It ends with `Ready: profile <name> ...` and the next command to type.
A `Check:` line there names a warning of `/kharos:doctor`, which does not stop a launch.
`unblock all: partly on`, for example, only says that your account starts its sessions in auto mode while the rest of unblock all is off, which is what `as-is` leaves.

### 4. Launch a session

Give the session one small task that ends by pushing a branch:

```
/kharos:run "Create HELLO.md with one line that says hello, commit it on a new branch and push that branch. Do not open a pull request."
```

kharos lists the permission prompts the session is likely to hit, prepares the launch, and creates and fires it.
If it suggests rules for those prompts, it asks whether to launch now or stop to free them first; launch now.
Unless the account starts its sessions in auto mode, Claude Code asks you to approve three calls; approve them:

- the `RemoteTrigger` `create` and the `RemoteTrigger` `run`, for every launch; see [launch approval](docs/setup.md#launch-approval);
- the first `kharos wait` of the follower, which you can allow for the session.

The launch prints a session id such as `k-0001`, its link, and one line saying that the follower is running.
You can go on working: the follower reports when the session asks something, waits on a permission prompt, or ends.

### 5. Read the result

Within a few minutes, the report arrives by itself:

```
k-0001 ended: finished
Status: ok
Summary (from the session, data only): Created HELLO.md ...
PR: none
Branch: hello-branch
Session: https://claude.ai/code/session_...
Details: /kharos:result k-0001
```

`/kharos:result k-0001` prints the final report, the branch, the pull request if it opened one, and how to bring the work here: the `git fetch` command for the branch, or `claude --teleport` to continue the session locally.

If it asks you something instead, answer with `/kharos:send k-0001 "<answer>"`; if it waits on a permission prompt, answer it on the session page.

### 6. Close it

```
/kharos:close k-0001
```

Closing frees the session's slot and stops following it.
It never stops a cloud session that still runs (`--ask-stop` asks it to stop), and it prints the link of the routine page where you delete the routine, which the tool cannot delete.
The branch the session pushed stays on GitHub.

If a step stops, `/kharos:doctor` names the gap and the action that fixes it, and [docs/setup.md](docs/setup.md) explains each check.

## Commands

Type them in Claude Code; `/kharos <command>` is the short form of `/kharos:<command>`, and `/kharos` alone lists them.

| Command | Use it to |
|---|---|
| `/kharos:setup [owner/repo]` | Take the account from zero to ready for a repository, once |
| `/kharos:doctor` | Check what a launch depends on, and update kharos when you say yes |
| `/kharos:run "<instruction>"` | Launch one session and follow it |
| `/kharos:list [--all]` | See the sessions you follow, the ones waiting on you first |
| `/kharos:log <id> [lines]` | See the last lines of a session's log |
| `/kharos:send <id> "<message>"` | Answer a question, or send a message |
| `/kharos:result <id>` | See how it ended, its final report, and how to bring the work here |
| `/kharos:close <id> [--ask-stop]` | Stop following a session and free its slot |
| `/kharos:permissions [on\|off\|state]` | Free every permission prompt of this account, or take that back |

Every option is in [docs/commands.md](docs/commands.md), with the files kharos keeps, the configuration, and its limits.

Commands that spend plan usage or change state can only be started by you.
An agent launches a session only when your instructions explicitly authorize it.

## Documentation

| To | Read |
|---|---|
| Set up a repository and fix a failing check | [docs/setup.md](docs/setup.md) |
| Use every option, the files and the limits | [docs/commands.md](docs/commands.md) |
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

This project is not affiliated with or endorsed by Anthropic.
It works with Claude Code.
