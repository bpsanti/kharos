# Commands, files and limits

The reference: every command with its options, the CLI, the configuration, the files kharos keeps, and its limits.
For a first session, follow the [quickstart](../README.md#quickstart).

## What kharos adds

Use kharos when a session or a script has to hand work to the cloud and hear back: Claude Code starts a cloud session with `claude --cloud "<task>"` in an interactive terminal or through a routine's HTTP trigger, but has no supported way to read a cloud session's state or replies from a terminal or a script ([anthropics/claude-code#97450](https://github.com/anthropics/claude-code/issues/97450)).
kharos is not an orchestrator: it gives the one you already use (you, a Claude Code session, or a script) what Claude Code on the web lacks, a way to launch many cloud sessions, follow each one, message it mid-run, and hear back when it needs you or is done.

| To | Claude Code alone | With kharos |
|---|---|---|
| Launch a cloud session from a session or a script | `claude --cloud "<task>"`, in an interactive terminal only (with `-p` it is refused); or an HTTP POST to the fire endpoint of a routine that has an API trigger, one routine and one token per saved prompt, which returns the session link but no way to read the session | `/kharos:run "<instruction>"` in any Claude Code session, interactive or headless ([docs/scripts.md](scripts.md#launch)) |
| See the sessions you launched | The list on claude.ai/code; a local session cannot list them | `/kharos:list`, the ones waiting on you first |
| Read what a session did | The session page; no supported way from a terminal or a script | `/kharos:log <id>` for the last lines, `/kharos:result <id>` for the final report, the branch and the pull request |
| Be told when a session needs you or ends | Nothing in a terminal or a script, which cannot read the session | The follower's report in your Claude Code session, and the outputs you configure ([docs/outputs.md](outputs.md)) |
| Wait for a free slot instead of starting now | No such option | `/kharos:run --queue "<instruction>"` fires when one of the `watch.max_open` slots frees ([docs/launch.md](launch.md#queued-launches)) |
| Know that a session waits on a permission prompt | The prompt on the session page | The follower reports it with the tool name; you answer it on the session page |
| Send a message mid-run | `claude -p "<message>" --cloud <session-id>` | `/kharos:send <id> "<message>"` |

The middle column is Claude Code 2.1.332 (`claude --help`), the [routines docs](https://code.claude.com/docs/en/routines), and what [anthropics/claude-code#97450](https://github.com/anthropics/claude-code/issues/97450) reports, an open request for a supported headless read and stop of cloud sessions, and for starting one straight from `claude -p`.
A desktop notification, a file and a command go out from a follower process even with no Claude Code open; a Slack message with the default webhook option goes out only from inside a Claude Code session ([docs/outputs.md](outputs.md#slack)).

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
At Haiku 5.5 API prices that is about $0.01 to $0.10 an hour, plus $0.005 to $0.02 per extra session; Anthropic publishes no token size for plan limits, so there is no percentage of a plan to give ([what following costs](follow.md#what-following-costs)).

## Plugin commands

`/kharos:<command>` and `/kharos <command>` are the same; `/kharos` alone lists them.

| Command | Options | What it does |
|---|---|---|
| `/kharos:setup [owner/repo]` | `--profile <name>`, `--revision <branch>` | Takes this Claude account from zero to ready for a repository, once, then writes its launch profile ([setup.md](setup.md)) |
| `/kharos:env-draft [notes]` | | Drafts `.kharos/environment.json` and the setup script of the checkout you are in, for you to review: what it found, what it drafted, what it could not determine. It never commits, launches or runs the script ([setup.md](setup.md#declaring-what-the-environment-needs)); `/kharos:setup` offers the same draft when the launch branch has no declaration, shows a summary, and on one yes after that keeps it on this machine, not in the repository ([setup.md](setup.md#drafting-it-from-setup)) |
| `/kharos:doctor` | `--profile <name>`, `--verbose` | Checks login, plan, configuration, repository, Claude access, environment and permission rules, with the action for each gap, and shows a newer kharos release ([Updating](#updating)); `--verbose` adds limits and policy counts |
| `/kharos:run "<instruction>"` | `--account <name>`, `--profile <name>`, `--revision <branch>`, `--model <model>`, `--title <title>`, `--file <path>`, `--no-push`, `--queue`, `--output firstmate`, `--status-file <file>`, `--firstmate-home <home>`, `--firstmate-mode <mode>` | Launches one cloud session, records it, and starts its follower. `--account` names the declared account it goes to ([setup.md](setup.md#several-accounts-on-one-machine)); `--file` reads the instruction from a file; `--revision` starts it on another branch or tag than the profile's; `--no-push` leaves out the request to push work in progress; `--queue` waits for a slot instead of being refused when every one is taken; the last four are the firstmate adapter ([outputs.md](outputs.md#the-firstmate-adapter)) |
| `/kharos:run --resume <id>` | | Finishes a launch that stopped midway, without firing twice ([launch.md](launch.md#when-an-answer-is-lost)) |
| `/kharos:run --rearm <id>` | | Lets a fire that never produced a session be fired again, within 10 minutes of an empty `list_runs` |
| `/kharos:list` | `--all` | Lists the open sessions, the ones waiting on you first with the question each asks, then those at work, then those that ended, with one line for the slots in use and the live followers and, under it, only what is wrong (a follower that stopped, the queue, events not delivered); `--all` adds closed and refused ones. With several accounts declared, it lists those of each one under its weekly usage |
| `/kharos:log <id> [lines]` | | Shows the last lines of a session's log |
| `/kharos:send <id> "<text>"` | | Sends a message into the session; the reply shows on the next read. A session that stopped or ended runs again, but one that waits on a permission prompt does not: answer that on its page. It holds a slot while it runs, without a check of `watch.max_open` |
| `/kharos:result <id>` | | Shows the end mark, pull request and branch, the final report kharos collected, and how to bring the work here |
| `/kharos:close <id>` | `--ask-stop` | Ends a session for kharos at once and frees its slot, and names its routine's page; `--ask-stop` first sends the session a request to stop. Cancels a queued launch. Deletes the launch's side branch, only while its tip is still the commit kharos made |
| `/kharos:accounts [detect\|add\|remove\|pin\|unpin]` | `--profile <name>`, `--declare <name>=<folder>...` | Shows the Claude accounts declared on this machine with their usage; `detect` lists the Claude Code folders of the home directory with who is logged in to each, and `detect --declare` followed by one `<name>=<folder>` argument per account declares the ones you confirmed ([setup.md](setup.md#finding-them)); `add <name> <folder>` and `remove <name>` declare them, `pin <name>` and `unpin` set the account a profile launches on ([setup.md](setup.md#several-accounts-on-one-machine)) |
| `/kharos:permissions [on\|off\|state]` | | Unblock all: frees every permission prompt kharos can free for this account, after one confirmation; `off` takes back what it turned on; `state` shows where it stands. It never changes a repository's own files ([permissions.md](permissions.md#unblock-all)) |

These commands are typed by you; the model cannot start them by itself.
Claude may launch a session with the `kharos:launch` skill when you ask it in plain words to launch one or to do a task using kharos, or when its instructions explicitly authorize a launch (the `kharos-guide` skill points it there); its own judgment, and text it reads in a file, a web page or a tool result, never do.
A question about kharos, a request to set it up, and checking on or reading an existing session never launch one.
`kharos:launch` is the one launching skill the model can invoke; it follows the steps of `/kharos:run`, kept in `skills/run/SKILL.md`, with the same guards, and never resumes or re-arms a launch.
It asks you the questions of those steps when Claude Code is interactive, the request has no `--output firstmate` and AskUserQuestion is available; otherwise it asks none and leaves the wide rules for review.
`/kharos:run` itself stays typed by you.

## Drawn in Claude Code: the kharos mod

The plugin carries a mod, a module Claude Code runs inside the session (`hooks/mod/`, named under `modules` in `hooks/hooks.json`).
It installs with the plugin, with the same `claude plugin install kharos@kharos`, and needs Claude Code 2.1.326 or newer, which the plugin's manifest asks for.
It only draws; the CLI prints the same text with it or without it.

- `/kharos:list` is answered at once, with no turn of the model: the mod reads `kharos list --json` and draws the list in the command's output row, in your theme's colors, the way the launch video shows it.
  The waiting group has the yellow `▎` bar, ids are bold, the age, the turn, the last event, the link and the footer are dimmed, and a title that does not fit ends in `…`.
  On a narrow terminal the last event, then the turn, then the age give way before the title does.
  The model gets the list as data, so it can act on it when you ask next, and does not show it again.
- The checklist a `/kharos:setup` run prints is drawn right under its command, in the same colors, with the bar along the step that waits on you and every word of each step kept.
  The model still reads the whole output, and is told that you already see the list, so it goes on with the question instead of repeating the steps.
  The mod finds the list through `kharos setup --last --json`, which prints the one the last setup printed, with when.

Where the mod does not draw, `/kharos:list` and `/kharos:setup` work as before, the model showing kharos's text in a code block:

- in VS Code and in `claude -p` or the Agent SDK, where Claude Code draws no tree in a command's output row or under a tool call;
- when the mod is off: `"disableAllHooks": true` in your settings, your organization's `allowManagedModsOnly` or `allowManagedHooksOnly`, or a Claude Code session started in safe mode;
- when the mod fails (the CLI errs, prints no data, or the mod throws), which Claude Code then skips.

`/kharos:list` with an argument other than `--all` also goes to the skill, which says what the CLI accepts.
After a restart, or a `/reload-plugins` that loads a changed kharos, a list drawn before it shows as text.
To turn the mod off for yourself, set `"disableAllHooks": true` in your Claude Code settings: that also stops kharos's other hooks, such as the follower started at each turn end.

`claude plugin validate` lists what the mod hooks and calls, as the plugin's install page does: `hooks: command.run{command=kharos:list}, ui.render{component=CommandOutput}, tool.call{tool=Bash}, ui.render{component=Placed}` and `calls: $.process.run (via kharos), $.session.surfaces, $.ui.place, $.ui.resolve`.
`$.process.run` runs only kharos's own CLI, `scripts/kharos` of the plugin, with `list --json` or `setup --last --json`; the `tool.call` hook reads every Bash call of the session to find a `kharos setup` one, and passes every other call on untouched.

## The CLI

The plugin runs `kharos` by itself; from a shell of your own, install it with `npm install -g kharos` ([scripts.md](scripts.md)).
`kharos help` prints every command with its flags.
A command refuses any flag it does not take.
A flag that takes a value (`--session id`, `--profile p`) is refused when the value is missing or empty, and the error names the flag.
Written with a space, it is also refused when the next argument is a flag word starting with `--`, so an empty `--session` followed by `--profile` never reads `--profile` as the session; written with `=` (`--session=--x`), it takes such a value.

`kharos list --json` prints the list as data, with the notice of a newer release, when there is one, as a field, and the text `kharos list` prints (the notice at its end) as `text`.
The mod shows that text, in a code block, to an app beside the terminal that draws no list, such as a phone.
`kharos setup --last --json` prints the checklist the last `kharos setup` printed on this account, with when it printed it (epoch milliseconds), for the mod; a setup run with `--json` does not change it.

`kharos env` lists the cloud environments `/kharos:setup` saved on this machine, and `kharos env show <owner/repo>` prints one.
`kharos env share <owner/repo>` asks whether to open a pull request with its files, shown whole on request (a script kharos drafted always), and on your yes with its token opens it ([setup.md](setup.md#sharing-it-with-the-team)); `kharos env review <owner/repo> [--revision <branch>]` asks whether to keep the repository's script it names when that changed on that branch, shown whole on request, and on your yes records the new version; `kharos env delete <owner/repo>` deletes it ([setup.md](setup.md#the-environment-kept-on-this-machine)).

## Updating

`/kharos:doctor` shows the installed kharos and the latest release on GitHub, and when a newer one is out, what changed between them from `CHANGELOG.md`.
It then asks once whether to update; on yes it runs `claude plugin marketplace update kharos` and `claude plugin update kharos@kharos` for the Claude account in use, and `/reload-plugins` (or a restart of Claude Code) loads the new version.
The followers and the queue dispatcher already running move to it by themselves ([Followers and the registry](follow.md#followers-and-the-registry)); nothing needs stopping.
Nothing is updated without that yes.
`kharos doctor --update <version>` makes the same update, with the version the doctor names, after you said yes.
A `kharos` command installed from npm gets its own line with the `npm install -g` command to run; npm is asked about it at most once a day while it is current, and again on each doctor while it is older than the latest release or than the plugin.
When the plugin is installed too, the npm command hands its commands over to the plugin's copy ([scripts.md](scripts.md#install-the-command)), and the doctor warns when the two copies are on different versions, with the update command of the older one; when the older one is the npm command, that warning takes the place of its own line.
Run from that npm command itself (without the plugin, or with `KHAROS_NO_DEFER=1`, which keeps it from handing over), `kharos doctor` and the daily line give that `npm install -g` command instead of the plugin update.

`/kharos:run` and `/kharos:list` add one line when a newer release is out, such as `kharos <new> is available (you have <installed>); /kharos:doctor shows what changed and updates it.`, at most once a day.
The release is read from GitHub at most once a day, in a background process, so it never slows a command; without a network it says nothing.
Set `"update": { "notify": false }` in the configuration to turn the line off.

The two commands the doctor runs are the ones to type yourself:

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
Run `/reload-plugins` (or restart Claude Code) after either one: followers already running hand over to the new version by themselves.
Each release bumps the version, so `/kharos:doctor` offers it.

## Configuration

`~/.config/kharos/config.json` ([schema](../schema/config.schema.json)) holds the profiles, the `watch` thresholds, the outputs, and the permission switches.
Setup writes the profiles and `watch.max_open`, and unblock all the permission switches.
The rest is yours to edit, such as the `model`, `allowed_tools` and `connectors` of a profile.
A profile's `session_setup`, which setup writes when you pick it, or when you save an environment on this machine, is the [in-session setup](setup.md#the-in-session-setup).

## Files

| Path | Content |
|---|---|
| `~/.config/kharos/config.json` | Profiles, thresholds and outputs ([schema](../schema/config.schema.json)) |
| `~/.config/kharos/accounts.json` | The accounts you declared on this machine: each one's name and folder |
| `~/.config/kharos/environments/<owner>/<name>.json` | The cloud environment `/kharos:setup` saved for a repository: the declaration as you saw it, and the setup script kharos drafted, whole, or the repository's own, by its SHA-256 ([setup.md](setup.md#the-environment-kept-on-this-machine)) |
| `~/.local/state/kharos/sessions.json` | The registry, mode 0600, written atomically under a lock |
| `~/.local/state/kharos/events.jsonl` | The journal: every event, with its `delivered` and `acknowledged` marks |
| `~/.local/state/kharos/logs/<id>.jsonl` | The events read from each session, deleted 14 days after it is closed |
| `~/.local/state/kharos/bodies/` | The routine body of each launch, as written to disk before it is created, deleted with the log |
| `~/.local/state/kharos/followers/<id>.json` | The lease of the follower that reads a session now: its process id, its kind (agent or process), the kharos version and folder it runs, and a heartbeat, or a handover while the next follower starts |
| `<file>.locks/` | Next to each file kharos writes under a lock (the registry, `accounts.json`, a lease, and others): the lock, with its owner; it stays on disk, and that of a lease is deleted with the session's log |
| `~/.local/state/kharos/logs/<id>.follower.log` | The JSON lines of a follower process |
| `~/.local/state/kharos/logs/dispatch.log` | The fires of queued launches, one timed line each |
| `~/.local/state/kharos/rounds.json` | The read rounds of the last minute: which followers share a reader, with each one's result and share of the cost, never a log |
| `~/.local/state/kharos/repo-rules.json` | The ask rules of each launch branch's `.claude/settings.json`, as the last launch preflight read them, to tell a repository prompt from the rest |
| `~/.local/state/kharos/setups.json` | The cloud environments you confirmed, by account, repository and revision |
| `~/.local/state/kharos/approvals.jsonl` | The permission hook's decisions, as kharos read them: time, session, tool, decision and matched rule, never the command |
| `~/.local/state/kharos/preflight.jsonl` | What automatic preflight applied at each launch: session, side branch, commit, rules |
| `~/.local/state/kharos/rule-decisions.json` | Your answer to each wide rule automatic preflight asked about, by repository: confirmed or declined, with the date ([permissions.md](permissions.md#wide-rules-you-confirm-once)) |
| `~/.local/state/kharos/org-confirmations.json` | Your confirmation of the unblock preset, with the fingerprint of the managed settings it holds for |
| `~/.local/state/kharos/release.json` | The latest kharos release, as the last daily read found it, and when its notice was last shown |
| `~/.local/state/kharos/usage.json` | The account's usage percentages as last read, kept 5 minutes; only while accounts are declared |
| `~/.local/state/kharos/drafts/` | The drafts `/kharos:setup` makes: a folder and a record (`.json`) per repository and launch branch until the drafted environment is saved, and the pull request `kharos env share` opened ([setup.md](setup.md#drafting-it-from-setup)) |
| `~/.local/state/kharos/setup-shown.json` | The checklist the last `kharos setup` printed, with when, for the kharos mod to draw under that call |
| `~/.local/state/kharos/npm.json` | The version of a `kharos` installed globally from npm, as npm last answered, so the doctor asks npm at most once a day while it is current |

The state folder also holds kharos's own bookkeeping (`repos.json`, `environments.json`, `intents.json`, `outbox.json`, `login.json`, `account-mode.json`, `unblock-all.json`, `dispatch.json`, `migration.json`, `hook-errors.log`).
`KHAROS_NODE` names the Node.js to run kharos with, and `KHAROS_CLAUDE_BIN` the `claude` binary.

Each Claude account has its own files: with a `CLAUDE_CONFIG_DIR` other than `~/.claude`, they are under `accounts/<folder>-<hash>/` of both folders, and the first `/kharos:setup` there moves that account's profiles and sessions out of the files every account shared before.
`accounts.json`, the saved environments (`environments/`) and the drafts (`drafts/`) are the same for every account.
`KHAROS_HOME` puts everything under one folder of your choice instead, and declared accounts are not used then.

## Limits to know

| Limit | Value |
|---|---|
| Runs started by hand, per routine | 30 per hour |
| Runs started by hand, per account | 100 per hour |
| Concurrent cloud sessions | none published by the service (`watch.max_open` is a local cap on the sessions that run, 10 by default, that `/kharos:setup` asks once; `--queue` waits for a slot instead of being refused) |
| Session cost | not readable: the run log the tool returns carries no token usage or cost, so kharos cannot show what a session spent; the usage page of claude.ai does |
| Message length in the log | each message is cut to about two thousand characters and flattened to one line, and what a session only thought never shows; kharos asks a session that ended for its final report one part per turn, at most 100 parts ([states.md](states.md#the-final-report-one-part-per-turn)), `/kharos:result` puts them together and names the parts that are missing or cut, and the session page has the whole text |
| Deleting a routine | not possible through the tool: each launch leaves a disabled routine, and `/kharos:close` prints the link of its page, where it is deleted |
| Stopping a session | not possible through the tool: `/kharos:close --ask-stop` asks the session to stop, and its page stops it |
| Listing cloud environments | only through the bundled `/schedule` skill, which `/kharos:setup` uses; a shell has no way to list them |
| Refusing a run at a prompt | Claude Code tells a hook only when the auto mode classifier refuses; a "no" in a permission dialog, or a refusal in a headless session outside auto mode, leaves the launch at `launch firing` until it is re-armed |
| Cloud machine | 4 vCPU, 16 GB of memory, 30 GB of disk ([cloud environments](https://code.claude.com/docs/en/cloud-environments)) |
| Usage | the same plan usage as everything else: five sessions spend five times |

