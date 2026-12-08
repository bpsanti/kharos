# Commands, files and limits

The reference: every command with its options, the CLI, the configuration, the files kharos keeps, and its limits.
For a first session, follow the [quickstart](../README.md#quickstart).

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
An agent may launch a session with the CLI and the `RemoteTrigger` tool, when your instructions explicitly authorize it (the `kharos-guide` skill gives it the steps).

## The CLI

The plugin runs `kharos` by itself; from a shell of your own, install it with `npm install -g kharos` ([scripts.md](scripts.md)).
`kharos help` prints every command with its flags.
A command refuses any flag it does not take.

`kharos env` lists the cloud environments `/kharos:setup` saved on this machine, and `kharos env show <owner/repo>` prints one.
`kharos env share <owner/repo>` asks whether to open a pull request with its files, shown whole on request (a script kharos drafted always), and on your yes with its token opens it ([setup.md](setup.md#sharing-it-with-the-team)); `kharos env review <owner/repo> [--revision <branch>]` asks whether to keep the repository's script it names when that changed on that branch, shown whole on request, and on your yes records the new version; `kharos env delete <owner/repo>` deletes it ([setup.md](setup.md#the-environment-kept-on-this-machine)).

## Updating

`/kharos:doctor` shows the installed kharos and the latest release on GitHub, and when a newer one is out, what changed between them from `CHANGELOG.md`.
It then asks once whether to update; on yes it runs `claude plugin marketplace update kharos` and `claude plugin update kharos@kharos` for the Claude account in use, and you restart Claude Code to load the new version.
Nothing is updated without that yes.
`kharos doctor --update <version>` makes the same update, with the version the doctor names, after you said yes.
A `kharos` command installed from npm gets its own line with the `npm install -g` command to run; npm is asked about it at most once a day while it is current, and again on each doctor while it is outdated.
Run from that npm command itself, `kharos doctor` and the daily line give that `npm install -g` command instead of the plugin update.

`/kharos:run` and `/kharos:list` add one line when a newer release is out, such as `kharos <new> is available (you have <installed>); /kharos:doctor shows what changed and updates it.`, at most once a day.
The release is read from GitHub at most once a day, in a background process, so it never slows a command; without a network it says nothing.
Set `"update": { "notify": false }` in the configuration to turn the line off.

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
| `~/.local/state/kharos/followers/<id>.json` | The lease of the follower that reads a session now: its process id, its kind (agent or process) and a heartbeat, or a handover while the next follower starts |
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

