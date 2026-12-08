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
- With accounts declared ([setup.md](setup.md#several-accounts-on-one-machine)), the hooks after a call and at each turn end also deliver the events of the other declared accounts, each with that account's own configuration and files, after those of the account in use.
- Inside a hook, delivery has a time budget well inside the hook timeout (20 s after a call, 10 s after a failed call, 5 s at a turn end), which the other accounts share after the account in use: each output is cut short at the end of the budget, and the outputs left over wait for the next delivery, without counting a failed try.
- While the configuration cannot be read, every event stays queued and the delivery report names the error.
- No program kharos starts (a `command`, the notifier, the firstmate ledger script) receives the plugin's options (`CLAUDE_PLUGIN_OPTION_*`) in its environment.

## Slack

The webhook URL never goes in the configuration file.
By default the `slack` output reads the plugin's `slack_webhook` option, which Claude Code keeps in the system keychain (set it with `/plugin` or `claude plugin configure kharos`).
That option reaches hooks only, so a Slack message goes out from the hook that saw the change; a delivery outside a hook leaves it for the next hook, without counting a failed try.
So with the default option, a Slack message needs a Claude Code session with kharos loaded: a follower process running with no Claude Code open sends the desktop notification, the `file` line and the `command`, and leaves the Slack message for the next hook.
`webhook_env` can name another environment variable instead.

With accounts declared, the Slack message of another account's session goes out through the webhook of the Claude Code whose hook delivers it, the account you work in: its `slack_webhook` option, or the variable that account's `webhook_env` names, as set there.
That webhook goes to the Slack output only; nothing else of the account in use reaches the other account's outputs, and no login, token or other `CLAUDE*` or `ANTHROPIC*` variable crosses accounts.
When the account you work in has no such webhook, the message waits for a hook that has one, such as that account's own, without counting a failed try.

## The firstmate adapter

The core does not know firstmate.
The adapter writes one line per event to one status file, given at launch and never guessed:

```
/kharos:run "<instruction>" --output firstmate --status-file <home>/state/<task>.status --firstmate-home <home>
```

- The line is `{verb} [key=kharos-<session>] [at=<epoch>]: text`, appended.
- After writing, when `<home>/config/fleet-ledger` exists, it runs `<home>/bin/fm-fleet-ledger.sh appended <home>/config <status_file>`, and ignores a failure.
- It never creates the file: when the file does not exist, or is not `<home>/state/*.status`, the launch is refused.
- It writes nothing else in the home: no backlog, no inbox, no other file.
- A pull request is always written as its full `https://` URL.

| Event | `mode: shared` (default) | `mode: dedicated` |
|---|---|---|
| opened | `working` | `working` |
| queued | `note` | `note` |
| pr_opened | `note`, with the pull request | same |
| pr_hook_files | `note`: the warning, which opens no key | same |
| waiting_answer | `needs-decision [key=...]` | same |
| waiting_permission, silent, looping, usage_limit, invisible, quiet_unmarked, turn_error, provisioning_slow, unfollowed, not_fired | `blocked [key=...]` | same |
| end_asked | `note`: kharos asked the session whether it finished | same |
| back | `resolved [key=...]` | same |
| closed | `resolved [key=...]` if the file's last line with that key is still open, otherwise nothing | same |
| finished | `resolved [key=...]` if a notice was open, otherwise `note`, with the pull request | `done` with the summary, the pull request and the session sheet |
| failed, ended_unmarked | `blocked [key=...]` | `failed` |
| auto_closed | `resolved [key=...]` if a notice was open, otherwise `note`, with the pull request | `blocked [key=...]` when every pull request was merged (no end mark, so no session sheet), otherwise `failed` |

- A session that waits on you (`waiting_answer`, `waiting_permission`, `quiet_unmarked`, `turn_error`) gets its line again every `watch.remind_min` while it lasts, with the same key, so a decision a waiting session needs is asked again rather than lost; the other notices repeat every `watch.renotify_min`.
- `session.closed` comes every time you close or cancel a session ([states.md](states.md#closed-by-the-person)).
  The adapter reads the status file for it and resolves the key whatever opened it (a notice, `failed`, `ended_unmarked`, or a dedicated session that finished without its session sheet); it writes nothing when no line opened the key (a dedicated task's `failed`) or when a `resolved` line is already there.
- `shared` is for a task that has a local worker owning its status file: the adapter never writes `done` or `failed`, because a cloud session ending is not the task ending.
- `dedicated` is for a status file that exists only for the cloud session.
  Every `done` there needs the session sheet (`FIM faltou=... ;; refiz=... ;; esperei=...`), so a dedicated launch asks the session for it in the `sheet` field of `KHAROS-DONE`; without it, or with a sheet longer than 600 characters, the adapter writes `blocked [key=...]: ... finished without the session sheet`.
