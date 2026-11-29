# Changelog

## Unreleased

### A bare `KHAROS-WAIT` is a wait

- A message that is only `KHAROS-WAIT`, with no object, now makes the session `waiting_wake`; before, it read as no declaration, so the session lost its slot and raised `session.quiet_unmarked` while it still waited to be woken.
- The question whether it finished now shows the whole `KHAROS-DONE {...}` and `KHAROS-WAIT {"for":"..."}` lines, for a session whose launch footer has no such line or whose context lost it.

### A session ends only on a declaration

- A session now ends only when someone declares it: its own `KHAROS-DONE` at a turn end, `/kharos:close`, every pull request it opened merged or closed while it stopped with nothing declared, or the platform (archived, removed, or an environment that never started).
  No rule ends a session at a time any more; time only raises notices, and a notice never changes whether a session ended.
- The deadline is gone: `--deadline`, a profile's `deadline_min`, `session.overdue` and `session.deadline_closed` no longer exist.
  `prepare --deadline` is refused with a message that says what replaces it.
- `/kharos:close` ends a session at once and frees its slot: the `closing` state and `--stopped` are gone, and `--ask-stop` still asks the session to stop first.
  A closed session is not read or asked anything again, and raises no event.
- A mark counts at a turn end: what the session said after its last tool call, the `result` line included, or before a repository's Stop hook held its turn open.
  An ended session that events wake stays ended, whatever it says in those turns; only a message from a person reopens it.
- New mark `KHAROS-WAIT {"for":"..."}`: a session that stops while something it started or follows will wake it says so, and is `waiting_wake`, keeps its slot and is not asked whether it finished.
  The launch footer and the question whether it finished name it.
- The question whether it finished goes once two reads in a row show the same turn end with nothing declared, instead of after `watch.unmarked_end_min` of quiet with no background task left.
  kharos no longer reads background tasks from the log, and `watch.unmarked_end_min` and `watch.quiet_end_min` are gone.
  Only the answer settles it: `KHAROS-DONE` ends the session, `KHAROS-WAIT` makes it wait, and work makes it run; with no declaration it waits on you.
  A message kharos sent (the question, or a request for a part of the final report) counts as unanswered after 12 reads that still show the same turn end.
- `watch.max_open` now bounds the sessions that run: a session holds a slot while its turn is open, while it declared `KHAROS-WAIT`, or while a message to it is on its way.
  A session that stopped and waits on you (a question, a permission prompt, or a declaration it did not give) holds none, so a queued launch can take its place; answering several of them at once runs each again, and the count can pass the cap for a while, which `/kharos:list` says.
- A session that waits on you is reminded of every `watch.remind_min` (new, 120 minutes by default) while it lasts, with its `needs_you` notice again and no change of state, and `/kharos:list` shows such sessions first, under `waiting on you`.
- A message sent with `/kharos:send` to any session that is not closed, and does not wait on a permission prompt, is a message on its way until its log shows it: the session runs and holds its slot meanwhile, however long that takes, instead of falling back to the old end after 5 minutes.
- A pull request is registered from the platform's `code change published: <URL>` line and from the pull request `KHAROS-DONE` names, besides the call that created it, so the close once its pull requests ended reaches the sessions that open one.
- A session that `list_runs` reads with no run of it, on two answers in a row, was removed by the platform: it ends as `ended_unmarked`, with a reason that says so.
- A page of the log that says its older events did not fit (`showing the newest N transcript event(s) on this page; the M older one(s) did not fit ...`) is read as partial, as one that says older events exist.
- Events of one timestamp that a page's edge splits keep the order the log has, whatever order the pages came in; a gap before a page is found even when its events share a timestamp with the stored ones.

### Migrating

- Configuration: `deadline_min` in a profile and `watch.unmarked_end_min`, `watch.quiet_end_min` still load and are ignored; `/kharos:doctor` names them, and the next change kharos writes to the file drops them.
- Scripts and orchestrators: drop `--deadline` from `kharos prepare` and `--stopped` from `kharos close`; stop expecting `session.overdue` and `session.deadline_closed`; a `session.quiet_unmarked`, `session.waiting_answer`, `session.waiting_permission` or `session.turn_error` notice may now come again every `watch.remind_min` with the same name.
- The registry: a session an earlier version left `closing` is read as closed, and a message sent after an end as a message on its way; a session left `overdue` is read again from its log at its next read.
- Sessions launched before this version have no `KHAROS-WAIT` line in their footer: a stop that waits for its own background task is asked whether it finished, and its answer settles it.

### Updating kharos

- `/kharos:doctor` shows the installed kharos and the latest release on GitHub, and when a newer one is out, the `CHANGELOG.md` sections between them.
  It then asks once whether to update, and on yes runs `claude plugin marketplace update` and `claude plugin update` for the plugin's marketplace, then says to restart Claude Code.
  Nothing is updated without that yes; a `kharos` command installed from npm gets its own line with the `npm install -g` command to run, and is told that command when it runs the doctor itself.
- `/kharos:run` and `/kharos:list` add one line when a newer release is out, at most once a day.
  The release is read at most once a day, in a background process, and any network failure is silent.
- New configuration key `update.notify` (on by default) turns that line off.

### Sessions free their slot by themselves

- A session that opened a pull request is closed by its follower once every pull request it opened is merged or closed and the session sits idle: its turn closed, no call open, no background task left that could wake it, and quiet for `watch.unmarked_end_min`.
  The new terminal event `session.auto_closed` names the pull request, says whether it was merged (`pr_state`), and frees the session's `watch.max_open` slot; the session is closed instead of being asked whether it finished.
  The follower reads the pull request's state through your own `gh`, only while the session sits idle, and keeps it for 5 minutes; a `gh` that fails is asked again only after those 5 minutes.
  A session that is working is never closed this way, and a session that opened no pull request is unaffected.
- The firstmate output writes `session.auto_closed` as a `note` in shared mode, and as `blocked` (merged, with no session sheet) or `failed` (closed unmerged) in dedicated mode.
- Tests now cover that a session writing `KHAROS-DONE` frees its slot and stops its follower on the read that sees the mark, while it runs and when it was closed with or without `--ask-stop`, with nobody running `/kharos:close`.

### The final report reaches the log

- kharos now collects a session's final report itself, after the end mark, one part per turn.
  Once a session writes `KHAROS-DONE` and its turn closes, its follower asks for each part the log does not have (`kharos: send part <i>/<n> ...`), and the session answers with one `KHAROS-PART <i>/<n>` message.
  Sessions used to be asked to send the parts by themselves before the end mark, with a call that does nothing between them, and almost none reached the log: a session writes such a part while it thinks, and the log shows `[thinking]` in its place.
  The last message of a turn is visible text, so a part sent as the answer to a request does show.
- A session now ends, with one `session.finished` or `session.failed`, on the read that brings the last part of its report, not on the read that sees the mark.
  Until then it is `turn_closed` or `running`, keeps its `watch.max_open` slot, shows as `collecting report` in `/kharos:list`, and `kharos show` and `/kharos:result` say which part kharos asked for; a part the log already shows is not asked for again, so a session launched by an earlier kharos is asked only for what is missing.
- The collection is bounded: kharos stops asking when a request brings no turn within `watch.unmarked_end_min`, when the turn of the end mark does not close within it, when a request could not be sent three times, when the report has more than 100 parts, or when two requests beyond one per part still left a part missing; an answer that repeats only the end mark counts as one without its part.
  A turn that a request opened and that stays open is read by the usual rules (`running`, then `silent`), and the end waits for that turn to close.
  The session then ends with the reason in its event, in the follower's end report (`Final report: incomplete in the log (...)`) and in `/kharos:result`, which names the missing parts.
- The deadline does not stop the collection, and a session you closed or the service archived is not asked.
- The footer no longer asks the session to send its report before the end mark: it says that kharos asks for each part after it, and what an answer looks like.
  The question kharos sends when a turn closes without the end mark asks only for the `KHAROS-DONE` line.
- `/kharos:result` shows the report of the session's current end: a message from a person starts new work, whose end mark gets a collection of its own.
  It no longer suggests asking for a part again by hand.

### Fixes

- A permission prompt for a path outside the working directories (a write through a symlink that leaves the repository, for example) now says so: its category is `outside_directories`, no longer `unknown` with "a reason kharos cannot tell".
- A permission notice that has waited less than a minute says `with no answer for less than 1 min`, not `0 min`.
- `/kharos:close` now closes what was left open in the outputs.
  Every session closed, and every queued launch cancelled, raises one `session.closed` (`progress`), delivered at once.
  The firstmate adapter turns it into `resolved [key=kharos-<id>]` when that key is still open in the status file (a notice, `failed`, `ended_unmarked`, or a dedicated session that finished without its session sheet); before, the `blocked` line stayed open for good.
- A message sent to a session that ended now follows it again.
  `kharos send` and `/kharos:send` used to set it back to `running` with nobody reading, so its reply never reached the log or the outputs, and it held its `watch.max_open` slot until someone ran `kharos follow <id> --detach`; a follower started before the send stopped at once, since the session still read as ended.
  The send now starts a follower process when no follower reads the session, and says that the session holds its slot again until it ends.
  Until a read shows the message in the log, the end the log still shows is not read as the end again, so that follower does not stop on the old `KHAROS-DONE`; after 5 minutes without the message, the end stands, with a reason that says so.
- The README now says to put any push, branch or pull request in the launch instruction: the same step sent mid-run with `/kharos:send` is often refused by the auto mode classifier, as a change to the rules of the launch.
- A queued launch now fires by itself when a slot frees.
  Its fire used to stop after creating the routine, with `not fired (no RemoteTrigger call)`: the `run` was asked for only in the answer to the `create`, which the fire's model takes for data.
  Each step is now a headless Claude Code of its own, whose user message names the one call: the `create`, then the `run`, in the same try.
- A queued fire that does not go through now says why: the error, the auto mode classifier's refusal, a call Claude Code denied, or what the model answered instead of the call.
  Each line of `logs/dispatch.log` now starts with its time.
- A queued fire that does not go through is now tried again 10 minutes later by itself.
  The dispatcher used to end after a failed fire, and only a later hook or command started it again, so a launch could stay queued with nobody told when no Claude Code ran on the machine.
  The dispatcher now stays running for the retries of the fires it tried, reads the registry every 30 seconds while it waits, and ends once nothing is left to fire or to try again.
  A retry whose time comes while every slot is taken waits for a free slot in the same dispatcher, and `kharos list` then says it is tried again when a slot frees.
- A launch whose fire failed no longer holds up the queued launches behind it: the dispatcher goes on with the next one that fits in a free slot.
- The first fire that does not go through now sends `session.not_fired` at once, with the reason and the retry time, instead of only after the third; `session.back` follows when a later try goes through.
- `kharos list`, `logs/dispatch.log` and `session.not_fired` now include the end of what `claude -p` printed when it failed, and `kharos list` says which try it was and when the next one comes; `kharos show <id>` keeps the last failure after the launch opens.

## 0.3.1

No command or configuration changes.

- Many open sessions now use much less memory: the followers of one Claude account (`CLAUDE_CONFIG_DIR`) that are due at about the same time share one reader `claude -p`, up to 20 sessions per process, instead of starting one each (`docs/follow.md`).
- Each session is read as often as before; a read may come up to 5 seconds sooner to share a process, and a failed read affects only its own session.
- `reader_cost_usd` is now each follower's share of the shared reads.
- A follower started by an earlier kharos keeps reading on its own.

## 0.3.0

### Upgrading from 0.2.0

- The watcher is gone: stop any session that runs `/loop 10m /kharos:watch`, and change scripts that use a [removed command](#removed-commands).
- The permission hook script is now version 5, with the same decisions as before.
  Each launch with unblock all writes it to its side branch.
  A branch that has an older copy from an earlier kharos keeps it until its maintainers change or remove its files, and `/kharos:doctor` reports it as outdated.
- A configuration that still sets `watch.interval_min` loads, and the next write drops it.
- The permission mode `auto-unblock` is now named `unblock-all`, and the old name is still read.
  A profile that stored a [removed mode](#removed-commands) reads as `as-is`.

### Removed commands

| Stop using | Use instead |
|---|---|
| `/kharos:watch`, `kharos due`, `kharos pass-end`, `watch.interval_min` | Nothing to run: each launch has its own follower |
| `/kharos:follow` | Nothing to run: a Stop hook follows any open session nobody follows; from a shell, `kharos follow <id> --detach` |
| `/kharos:list --refresh` | `/kharos:list` (followers keep it fresh) |
| `kharos log --cached` | `kharos log <id> [lines]` in a shell |
| `/kharos:permissions` with `default`, `standard`, `hook`, `preflight`, `unblock` or `account-mode`; `kharos permissions show`, `diff`, `write`, `hook`, `unblock`, `auto`, `account-mode`, `preflight <folder>` | `/kharos:permissions [on\|off\|state]`; each launch runs its own preflight |
| Setup permission modes `standard`, `hook`, `standard+hook`, `auto-preflight`, `unblock` | `as-is` or `unblock-all` |
| `kharos setup --account-mode`, `--account-expect` | `/kharos:permissions` |
| `kharos setup --model`, `--deadline` | `/kharos:run --model`, `--deadline`, or the configuration file |
| `kharos setup --tools`, `--connectors`, `--no-connectors`, `--default`, `--json`; `kharos doctor --json`; `kharos env-wait` | No replacement |

### Permissions

- `/kharos:permissions` is unblock all: one list of everything kharos can free for a Claude account and one confirmation; `off` takes back what it turned on, `state` shows where it stands.
  `/kharos:setup` offers it as the `unblock-all` mode (`docs/permissions.md`).
- Unblock all also works for an account whose organization has no managed settings, once you state that in the confirmation (`--no-org-settings`).
- kharos no longer changes a repository's own `.claude/settings.json`: what unblock all needs goes to a side branch of each launch.
- `kharos permissions approvals --all` also lists denials of prompts whose log line has the reason instead of the command.

### Commands

- The slash commands are `setup`, `doctor`, `run`, `list`, `log`, `send`, `result`, `close` and `permissions`.
  Each CLI command now refuses a flag it does not read.
- `/kharos:run --revision <branch>` starts one launch on another branch or tag than the profile's.
- `/kharos:close <id> --ask-stop` asks the session to stop before releasing it.
- A session closed while it still runs is `closing` and keeps its slot until it ends or its deadline passes; `kharos close <id> --stopped` frees it at once.
- `kharos log <id> [lines] [--full]` prints a session's stored events from a shell, with no model.
- `kharos health` and the line at the start of a Claude Code session check only that each open session has a live follower.

### Follow and end detection

- A turn that closes without `KHAROS-DONE` and stays quiet for 5 minutes, with no background task left that could wake it, gets one message asking the session whether it finished (`session.end_asked`).
  With no end mark in reply, it is closed at its deadline (`session.deadline_closed`).
- New event `session.pr_opened`, with the pull request's URL.
- The deadline counts from the moment the cloud session opened, and `session.overdue` is raised once.
- A `run` refused by the auto mode classifier goes back to "routine created", so `/kharos:run --resume` fires it with no re-arm.
- `/kharos:setup` no longer moves an account's files while a follower reads an open session from the shared ones.

### Reports

- Sessions are asked to send the final report in numbered `KHAROS-PART` messages, and `/kharos:result` puts them together and names the missing or cut ones.
- `/kharos:result` calls the last message cut only when it is, and `kharos show` names the last message and its time.

## 0.2.0

### Upgrading from 0.1.0

- With a `CLAUDE_CONFIG_DIR` other than `~/.claude`, run `/kharos:setup` again: that account now has its own kharos files, and setup moves its profiles and sessions into them.
- `watch.max_open` is 10 by default (5 before).
- The permission hook script is now version 3: a repository that has the hook gets it with `/kharos:permissions hook`, once you approve, commit and push the diff.

### Setup

- `/kharos:setup` is one guided flow, once per Claude account: everything a launch needs in order, each with its state and the one action that fixes it, then a short summary with the next action (`docs/setup.md`).
- The cloud environment is picked by name, with no `env_...` id to paste; when none fits, an assisted path prepares what to paste into a new one.
- Each Claude account has its own files, and profiles record which account wrote them.
- Setup asks the permission mode and `watch.max_open` once, and offers to start the account's sessions in auto mode, so headless launches need no extra flag.
- `/kharos:doctor` shows only what you can act on (`--verbose` for the rest), and warns when no environment is known to fit a repository or its setup script changed.

### Permissions

- A permission preflight before each launch lists the prompts the session is likely to hit, each with a narrow rule and the command that adds it (`docs/permissions.md`).
- The permission hook accepts prefix rules, such as `Bash(git push:*)`.
- Opt-in, off by default: automatic preflight writes those rules to a side branch of each launch, and the unblock preset allows every prompt in cloud sessions.
- The confirmation to mirror the organization's ask rules is asked again only when its managed settings change.
- A permission alert says why the prompt asks, in a fixed category; only the tool name and the category leave the machine.

### Follow and continuity

- `/kharos:run` now follows each session with a background agent that reports when it asks, waits on a permission prompt or ends; the watcher is optional (`docs/follow.md`).
- `/kharos:follow` picks open sessions up again, and a Stop hook starts a follower process for any open session nobody follows.
- Headless launches (`claude -p`) stay followed by a process of their own; `kharos follow <id>` does the same from a shell.
- Alerts nobody acknowledged are sent again when a follower restarts, and `/kharos:list` and `/kharos:doctor` flag a stuck or stopped follower.

### Launch

- `/kharos:run --queue` queues a launch that finds every `watch.max_open` slot taken, and kharos fires it when a slot frees.
- `/kharos:run --no-push` leaves out the request to push work in progress every 30 minutes.
- `kharos log <id> [lines] --cached` prints the stored log lines from a shell, with no model.
- `/kharos <action>` is a short form of `/kharos:<action>`; `/kharos` alone lists the actions.

### Fixes

- A `KHAROS-QUESTION` or `KHAROS-DONE` is no longer hidden when a repository's Stop hook or a background task notification comes right after it.
- A permission prompt the hook answers right away no longer raises an alert.
- `kharos list` keeps each session's title while a notice is open.
- `/kharos:result` names the repository in its fetch command, offers `claude --teleport` only when there is a branch or a pull request, and says when the last message was cut.

## 0.1.0

The first version published to npm.

- `/kharos:setup` writes a launch profile for a repository, and `/kharos:doctor` checks what a launch depends on, with the fix for each gap (`docs/setup.md`).
- `/kharos:run` launches one cloud session through the `RemoteTrigger` tool and records it; a second `run` of the same launch is refused, and a lost answer is recovered by reading.
- Launched sessions are followed with `/kharos:list`, `/kharos:log` and `/kharos:close`; `/kharos:send` sends a message into a running session, and `/kharos:result` shows its end mark, pull request and branch.
- The watcher (`/loop 10m /kharos:watch`) classifies each session from its log and tells apart a closed turn from the end; `kharos health` reports a watcher that stopped (`docs/watcher.md`).
- Events go to desktop notifications, a JSON-lines file, Slack, any command, or firstmate (`docs/outputs.md`).
- `/kharos:permissions` shows the permission rules a repository gives its cloud sessions and writes a profile of narrow allow rules after you approve the diff; a session waiting at a permission prompt raises a notice (`docs/permissions.md`).
- An opt-in permission hook, off by default, answers prompts in cloud sessions with your own allow patterns; broad patterns are accepted only with `--broad` and are marked.
- A logo and brand kit (`assets/brand/`).
- The `kharos` command from `npm install -g kharos`.
