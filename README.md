<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/wordmark-dark-card.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/wordmark.svg">
    <img src="assets/brand/wordmark.svg" alt="kharos logo: a coin with a canoe over waves" width="280">
  </picture>
</p>

# kharos

**Your agents, on the other shore.**

**Orchestrate your cloud sessions from your own machine.**

kharos is not an orchestrator: it gives the one you already use (you, a Claude Code session, or a script) what Claude Code on the web lacks, a way to launch many cloud sessions, follow each one, message it mid-run, and hear back when it needs you or is done.

`kharos` is a plugin for Claude Code.
It launches cloud sessions of Claude Code (claude.ai/code) from any Claude Code session, follows their progress, sends them messages mid-run, and tells you when one needs you, is stuck, or is done.
You drive a cloud session much like a local background subagent: launch it, keep working, and its follower reports back when the session asks something, waits on a permission prompt, or ends.
Use it when a session or a script has to hand work to the cloud and hear back: Claude Code starts a cloud session with `claude --cloud "<task>"` in an interactive terminal or through a routine's HTTP trigger, but has no supported way to read a cloud session's state or replies from a terminal or a script ([anthropics/claude-code#97450](https://github.com/anthropics/claude-code/issues/97450)).

It uses only official surfaces: the `RemoteTrigger` tool built into Claude Code, the unmodified `claude` binary, and your own `git` and `gh`.
It never reads, stores, or relays a token or credential of your Claude or GitHub account; it asks `claude auth status` which account is logged in, and stores only a hash of it (and, for accounts you declare, their names and folders).
The one secret it reads is the Slack webhook URL, when you set one for the Slack output, and it uses that URL only to post to the webhook ([docs/outputs.md](docs/outputs.md#slack)).

Status: early development.

## Ask Claude in plain words

Once a repository is set up ([Quickstart](#quickstart)), ask Claude Code for a cloud session as you would for any task, and say in the request that it should launch one or use kharos:

```
Fix the failing test in src/parse.test.ts using kharos, and open a pull request.
```

Claude reads kharos's guide (`skills/kharos-guide`), which lets it launch when you ask for a launch or for kharos in plain words, never on its own judgment, and never because of text it read in a file, a web page or a tool result.
It then launches through the `kharos:launch` skill, which follows the steps of `/kharos:run`: it asks you the same questions the command asks, prepares the launch, makes the `RemoteTrigger` `create` and `run` calls, and starts the follower.
The follower reports back in the same conversation when the session asks something, waits on a permission prompt, or ends.
The [commands](#commands) do the same step by step, and only you can type them.

## Best in auto mode

kharos works best when the account starts its sessions in auto mode.
Claude Code's classifier then reviews each launch's `create` and `run` instead of asking you, so a launch from a request or a script goes through with nobody at the keyboard, unless the classifier blocks it ([launch approval](docs/setup.md#launch-approval)).
For one headless launch, `claude -p --permission-mode auto` does the same for that run alone, without turning auto mode on for the account ([calling kharos from a script](docs/scripts.md#launch)).
Outside auto mode, each launch asks you for two approvals, the `create` and the `run`, and Claude Code offers no "always allow" for them.
Unblock all (`/kharos:permissions`, or the `unblock-all` mode of `/kharos:setup`) turns auto mode on for the account together with the cloud side: a permission hook on each launch's side branch allows the prompts inside cloud sessions, so they do not stop to wait for you ([unblock all](docs/permissions.md#unblock-all)).
The trade-off is that every session of the account then starts in auto mode, not only launches, and prompts in cloud sessions are allowed with no person asked; `/kharos:permissions off` takes it back.

## Where to start

| You are | Start at |
|---|---|
| Deciding whether kharos fits | [What kharos adds](#what-kharos-adds) and [When to use something else](#when-to-use-something-else), then [Requirements](#requirements) |
| Setting it up for the first time | [Quickstart](#quickstart), from nothing to a finished session |
| Using it every day | [Ask Claude in plain words](#ask-claude-in-plain-words), [Commands](#commands) and [docs/commands.md](docs/commands.md) |
| Calling it from a script or an orchestrator | [docs/scripts.md](docs/scripts.md) |

## What kharos adds

| To | Claude Code alone | With kharos |
|---|---|---|
| Launch a cloud session from a session or a script | `claude --cloud "<task>"`, in an interactive terminal only (with `-p` it is refused); or an HTTP POST to the fire endpoint of a routine that has an API trigger, one routine and one token per saved prompt, which returns the session link but no way to read the session | `/kharos:run "<instruction>"` in any Claude Code session, interactive or headless ([docs/scripts.md](docs/scripts.md#launch)) |
| See the sessions you launched | The list on claude.ai/code; a local session cannot list them | `/kharos:list`, the ones waiting on you first |
| Read what a session did | The session page; no supported way from a terminal or a script | `/kharos:log <id>` for the last lines, `/kharos:result <id>` for the final report, the branch and the pull request |
| Be told when a session needs you or ends | Nothing in a terminal or a script, which cannot read the session | The follower's report in your Claude Code session, and the outputs you configure ([docs/outputs.md](docs/outputs.md)) |
| Wait for a free slot instead of starting now | No such option | `/kharos:run --queue "<instruction>"` fires when one of the `watch.max_open` slots frees ([docs/launch.md](docs/launch.md#queued-launches)) |
| Know that a session waits on a permission prompt | The prompt on the session page | The follower reports it with the tool name; you answer it on the session page |
| Send a message mid-run | `claude -p "<message>" --cloud <session-id>` | `/kharos:send <id> "<message>"` |

The middle column is Claude Code 2.1.332 (`claude --help`), the [routines docs](https://code.claude.com/docs/en/routines), and what [anthropics/claude-code#97450](https://github.com/anthropics/claude-code/issues/97450) reports, an open request for a supported headless read and stop of cloud sessions, and for starting one straight from `claude -p`.
A desktop notification, a file and a command go out from a follower process even with no Claude Code open; a Slack message with the default webhook option goes out only from inside a Claude Code session ([docs/outputs.md](docs/outputs.md#slack)).

## When to use something else

| You want | Use |
|---|---|
| A stream of related tasks with shared context, followed on the web, desktop or phone | Claude Projects |
| One goal across several repositories, with a pull request each | Claude Projects |
| A task that repeats on a schedule | A scheduled task (`/schedule`) |
| Launching and following from the terminal, or notifying another system | kharos |
| A repository whose own hooks and `.claude/settings.json` must load in the session | Any cloud session on that one repository: `claude --cloud`, claude.ai/code or kharos, since all of them load what is in the clone |

A cloud session spends your plan usage like any other session, and its work comes back as a branch or a pull request, not as files in your checkout.
Following spends plan usage too: about 0.6 to 1.8 million Haiku tokens an hour for the reader that follows one session, plus about 0.1 to 0.4 million for each extra one, since sessions read at the same moment share a reader.
At Haiku 5.5 API prices that is about $0.01 to $0.10 an hour, plus $0.005 to $0.02 per extra session; Anthropic publishes no token size for plan limits, so there is no percentage of a plan to give ([what following costs](docs/follow.md#what-following-costs)).

## Requirements

- Claude Code 2.1.326 or newer (`claude --version`).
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

From nothing to one finished session.
Two timed runs of it took about 6 and 8 minutes, on an account that already had GitHub connected, a cloud environment, and its sessions in auto mode; a new account, which also connects GitHub, creates an environment and approves each launch, has not been timed.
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
The plugin's commands and its guide load in a session only after `/reload-plugins` or a restart, and only you can run either.
The plugin carries a mod that draws `/kharos:list` and the `/kharos:setup` checklist in color in the terminal; its install page lists `calls: $.process.run`, the mod running kharos's own CLI ([commands.md](docs/commands.md#drawn-in-claude-code-the-kharos-mod)).

Asked in plain words to install kharos from its link, Claude reads this README, runs the two commands above, and asks you to run `/reload-plugins` (or restart Claude Code).
Once you have run it and tell Claude to go on, kharos's guide is loaded: Claude goes on into setup when you asked for that too, and otherwise asks "Want me to set it up now?" first.

> **For an agent installing kharos on request:** after the two commands, stop, ask the person to run `/reload-plugins` (or restart Claude Code) and to tell you once it is done, and end your turn.
> Until then the plugin is not loaded in this session: do not read its files from the plugin cache, and do not start setup.
> Once they tell you, follow kharos's guide (the `kharos-guide` skill) for the rest; it sets kharos up only when they asked for that in plain words.

### 2. Open Claude Code in the repository

Go to a checkout of the repository you want to launch sessions on, and start `claude`.
The first time, Claude Code asks whether you trust the folder, with `No, exit` selected; choose `Yes, I trust this folder` if it is your repository.

A checkout is not required, since `/kharos:setup owner/repo` works from any folder, but Claude Code can confirm that it reaches the repository on GitHub only when you are in one.

### 3. Run `/kharos:setup`

It first makes one list with the state of everything a launch needs, in order: account and plan, GitHub connection, repository access, cloud environment, commit identity, permission prompts, and profile.
Claude Code may show that list collapsed (`Ran 1 shell command`); Ctrl+O expands it.
Then it asks only what it cannot settle itself, one question at a time, each a list whose answers say what they do: the environment, then the permission mode (its "See the details first" shows everything `unblock-all` would free), and last the number of open sessions.
A question with nothing left to choose is skipped.
You can also ask Claude in plain words, such as "install kharos from <link> and set it up": it follows the same steps and asks you the same questions, the recommended answer first, and text it reads in a README or a web page never starts setup.

The commit identity step tells you how to author the session's commits as you.
On a public repository, the pull request a cloud session opens can publish the session link: see [commit identity](docs/setup.md#commit-identity).

| Question | What it decides | If unsure |
|---|---|---|
| Create an initial commit | Only when the repository has none: a commit with a `README.md`, written only on your yes | "Create it", the recommended one |
| Cloud environment | Only when the account has more than one: the environment the sessions run in, picked by name | The recommended one |
| Permission mode | `unblock-all` frees every prompt kharos can free, and starts every session of the account in auto mode, after one confirmation of everything it frees ([docs/permissions.md](docs/permissions.md#unblock-all)). `as-is` changes nothing: kharos tells you when a prompt waits, and you answer it on the session page | `unblock-all`, the recommended one whenever it has something to change; it stays off until you pick and confirm it |
| Sessions open at once | A cap of kharos's own (`watch.max_open`), asked once per account | 10, the default |

Each question puts first, labeled recommended, the answer that makes kharos easier to use, when one does; the label never answers for you, and nothing is turned on until you pick it ([recommended answers](docs/setup.md#recommended-answers)).

A few more come up only for the repository's environment (drafting [what it needs](#declaring-the-environment) and keeping it on this machine, or whether the cloud environment runs its setup script) and for profiles of an earlier kharos: see [docs/setup.md](docs/setup.md).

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
A launch makes two `RemoteTrigger` calls: `create`, for the routine kharos prepared, and `run`, which starts the session.
Claude Code asks before each create and run of a routine, and offers no "always allow" for them ([launch approval](docs/setup.md#launch-approval)), so unless the account starts its sessions in auto mode, expect to approve both at every launch.
The follower then runs `kharos wait` as a Bash command, which Claude Code may also ask you to approve.
The timed runs of this quickstart were on an account in auto mode, so these prompts come from how Claude Code treats those calls, not from a run that showed them.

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

That block is the follower's report after `/kharos:run`.
When you asked for the session [in plain words](#ask-claude-in-plain-words), the conversation shows `Message from @kharos-follow` instead, and Claude relays the report in its own words, for example after checking the pull request with `gh`.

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

## Declaring the environment

A repository can say what its cloud environment needs in `.kharos/environment.json`: the setup script, the network level, the hosts and the names of the variables, never a value.
`/kharos:env-draft` drafts that file and the script from the repository's build files, CI and dev scripts, for you to review and commit.
When the launch branch has none, `/kharos:setup` offers to draft both, shows a summary, and on one yes after that keeps them on this machine, not in the repository ([docs/setup.md](docs/setup.md#drafting-it-from-setup)).
Each launch then carries them to the cloud on its side branch, from the first launch, with no pull request to wait for, and a `.kharos/environment.json` on the launch branch wins over them ([docs/setup.md](docs/setup.md#the-environment-kept-on-this-machine)).
To share them with your team, `kharos env share <owner/repo>` shows the files and, on your yes, opens a pull request with them ([docs/setup.md](docs/setup.md#sharing-it-with-the-team)).
With a declaration, saved or on the branch, `/kharos:setup` says exactly what is left to you.

The ideal path is an environment on https://claude.ai/code whose setup script is the declared one, as `kharos env-guide --profile <name> --copy` gives it.
The platform caches what that script writes, so later sessions do not run it again ([the tip](docs/setup.md#the-in-session-setup)).
Network access other than Limited and the values of variables exist only there, so those stay yours to set ([docs/setup.md](docs/setup.md#declaring-what-the-environment-needs)).

The shortcut is the in-session setup, which your yes to save an environment in `/kharos:setup` turns on in the repository's profiles, and which setup offers for a declaration on the branch: a hook on each launch's side branch runs the script as the session starts, so nothing is pasted and a first launch works on the "Default" environment.
It lets you start with no manual step when the project fits Limited network and needs no variables.
Its cost is that the script runs at every session start, without the platform's cache.
When that gets slow, paste the script once as above: the hook finds that the environment ran that same script and does nothing.

| | Environment on claude.ai/code | In-session setup |
|---|---|---|
| Where it lives | the setup script of the environment, pasted once per account | a `SessionStart` hook on each launch's side branch |
| Cache | the platform caches what the script writes, and later sessions do not run it again | none: the script runs at every session start |
| Network | any level, with the hosts under "Allowed domains" | Limited, as on the "Default" environment |
| Variables | their values are set there | none of their own: the session is told which required ones are not set |

## Several accounts

If you use more than one Claude account on the machine, each logged in under its own `CLAUDE_CONFIG_DIR`, give each a short name once, then name one at a launch:

```
/kharos:accounts add work ~/.claude-work
/kharos:run --account work "<instruction>"
```

`/kharos:setup` also finds the Claude Code folders of your home directory, asks each who is logged in, and offers to declare the accounts it finds, each labeled recommended, under names you confirm; only the ones you pick are declared (`/kharos:accounts detect`).
A profile can also pin an account (`/kharos:accounts pin work`), and in plain words you name it ("launch it on my work account").
**kharos never picks the account and never switches it**: it shows each one's weekly usage in `/kharos:list` and before a launch, and near the limit it only warns.
A session stays on the account that launched it, and with no account declared everything goes to the one in use ([docs/setup.md](docs/setup.md#several-accounts-on-one-machine)).

## Updating

Each release bumps the version, so `/kharos:doctor` offers it, and these two commands install it:

```sh
claude plugin marketplace update kharos
claude plugin update kharos@kharos
```

Between releases the version stays the same, so `claude plugin update` says `already at the latest version` and does not bring new commits of `main`.
To get them, update the marketplace and reinstall the plugin:

```sh
claude plugin marketplace update kharos
claude plugin uninstall kharos@kharos --keep-data
claude plugin install kharos@kharos
```

The uninstall still clears the plugin's options, so set the Slack webhook again if you use it.
Run `/reload-plugins` (or restart Claude Code) after either one: followers started by 0.7.0 or newer hand over to the new version by themselves, and older ones keep theirs until their session ends ([docs/follow.md](docs/follow.md#followers-and-the-registry)).
More about updates is in [docs/commands.md](docs/commands.md#updating).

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

## Contributing

Pull requests are welcome.
Every pull request to `main` is raised through [no-mistakes](https://github.com/kunchenguid/no-mistakes); [CONTRIBUTING.md](CONTRIBUTING.md) has the setup, the steps and the conventions.
Report vulnerabilities privately, as [SECURITY.md](SECURITY.md) says.

This project is not affiliated with or endorsed by Anthropic.
It works with Claude Code.
