# Calling kharos from a script

How to launch, follow and read cloud sessions from a shell script, cron, or an orchestrator.
Set the repository up first, interactively, with the [quickstart](../README.md#quickstart).

## Install the command

The plugin runs `kharos` by itself.
For your own shell, install it from npm:

```sh
npm install -g kharos
kharos help
```

When the kharos plugin is installed too, the npm command hands every command over to the plugin's copy, so only one version runs.
The plugin's launcher takes the place of the npm command's process, so the arguments, environment, standard input, signals and exit code are the command's own.
It looks for the plugin where Claude Code records it (`installed_plugins.json` in the `CLAUDE_CONFIG_DIR` it runs with, `~/.claude` by default), and uses the newest kharos install listed there.
Without the plugin, or when the plugin's copy is missing, unreadable or not kharos, the npm copy runs itself and says nothing.
It sets `KHAROS_DEFERRED=1` for the plugin's copy, which then never hands over again and removes the variable before it starts anything.
`KHAROS_NO_DEFER=1` keeps the npm copy for a command, for debugging.
`kharos doctor` warns when the two copies are on different versions, with the update command of the older one.

It reads the same files as the plugin, for the Claude account of the `CLAUDE_CONFIG_DIR` it runs with ([files](commands.md#files)).

## Launch

Only a Claude Code session has the `RemoteTrigger` tool, so a script launches through a headless one:

```sh
claude -p --permission-mode auto '/kharos:run "Fix the failing test in src/a.ts and open a pull request."' < /dev/null
```

- `--permission-mode auto` lets Claude Code's classifier review the launch; `--allowedTools` does not give that approval ([launch approval](setup.md#launch-approval)).
  It is not needed when the account starts its sessions in auto mode.
- `< /dev/null` is needed when nothing is piped in, or `claude -p` waits for input before it starts.
- The launch prints the session id, such as `k-0001`, and `claude -p` ends.
  kharos follows the session with a process of its own, `kharos follow <id>` ([headless launches](follow.md#headless-launches)).

With [several accounts declared](setup.md#several-accounts-on-one-machine), add `--account <name>` to the `/kharos:run`.
When that is not the account the script runs with, the launch is fired by the one Bash command `kharos fire <id>`, which the same auto mode reviews.

Each launch spends plan usage, and kharos never fires one twice: when an answer is lost, `/kharos:run --resume <id>` reads instead of firing again ([when an answer is lost](launch.md#when-an-answer-is-lost)).

## Follow

Choose how the script learns of a change:

| The script | Use |
|---|---|
| waits for the end | `kharos follow <id>`: one JSON line per change, until the session ends. It exits with 0 when the session ends or is closed, and 1 when reads kept failing |
| waits for the next change | `kharos wait <id>`: one JSON line, after up to 9 minutes; pass its `key` back with `--since` |
| goes on and is told | an output: a JSON-lines file, a desktop notification, or any command; Slack too, which with the default webhook option goes out only from a Claude Code session ([outputs.md](outputs.md#slack)) |
| checks from cron or launchd | `kharos health`: exits with 1 when an open session has no live follower |

`kharos follow <id> --detach` starts the loop as a process of its own.
The reads of `kharos follow` and `kharos wait` go through a small headless `claude -p` on Haiku, a fraction of a cent each ([what following costs](follow.md#what-following-costs)), because only a model can call the tool that reads a cloud session.

## Answer and read

| To | Use |
|---|---|
| send a message or an answer | `printf '%s' 'the answer' \| kharos send <id>` |
| see a session, or the open ones | `kharos show <id>`, `kharos list`; `kharos list --json` prints the same list as data |
| read its events | `kharos log <id> [lines] --full` |
| read its result | `kharos result <id>` |
| end it for kharos | `kharos close <id>`, or with `--ask-stop` to ask the session to stop first |
| see what the permission hook allowed | `kharos permissions approvals` |
| see or take back the wide rules you confirmed or declined | `kharos permissions rules`, `kharos permissions rules revoke <rule> --repo owner/name` |

`kharos send` delivers the message with the official `claude -p --cloud`.
A permission prompt is answered on the session page, never from a script.

`kharos list`, `kharos setup`, `kharos doctor` and `kharos show` color their text only when it goes to a terminal, and never when `NO_COLOR` is set; in a pipe, a file or a Claude Code session the text is the same, with no escape codes.
Their lines wrap at 98 columns, so they stay whole in a 100-column terminal, with Claude Code's indent of two; a word of kharos's own text longer than the line, such as a link, is never cut and runs past it, while text from the session in `show` is cut across lines when one run of characters is longer than the line.
`kharos list --json` and `kharos setup ... --json` print what the text is drawn from, for a program that draws it itself: the sessions in their groups, the slots, the followers and what is wrong; the steps of the setup, the one that waits on the person, and the lines after the list as printed.

## firstmate

`kharos prepare` takes `--output firstmate --status-file <file> --firstmate-home <home>` for the firstmate adapter ([outputs.md](outputs.md#the-firstmate-adapter)); `/kharos:run` takes the same.
`kharos prepare` only prepares: the launch needs the two `RemoteTrigger` calls of a Claude Code session ([launch.md](launch.md#the-steps)), or `kharos fire <id>` when it is for another declared account than the one in use.
