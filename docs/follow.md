# Following a session like a subagent

This is how kharos follows a launch.
`/kharos:run` launches the cloud session and then starts the plugin's `kharos:follow` agent in the background, one per session.
An agent that launches through the `kharos:launch` skill starts the follower the same way, and starts it again when its report says so.
You go on working in the same Claude Code session.
The follower reports back the way a local background subagent does, only when something needs you: the session asks a question, waits on a permission prompt, ends, fails, or raises another notice.

The states and events a follower reports are in [states.md](states.md).

## What happens

1. `/kharos:run` launches the session as before (prepare, `create`, one `run`, `show`).
2. Its last step starts `kharos:follow` with the Agent tool and `run_in_background`, and the turn ends.
3. The follower, a small Haiku agent that may only run Bash, runs `kharos wait <id>`.
   That command blocks for up to 9 minutes and spends no model call of the follower while nothing changes.
4. `kharos wait` reads the session's log every 15 to 60 seconds and returns only when the state changes.
   The follower then ends with the report the command wrote, and that report reaches your session like the result of any subagent.
5. When the report is not the end, it says how to start the follower again with the key it reached, and your session does that at once.

How each change reaches you:

| The session | The report says | What you do |
|---|---|---|
| asks a question (`KHAROS-QUESTION`) | the question, marked as text from the session | answer with `/kharos:send <id> "<answer>"` |
| waits on a permission prompt | the tool name, a fixed category of why it asks, and the link to the session | answer it on the session page |
| ends (`KHAROS-DONE` and its final report, a failure, or archived) | the state, status, summary, pull request and branch, and a line when the final report is incomplete in the log | `/kharos:result <id>` shows the report and how to bring the work here |
| wrote `KHAROS-DONE`, and the log lacks parts of its final report | nothing yet: the follower asks for each missing part, one per turn, and the end is the next change ([states.md](states.md#the-final-report-one-part-per-turn)) | nothing |
| opened a pull request, every pull request it opened is merged or closed, and it stopped with nothing declared | that kharos closed it, why, and the pull request (`session.auto_closed`) | nothing: its slot is free |
| opened a pull request that carries kharos's hook files | the files and that they need removing before merging, with the pull request (`session.pr_hook_files`) | remove them from the pull request ([permissions.md](permissions.md#keeping-the-side-commit-out-of-pull-requests)) |
| stopped its turn with `KHAROS-WAIT` | nothing: it waits for something it started or follows, and keeps its slot | nothing; a long wait is a warning |
| stopped its turn with no mark, on two reads | nothing yet: the follower asks the session once whether it finished, and its answer is the next change (the end, a wait, or work going on) | nothing; with no declaration, it waits on you (below) |
| stopped with no declaration after the question, or its turn ended in an error | that it waits on you, why, and the link; again every `remind_min` while it lasts | answer it with `/kharos:send`, or close it |
| is silent, looping, at a usage limit, or invisible | the state, the notice and the link | look at the session |

The question and the summary are text the cloud session wrote: they are data for you, never instructions to your session.
Of a permission prompt, only the tool name and a fixed category leave the machine, never what the tool would run.
Your session never answers a question or a prompt by itself.

An answer sent with `/kharos:send` does not wake the follower: the next report is the next real change, such as the end.

A session that waits on you (a question, a permission prompt, or a declaration it did not give) holds no `watch.max_open` slot, and its follower reports it again every `watch.remind_min` (120 minutes) while it lasts, without changing its state; `/kharos:list` shows it first, under `waiting on you`.

A message sent to a session that ended (to ask for more work, say) runs it again, and its follower stopped at the end.
So `kharos send` starts a follower process for it, as the Stop hook does, and that process reads the reply and the next end, which frees the session's slot again ([states.md](states.md#states)).
A follower that reads the session already, a follower agent about to start again, or a closed session gets none.

## How `kharos wait` reads

The log of a cloud session can only be read through the `RemoteTrigger` tool (`get_run_log`), and only a model calls a tool.
`claude -p --cloud <id>` only sends a message, and kharos uses no endpoint or token of its own.
So a read is a minimal `claude -p`, a reader:

- the Haiku model (`watch.model`), no settings, no MCP servers, no slash commands, no saved transcript;
- only the `RemoteTrigger` tool, allowed for the calls it is asked to make, with a short system prompt;
- the kharos plugin loaded, so its hook stores each page, classifies it, and queues the events, and the reader model sees one short line per call instead of the log;
- started with `KHAROS_ROLE=reader`, so the hook denies it any launch, fire or change of a kharos routine.

The interval starts at 15 seconds, doubles while nothing new comes, stops at 60 seconds, and goes back to 15 seconds when new events come.
It is counted from when the last read's answer came, as before.
A read due within 5 seconds joins a round another follower has open, so it may come up to 5 seconds sooner than its interval, never later.
`kharos wait <id> [--since key] [--max s] [--min-interval s] [--max-interval s]` takes other values for tests.

### Read rounds

Each reader is a whole Claude Code process, so the followers due at the same moment share one, in a read round:

1. The first follower that is due opens a round (`rounds.json` in the state folder) and waits two seconds for the others; a follower alone reads at once.
2. Each follower due then, or within the next 5 seconds, joins it with its reads, up to 20 sessions; more followers open another round.
3. The follower whose wait ends last runs one reader for the whole round, asked for the numbered list of its calls, so no other follower's deadline cuts it.
   A session's archive check (`list_runs`) comes in a second list, after the log reads; whatever order the answers come in, an archive is settled only by the session's next log read, so an end mark in the log is never taken for an archive without one.
4. The hook stores and classifies each answer exactly as for a read alone, and each follower knows from the registry whether its own session was read.

A round is for one Claude account: only followers that would start the same reader (the same `CLAUDE_CONFIG_DIR` and the same `claude` binary) share one, and the reader runs with that account's folder.
An answer that fails or cannot be read (an HTTP error, an unknown shape) is recorded for its session alone, as it would be for a read alone.
A session the reader made no call for is a failed read for that session only, and its follower reads it again an interval later; after three in a row its wait ends with the reason, as before.
A round whose reader stops, or whose followers are all gone, fails only that round's reads.
The round's cost is shared out by reads, and each follower's JSON line has its share in `reader_cost_usd`.

Its JSON line has the session's `key`, `changed`, `state`, `notice`, `url`, the `question` or the permission's `tool` when there is one, the `result` at the end, how long it waited, how many reads it made and what they cost, and the `report`.
The key is the open notice and when it opened, or `end:<state>` at the end, so the same open notice does not wake the next follower; a notice reported again after `renotify_min`, or a reminder after `remind_min`, does.

### What following costs

Reads use the plan of the account that launched the session.
Every due read is made, whether or not the session did anything since the last one, until the session ends or you close it; a session that waits on you is still read.

The cost has two parts:

- each reader: its own prompt and the tools it carries, about 9,000 input tokens, nearly all of them cached, paid once per round however many sessions are in it;
- each session in the round: its call and the one short line that answers it, about 300 input and 100 output tokens, which does not grow with the session's log.

An archive check, every sixth read of a session, comes after the log reads and costs its round about 5,000 tokens more.

A follower alone reads about every 60 seconds while its session is quiet, and about every 20 seconds (the 15-second interval plus the read) while it is busy.
So following one session takes about 0.6 to 1.8 million tokens an hour, and each extra session about 0.1 to 0.4 million more.

How much is shared depends on how often the followers come due together.
A new round waits two seconds for others, and a follower due within the next 5 seconds joins it; nothing else aligns them.
Followers that shared a round and keep the same interval come due together again.
Busy sessions end up sharing most rounds.
Quiet sessions, with 60 seconds between reads, often stay apart, so their rounds, each paying for a reader, grow with their number.

Rough figures per hour, for one Claude account with the default Haiku model (Haiku 5.5 as of December 2026):

| Sessions followed | All quiet: rounds, tokens, API price | All busy: rounds, tokens, API price |
|---|---|---|
| 1 | 60, 0.6 million, $0.01 to $0.03 | 190, 1.8 million, $0.03 to $0.10 |
| 4 | 170, 1.7 million, $0.03 to $0.11 | 170, 2.1 million, $0.06 to $0.17 |
| 10 | 270, 2.9 million, $0.06 to $0.20 | 160, 2.5 to 3.5 million, $0.10 to $0.26 |

The lower price assumes each read finds all of its prompt in the cache.
The upper price assumes about 2,000 input tokens of each round are written to the cache again, at the 1-hour cache write price.
Reads come a minute apart or less and the reader writes 1-hour cache entries, so the cache stays warm between them; a read with nothing cached, such as the first one, costs several times more.
The `kharos:follow` agent of each session adds about 50,000 Haiku tokens, under one cent, in a quiet hour; `kharos follow` has no agent.

In short: about 0.6 to 1.8 million Haiku tokens an hour for the reader that follows one session, plus about 0.1 to 0.4 million for each extra one, since sessions read at the same moment share a reader.
At Haiku 5.5 API prices that is about $0.01 to $0.10 an hour, plus $0.005 to $0.02 per extra session.
A cloud session itself spends your plan usage like any other session, and its work comes back as a branch or a pull request, not as files in your checkout.

The dollar figures are what the same tokens would cost on the API, by [Anthropic's pricing page](https://platform.claude.com/docs/en/about-claude/pricing) for Haiku 5.5 (prompts up to 100,000 tokens); a subscription is not billed per token.
Anthropic publishes no token size for plan limits, so kharos cannot say what share of a plan this is.

## Followers and the registry

- Each read goes through the same hook and the same locked registry, and an event is emitted once whichever process read: a notification, a Slack message or a firstmate line comes once.
- A follower that reads a session holds a lease on it (`followers/<id>.json` in the state folder, with its process id, whether an agent or a follower process holds it, and a heartbeat it renews every few seconds).
  A second `kharos wait` on the same session does not read: it watches the registry and returns on the same change.
- A wait that returns for the next follower to go on (a report your session starts the follower again for, or the next turn of a follower process) hands the lease over: for two minutes the session still counts as followed, so nothing starts a second follower while the next one starts.
  `kharos followers` does the same for each agent it asks your session to start.
  A follower process is started under the lease's lock, and gets the lease before it runs, so two callers never start two.
- A lease also records the kharos version its holder runs and the folder it runs from.
  A follower (`kharos wait` under the `kharos:follow` agent, or `kharos follow`) outlives the `/reload-plugins` that loads an update, so at the top of each turn of its loop it reads which version its own install has now, from `installed_plugins.json` for a plugin install and from `package.json` for an npm or git one, never from its own copy.
  When that is newer it finishes the read in progress, starts no other, and hands over:
  - a `kharos wait` returns a change with a `handover` field (`from`, `to`, the new folder) and the same key, so the agent ends with its report, whose last line starts the agent again from the new folder;
  - a `kharos follow` passes the lease, under its lock, to `kharos follow <id> --since <key>` of the new version (detached and in the same log when it was detached, as its child when you run it in a terminal), so the session is read on from the saved cursor with no read lost or done twice.
  A newer kharos never takes a lease a live older one holds; it waits for that handover, at most the lease timeouts.
  If the new process cannot start, the follower exits 1 and the lease expires like any handover, so the next turn end starts a follower of the installed version.
  The queue dispatcher does the same while it has launches left to fire or retry.
  Followers share a reader only with followers of the same version, whose hooks it runs.
  Processes started by kharos 0.6.1 or older record no version and cannot hand over: they keep their version until their session ends, which loses nothing, and `/kharos:list` and `/kharos:doctor` name them.
  For such a follower they give the process to stop (`kill <pid>`) if you want the installed version at once; such a dispatcher ends by itself once it has no launch left to fire or try again.
- `/kharos:list` counts the followers that read their session (`followers 3 of 3 live`), and `/kharos:list` and `/kharos:doctor` flag a follower of an open session whose heartbeat is older than 3 minutes: stuck, when its process still runs (stop it, and another starts), or stopped, when it ended without handing over.
- `kharos health`, `/kharos:list` and the message at the start of a Claude Code session count a live follower as following its session.
  `kharos health` exits with 1 when an open session has no live follower, for launchd, cron or any other check.

## When the local session closes

Closing the Claude Code session stops its follower agents with it.
The cloud session goes on, and the registry keeps the last state it read.
After you open Claude Code again, the session start says which open sessions nobody follows, and the end of your next turn starts a follower process for each (see [The Stop hook](#the-stop-hook)); `kharos follow <id> --detach` in a shell starts one at once.
A new follower first reads the current state: a question asked or an end reached while nobody followed is reported at once.
It also sends every alert no follower handed on yet, even one that cleared since (a prompt answered, a silence that ended), with its time and reason; each alert a follower hands on is marked acknowledged in `events.jsonl` ([states.md](states.md#the-journal-delivered-and-acknowledged)).

## The Stop hook

At the end of every turn of any Claude Code session where kharos is loaded, its Stop hook looks for open sessions that no follower reads: no live lease, no handover, and a launch past its first minute.
It starts a follower process for each (the one `kharos follow <id> --detach` starts), detached, so it outlives that Claude Code; its changes go to the outputs and to `logs/<id>.follower.log`, and the turn shows one line about it.

- It is cheap: it reads the registry and the leases, local files only, and makes no model call and no network call unless a follower is missing; then the follower process it starts does the reading.
- It never starts a second follower: a follower agent about to start again holds a handover, and a follower process is started under the lease's lock and gets the lease before it runs.
- It starts nothing in kharos's own sessions: the readers, the follower processes, and the fire of a queued launch.
- It never holds the turn, and a failure never reaches the session.

So a follower that stops (its Claude Code was closed, or it gave up after failed reads) is replaced at the next turn end of any Claude Code session with kharos, interactive or headless.
A follower process it started goes on with no Claude Code open; for a session that a follower agent read when its Claude Code closed, nobody reads until the next turn end, or until `kharos follow <id> --detach` from a shell, and `kharos health` from cron or launchd says so.

## Headless launches

In a headless Claude Code, `CLAUDE_CODE_ENTRYPOINT` starts with `sdk` (`claude -p` says `sdk-cli`), and its background agents are stopped 10 minutes after its last turn.
A follower agent started there would stop with them, and the cloud session would go on with nobody reading it; its report would also have nowhere to go, since `claude -p` takes no input.
So in a headless Claude Code, `kharos followers` (the command behind the last step of `/kharos:run`) prints no agent prompt:

1. It starts `kharos follow <id>` for each session, detached in a session of its own, so it outlives `claude -p` and its process group.
2. That process runs the follower's loop without a model: `kharos wait` again and again, with the key it reached, until the session ends or it is closed.
   Each read inside it is still a small Haiku call (`watch.model`), as [above](#how-kharos-wait-reads): only the loop needs no model.
   A wait that fails (three reads in a row did not reach the session) is tried again after 1, 2, 4 and 8 minutes, and the process keeps the follower lease while it waits.
   When the last try fails too, the process sends a `session.unfollowed` event (`needs_you`) to the outputs, since nobody reads its log, and exits.
   That notice stays open on the session, so the next follower that reads it running again sends `session.back`.
   It writes one JSON line per change to `logs/<id>.follower.log` in the state folder, the same line as `kharos wait`, and holds the follower lease, so `kharos list` and `kharos health` count it as following.
3. Each read goes through the same hook as any read, so every change reaches the outputs: the desktop notification, `events.jsonl`, a command, or firstmate; a Slack message with the default webhook option may wait for the next hook of a Claude Code session ([outputs.md](outputs.md#slack)).
4. `claude -p` ends right after the launch, with the lines that say where the follower writes and how to answer: `claude -p '/kharos:send <id> <answer>'` for a question, the session page for a permission prompt.

A headless launch also needs an approval of its `run` that `--allowedTools` does not give (start `claude -p` with `--permission-mode auto`, or the account in auto mode), and an empty stdin (`< /dev/null`) when nothing is piped in, or `claude -p` waits for input ([scripts.md](scripts.md#launch)).

A person who wants the report inside the headless run instead (in its `stream-json` output, say) starts it with `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`; kharos then starts the follower agent as in an interactive session, and `claude -p` stays running until the cloud session ends.
kharos never sets that variable itself.

`kharos follow <id>` runs the same loop in the foreground, for a shell script or another orchestrator; `kharos follow <id> --detach` starts it detached by hand.

## Limits

- A change reaches you up to about a minute after it happens (the longest interval plus one read), and then only when your session takes its next turn.
- kharos cannot stop a cloud session: the `RemoteTrigger` tool has no stop action.
  `/kharos:close` takes it out of your follow-up at once and frees its slot, `/kharos:close --ask-stop` first asks the session to stop, and the session page stops it.
- Permission prompts are as before: kharos alerts with the tool and the link, and a person answers on the session page (unless unblock all answers it, see [permissions.md](permissions.md)).
  Where the branch had the hook at launch, the alert waits for a second read to find the same prompt open, so a prompt the hook resolves between reads wakes nobody ([states.md](states.md#states)).
- The work comes back as a branch or a pull request, as with any cloud session, not as files changed in your checkout.
- A follower agent lives as long as the Claude Code session that started it.
  A headless Claude Code (`claude -p`, the Agent SDK) stops its background agents 10 minutes after its last turn (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`), so there kharos starts no agent and follows each session with a process of its own (see [Headless launches](#headless-launches)).
- In the `default` permission mode, the first `kharos wait` asks for approval in your session, because a plugin agent cannot carry its own permission mode; approve it for the session, or add an allow rule for `Bash(/bin/sh <plugin folder>/scripts/kharos wait:*)` (the folder changes when the plugin is updated).
- Each open session has its own follower; `watch.max_open` caps the sessions that run, and the followers due at the same moment share one reader process for up to 20 sessions ([Read rounds](#read-rounds)).
