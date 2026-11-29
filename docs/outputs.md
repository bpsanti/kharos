# Outputs

Events (see [states.md](states.md#events)) go to the outputs listed in the configuration, plus the outputs given to one launch.
Each output has an `events` filter: event classes (`progress`, `needs_you`, `terminal`), event names (`session.finished` or `finished`), or `*`.

```json
"outputs": [
  { "type": "notification", "events": ["needs_you", "terminal"] },
  { "type": "file", "path": "{state}/events.jsonl", "events": ["*"] },
  { "type": "slack", "events": ["needs_you", "terminal"] },
  { "type": "command", "argv": ["/usr/local/bin/my-pager", "--quiet"], "timeout_s": 10, "events": ["terminal"] }
]
```

| Type | Fields | What it does |
|---|---|---|
| `notification` | `events` | A desktop notification: `osascript` on macOS, `notify-send` on Linux |
| `file` | `path`, `events` | Appends the event as one JSON line; `{state}` is kharos's state folder, `~` is your home. `{state}/events.jsonl` is kharos's journal, which holds every event and the marks of its delivery and acknowledgement whatever the outputs are ([states.md](states.md#the-journal-delivered-and-acknowledged)), so a `file` output there adds nothing |
| `slack` | `webhook_env`, `events` | Posts the title, state, reason, pull request and link to a Slack incoming webhook; `<`, `>` and `&` are escaped, so no text can mention a channel |
| `command` | `argv`, `timeout_s`, `events` | Runs the program with no shell, the event as JSON on stdin, and a deadline (10 s by default) |
| `firstmate` | `status_file`, `home`, `mode`, `events` | The firstmate adapter, below |

Any other destination is a `command`: nothing in the plugin needs to change.

## Delivery

- Events go out right away from the hook that saw the change; what is left goes out at the next delivery, from the next hook or a follower process.
- Delivery is at least once: the event `id` lets a receiver drop a repeat.
- An output that fails is tried again on the next delivery, five times at most; after that the event is set aside and `/kharos:list` says so.
- Inside a hook, delivery has a time budget well inside the hook timeout (20 s after a call, 10 s after a failed call): each output is cut short at the end of the budget, and the outputs left over wait for the next delivery, without counting a failed try.
- While the configuration cannot be read, every event stays queued and the delivery report names the error.
- No program kharos starts (a `command`, the notifier, the firstmate ledger script) receives the plugin's options (`CLAUDE_PLUGIN_OPTION_*`) in its environment.

## Slack

The webhook URL never goes in the configuration file.
By default the `slack` output reads the plugin's `slack_webhook` option, which Claude Code keeps in the system keychain (set it with `/plugin` or `claude plugin configure kharos`).
That option reaches hooks only, so a Slack message goes out from the hook that saw the change; a delivery outside a hook leaves it for the next hook, without counting a failed try.
`webhook_env` can name another environment variable instead.

## The firstmate adapter

The core does not know firstmate.
The adapter writes one line per event to one status file, given at launch and never guessed, and the session's [remote worker record](#remote-worker-records) beside it:

```
/kharos:run "<instruction>" --output firstmate --status-file <home>/state/<task>.status --firstmate-home <home>
```

- The line is `{verb} [key=kharos-<session>] [at=<epoch>]: text`, appended.
- After writing, when `<home>/config/fleet-ledger` exists, it runs `<home>/bin/fm-fleet-ledger.sh appended <home>/config <status_file>`, and ignores a failure.
- It never creates the file: when the file does not exist, or is not `<home>/state/*.status`, the launch is refused.
- It writes nothing else in the home but the remote worker file below: no backlog, no inbox, no other file.
- A pull request is always written as its full `https://` URL.

| Event | `mode: shared` (default) | `mode: dedicated` |
|---|---|---|
| opened | `working` | `working` |
| queued | `note` | `note` |
| pr_opened | `note`, with the pull request | same |
| waiting_answer | `needs-decision [key=...]` | same |
| waiting_permission, silent, looping, usage_limit, invisible, quiet_unmarked, turn_error, provisioning_slow, unfollowed, not_fired | `blocked [key=...]` | same |
| end_asked | `note`: kharos asked the session whether it finished | same |
| back | `resolved [key=...]` | same |
| finished | `resolved [key=...]` if a notice was open, otherwise `note`, with the pull request | `done` with the summary, the pull request and the session sheet |
| failed, ended_unmarked | `blocked [key=...]` | `failed` |
| auto_closed | `resolved [key=...]` if a notice was open, otherwise `note`, with the pull request | `blocked [key=...]` when every pull request was merged (no end mark, so no session sheet), otherwise `failed` |

- A session that waits on you (`waiting_answer`, `waiting_permission`, `quiet_unmarked`, `turn_error`) gets its line again every `watch.remind_min` while it lasts, with the same key, so a decision a waiting session needs is asked again rather than lost; the other notices repeat every `watch.renotify_min`.
- `shared` is for a task that has a local worker owning its status file: the adapter never writes `done` or `failed`, because a cloud session ending is not the task ending.
- `dedicated` is for a status file that exists only for the cloud session.
  Every `done` there needs the session sheet (`FIM faltou=... ;; refiz=... ;; esperei=...`), so a dedicated launch asks the session for it in the `sheet` field of `KHAROS-DONE`; without it, or with a sheet longer than 600 characters, the adapter writes `blocked [key=...]: ... finished without the session sheet`.

### Remote worker records

At every event it handles, the adapter also appends one line to `<home>/state/<task>.remote.jsonl`, the sibling of `<task>.status`.
The format is not specific to kharos: it describes any worker that runs somewhere else for a task.

```json
{"v":1,"id":"k-0007","title":"fix the panel limit","state":"waiting_on_you","url":"https://claude.ai/code/session_...","account":"work","pr":null,"updated_at":"2026-11-25T18:44:10.000Z","source":"kharos"}
```

- The file holds one JSON object per line and is append-only.
- Each line is a full snapshot of one remote worker at one moment; the latest line of an `id` wins.
- A reader ignores unknown fields, shows an unknown `state` as written instead of guessing, and skips a malformed line.

| Field | Value | What kharos writes |
|---|---|---|
| `v` | `1` | `1` |
| `id` | string, unique within the task | the session id (`k-NNNN`) |
| `title` | string | the launch title |
| `state` | `working`, `waiting_on_you`, `done` or `failed` | by event, below |
| `url` | string or `null`: the page where a person sees the worker | the session page |
| `account` | string or `null` | the kharos account name |
| `pr` | full `https://` URL or `null` | the pull request, once known |
| `updated_at` | UTC time, ISO 8601 | the time of the event |
| `source` | free text naming the writer, informational only | `kharos` |

| Event | `state` |
|---|---|
| opened, back, end_asked, pr_opened | `working` |
| waiting_answer, waiting_permission and every other `needs_you` event | `waiting_on_you` |
| finished, auto_closed | `done` |
| failed, ended_unmarked | `failed` |
| queued | no line |
| `/kharos:close` | `failed` after failed or ended_unmarked, else `done` |

- The adapter creates the file when it is missing, only for a status file it accepts, and refuses a `.remote.jsonl` that is a link or not a regular file.
- The record and the status line are delivered and retried apart; a retry older than the last line of its session writes nothing.
- `/kharos:close` raises no event, so it writes the end line itself, with the time of the close, through the same rules: `failed` for a session whose last notice was failed or ended_unmarked, else `done`.
  It writes only for a session whose latest line is neither `done` nor `failed`, which covers an end event that was never written (its delivery gave up, or the output's `events` filter left it out); a late end event, older than the close, then writes nothing.
  An event of a closed session delivered after the close, one that is not an end, writes nothing.
  Writes from delivery and from a close go one at a time.
  When that write fails, or the configured outputs cannot be read, the close still happens and its answer says why.
