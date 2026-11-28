# Session states and events

kharos follows every open session and turns its log into a state.
The rules are code (`src/classify.ts`), not the judgment of a model: they are reproducible, tested on recorded logs, and cheap.
A follower ([follow.md](follow.md)) makes the reads; the hooks store, classify and answer with one short line, so the log text never reaches a model.

## Reads

- `kharos wait` reads a session's log every 15 to 60 seconds: the interval starts at 15 seconds, doubles while nothing new comes, and goes back to 15 seconds when new events come.
- A read is `get_run_log` for a session, or `list_runs` while the session id is unknown and every sixth read, to see whether the session was archived.
- When more than 200 events happened between two reads, the newest page does not reach the stored events; the hook asks for older pages until one reaches them, at most two.
- Each read is made by a kharos reader, the minimal headless `claude -p` that one of the followers due at that moment starts for all their reads (a read round, [follow.md](follow.md#read-rounds)).
  A reader may only read: its hook denies `create`, `run`, `update` and `create_webhook_trigger` on a kharos routine.
  Routines outside kharos pass untouched.
- A machine that sleeps loses no notice for good: the first read after it wakes classifies the current state.

## States

Times come from the log events; `now` is the clock of the machine that reads.
The rules are checked in this order, and the first that matches wins.

| State | Rule | Notice |
|---|---|---|
| `invisible` | two failed reads in a row (HTTP error, the session missing from `list_runs`, an empty log for a session that had events), or the account logged in now is not the one that launched it | yes |
| `turn_closed`, `running` | the end mark stands (one of the two rows below) and the log lacks a part of the final report, for a session that is not `closing` or archived | none: the follower asks for the next part ([below](#the-final-report-one-part-per-turn)) |
| `failed` | `KHAROS-DONE` with `failed` | yes, terminal |
| `finished` | `KHAROS-DONE` with `ok` after the last message from a person, no tool call after it in the same turn, and no `KHAROS-QUESTION` after it; turns that events woke later (an `init` with no `user`, such as pull request activity or CI, or kharos asking for a part of the final report) keep the mark once the last event is a `result` again | yes, terminal |
| `waiting_permission` | a `permission prompt` event that is still open: the calls open at that moment do not all have results, and the model has not spoken again since; when the session's branch had the permission hook at launch, seen on two reads | yes, naming the tool |
| `waiting_answer` | `KHAROS-QUESTION` in a closed turn, or `AskUserQuestion` as the last event | yes |
| `usage_limit` | a plan usage limit in the last events of the turn, in text the service writes (an error `result`, an environment or system line), seen on two reads | yes |
| `failed` | an environment error (setup or clone) in the current turn before the first `init` | yes, terminal |
| `turn_closed` | the last event is a `result` with `is_error=true` | `turn_error`, a warning: a message can wake the session again |
| `turn_closed` | the last event is a `result` with no mark, quiet for `unmarked_end_min` (5), and no background task left that could wake it (below); checked before the deadline | none at first: the follower asks the session once whether it finished (below); `quiet_unmarked` when no end mark came, after `unmarked_end_min` more, or at once past the deadline, where nothing is asked |
| `overdue` | running for longer than the launch's deadline (`--deadline`, or the profile's `deadline_min`), counted from the open of the cloud session; raised once per session and repeated while it stays open, unless a check below it has a notice to raise, which replaces it; once it closes, a session a message reopens past its deadline is read by the checks below it (looping, silent, `quiet_unmarked`) | yes |
| `looping` | `loop_failures` calls in a row failed with the same tool and the same error (numbers, paths and ids removed), seen on two reads | yes |
| `provisioning` | no `init` line yet, when the stored events reach the start of the session | after `provision_min` |
| `silent` | an open turn with no new event for `silence_min` | at `silence_min`, again at `silence_severe_min` |
| `turn_closed` | the last event is a `result` with no mark | `quiet_unmarked`, a warning, after `quiet_end_min` (40) while a background task the session started may still wake it; with none, the question above |
| `running` | anything else | no |

A session archived in `list_runs` without an end mark becomes `ended_unmarked`, terminal, at its next log read: an end mark that read brings still makes it `finished` or `failed`; a session a message reopened after its end is not, until that message shows in its log (below).

A session that wrote `KHAROS-DONE` ends on the read that brings the last part of its final report, or the reason kharos stopped asking for it: `finished` and `failed` are terminal, so the session holds no `watch.max_open` slot from that read on and its follower stops, with nobody running `/kharos:close`.
A `closing` session is not asked for its report, and is closed on the read that brings the mark.

### The final report, one part per turn

The log keeps about 2000 characters of each message, and shows `[thinking]` in place of what a session thought.
So kharos collects the final report after the end mark, one part per turn, since the last message of a turn is visible text:

- Once the end mark stands and the last event is the `result` of a closed turn, the follower that holds the session's lease sends one message, as with `/kharos:send`: `kharos: send part <i>/<n> of your final report now. Answer with a single message that starts with the line KHAROS-PART <i>/<n> and holds that part: at most 1500 characters of plain text, nothing else, and no tool call after it.`
  While the log has no part yet, the message asks for part 1 and for `<n>`, how many parts the report has.
- The request is no message from a person: the end mark before it stands, and so does the session's result.
- It is recorded before it is sent, with the closed turn it follows, so it goes once per turn; a send that fails is sent again on the next read, three times at most.
- The read that brings a part sends the request for the next part the log lacks, so each part costs one turn of the session and one or two reads; a part the log already shows is never asked for again.
- Meanwhile the session is `turn_closed`, or `running` while it answers, raises no notice, and keeps its slot; `/kharos:list` shows it as `collecting report`, and `kharos show` and `/kharos:result` say which part kharos asked for.
  A read with no follower holds the end the same way and leaves the request to the next follower.
- The deadline does not stop it, and it raises no `overdue`: the work is over.
- The report belongs to the end mark of the work it describes: after a message from a person, the next end mark gets a collection of its own.

kharos stops asking, and the session ends with a `reason` that says the report is incomplete and why, when:

- a request brought no turn for `unmarked_end_min` (5);
- the turn of the end mark did not close for `unmarked_end_min` (5);
- a request could not be sent three times;
- the report has more than 100 parts;
- the requests sent since the last message from a person reach one per part and two more, with a part still missing (an answer that came without its part, or with only the end mark again).

A turn that a request opened and that stays open is read by the usual rules, `running` and then `silent`, and the end waits for that turn to close; kharos then asks again, within the same count.

`/kharos:result` then names the missing parts with that reason, and the follower's end report carries it as `Final report: incomplete in the log (...)`.
A part the log cut, because the session wrote more than it keeps, is shown as cut and is not asked for again.

### Closed once its pull requests ended

A session that opened a pull request (`session.pr_opened`) is closed by its follower, with `session.auto_closed` (`terminal`), when all of these hold on a read:

- every pull request it opened is merged or closed on GitHub;
- it sits idle: the state is `turn_closed`, the last event is a `result`, so no call is open, and no background task it started can still wake it (below);
- it has been quiet for `unmarked_end_min` (5), so a turn that the merge itself woke shows on a read first, and no question whether it finished went to it in the last `unmarked_end_min`.

Then the follower closes it instead of asking it whether it finished.
It asks GitHub through the person's own `gh` (`gh pr view <url> --json state`), only while the conditions above hold, and keeps each answer on the session for 5 minutes; a merge is final and never asked again.
A `gh` that fails closes nothing and is asked again only after those 5 minutes, not on every read, and a read that lands while `gh` answers and shows new events keeps the session open.
A session the person closed already (`closing`) is closed the same way, with no event, as its other ends are.
The session is never stopped: kharos only stops following it, and the cloud session stays as it is.

A background task may still wake the session while the log shows it started and not its end:

- It started when a call's result names it: `Command running in background with ID: <id>`, `Command was moved to the background with ID: <id>`, `Monitor started (task <id>, expires in <n>m ...)`, or `Async agent launched ... agentId: <id>`.
  A foreground agent returns its report inside the turn, so it wakes nothing.
- It ended when a `user` event `<task-notification>` names it with a `<status>` (`completed`, `failed`, `killed`), or says that the Monitor expired; a Monitor past the time its start gave has ended too.
- It ended too when the session learned it itself: a `tool_result` of a wait on its output names it as `<task_id>ID</task_id>` with a final `<status>` (`completed`, `failed`, `killed`; `running` leaves it open), or a stop that worked says `Successfully stopped task: ID` or `Successfully killed shell: ID`.
- A start whose result names no task cannot be matched with its end, so it counts while its turn lasts.

The question whether it finished:

- is one message, sent by the follower that holds the session's lease, as with `/kharos:send`: `kharos: your turn closed without the end mark. If you have finished, send the KHAROS-DONE line as your last message. If not, go on with your work.`
- is recorded before it is sent, with the closed turn it is about, so it goes once; a send that fails is kept with its reason, and `session.end_asked` (`progress`) says it was sent or why not;
- is sent once per quiet period: about a turn the question itself started only when the session worked in it;
- is never sent past the deadline, which would wake a session whose time is up, nor to a session the person closed, which is read only to free its slot;
- ends the session only through its answer: `KHAROS-DONE` is the end mark, after which kharos collects the final report ([above](#the-final-report-one-part-per-turn)), work is `running`, and an answer with neither, or none within `unmarked_end_min`, leaves the turn closed with `quiet_unmarked`, holding its slot;
- leaves such a session to its deadline, when it is closed with `session.deadline_closed` (`terminal`), which carries its last message, on a read after the one that raised the warning, so the warning goes out first.

A message sent after the end (`/kharos:send` to a `finished`, `failed` or `ended_unmarked` session that is not closed):

- runs the session again: its state is `running`, and it holds a `watch.max_open` slot until it ends again, even when that puts the count over the cap, since it runs in the cloud whatever kharos counts; a queued launch waits for that end;
- starts a follower process when no follower reads the session, since the last one stopped at the end; the reply then reaches the log and the outputs, and the next end raises its event and frees the slot;
- is not in the log at once: until a read shows a message from a person newer than the ones stored at the send, the end or the closed turn the log still shows, and an archive that `list_runs` still reports, are from before the message, so the session stays `running`, with no question whether it finished;
- leaves the end the log shows standing after 5 minutes when the message never appears, with a reason that says so.

## Why these numbers

- A command in the foreground can run up to 10 minutes; gaps of almost 10 minutes with no event are normal, so `silence_min` is 15.
- A closed turn is not a sure end, not even one that ended with an error result: a session closed its turn, stayed quiet for over 10 minutes, and woke up by itself when a background command finished.
  A command moved to the background can run up to 30 minutes more, hence `quiet_end_min` of 40 while a task the session started has not ended, and that notice is a warning, never an end.
  Only the tasks that have not ended count: a session that ran a build in the background, was woken by its end, and then closed its last turn has nothing left to wake it.
  On recorded logs of many sessions, every closed turn that later woke by itself still had a task with no notice of its end, and every turn that closed with none was the session's end.
  So a turn with nothing left to wake it is asked about after `unmarked_end_min`: only the session knows whether it finished, and its answer, the end mark or more work, settles it.
- Repeated calls of the same script are normal (waiting for CI, for example); only the same error in a row counts as a loop.
- The end is said by the session itself, with a mark it sends as its own last message: the condensed log cuts each event at about a thousand characters, so a mark at the end of a long message would be lost.
- The marks in the prompt (the footer) do not count: only `assistant` and `result` events after the last `user` event are read.
- The final report is asked for one part per turn because of what recorded logs of many sessions show.
  Those sessions were asked to send the report by themselves before the end mark, each part a message of its own with a call that does nothing after it.
  Where almost every part should be, the log has `assistant: [thinking]` followed at once by the call: the session wrote the part while it thought, and the log never shows that.
  The log does keep a visible message that follows a thinking step, before a call or at the end of a turn, so nothing was lost between the service and kharos.
  Every part the same sessions sent as the only message of a turn, when asked, showed in the log.
  The cap of 100 parts and the two spare requests bound what a session can make kharos ask for; `unmarked_end_min` is the same wait as for the question whether it finished.
- `last_event_at` of `list_runs`, `worker_status` and the routine's `last_run` are not used as signs of life or of an end: each was seen to lag or to report the end of a turn as the end of the run.

- A permission request shows in the log as `permission prompt <Tool>: {...}`.
  A message sent while it is open shows as a `user` event but stays queued behind it, so it does not count as an answer; neither does the result of another call made in parallel.
  The `worker_status` of `list_runs` was only seen as `running` or `idle`, never with a value for a pending prompt, so the log event is the only sign kharos reads.
  Why a cloud session prompts at all, and how to change it: [permissions.md](permissions.md).
- A prompt that the opt-in permission hook answers shows the same `permission prompt` line, followed by its refusal, which starts with `Refused by the kharos permission hook`, or by the call's result once the call ends.
  A read can land between the two lines, so when the session's branch had the hook at launch, a prompt counts only when the next read of the newest page still finds that same prompt open; without the hook it counts on the first read.
  The follower reads such a session again on its next read.
  The log has no line for the hook's answer, so an allowed call that is still running at that next read raises the notice too.
  When the session's branch had the hook at launch, kharos puts each such line through the hook's own decision code with the branch's rules, and logs the decision with the rule that matched, never the command ([permissions.md](permissions.md#the-log-of-the-hooks-decisions)).

If the cloud environment raises the Bash timeout, raise `silence_min` with it.

## Events

An event is a one-line JSON object, `kharos.event.v1`:

```json
{"schema":"kharos.event.v1","id":"k-0007:waiting_permission:1795632264","event":"session.waiting_permission",
 "class":"needs_you","session":"k-0007","title":"fix the panel limit","state":"waiting_permission",
 "previous_state":"running","since":"2026-11-25T18:40:00Z","at":"2026-11-25T18:44:10Z",
 "url":"https://claude.ai/code/session_...","repo":"owner/repo","pr":null,"branch":null,
 "reason":"permission request for Bash (an ask rule of the organization) with no answer for 4 min","open_notice":null,
 "permission":{"tool":"Bash","category":"org_ask_rule"}}
```

- `class` is `progress` (`session.opened`, `session.back`, `session.queued`, `session.pr_opened`), `needs_you` (every warning), or `terminal` (`session.finished`, `session.failed`, `session.ended_unmarked`, `session.deadline_closed`, `session.auto_closed`); `session.end_asked` (`progress`) says kharos asked a session whose turn closed without the end mark whether it finished.
- `session.queued` (`progress`) says a launch made with `--queue` waits for a slot; `session.not_fired` (`needs_you`) says kharos did not fire a queued launch by itself (another account is logged in, a refusal, or fires that did not go through) and the person decides; it also comes at the first fire that does not go through, with when it is tried again, and a `session.back` follows when a later try goes through.
- `session.pr_opened` (`progress`) says the session opened a pull request, with its URL in `pr`, as soon as a read shows the result of the call that created it (`gh pr create`, or a GitHub tool that creates one); once per pull request.
- `session.auto_closed` (`terminal`) says kharos closed an idle session once every pull request it opened was merged or closed ([above](#closed-once-its-pull-requests-ended)); `pr` is the last one it opened, `pr_state` is `merged` when all of them were merged and `closed` otherwise, and `reason` names each pull request with how it ended.
- `session.unfollowed` (`needs_you`) comes from a follower process that stops because reads keep failing: nobody reads the session until a follower starts again.
- `reason` is a fixed text written by the classifier; it never copies the log, except the name of the tool a permission prompt is for, with the fixed text of its category.
  Only `session.waiting_answer` carries `question`, and only `session.finished` carries `summary`, both cleaned of control characters and cut.
  The `reason` of `session.finished` and `session.failed` says when kharos collected the final report, or that it is incomplete in the log and why, with part numbers and a time only.
  The pull request URLs in the reason of `session.auto_closed` are the ones `session.pr_opened` carried, which only match `https://github.com/<owner>/<repo>/pull/<n>`.
- Only `session.waiting_permission` carries `permission`: the name of the tool the prompt is for, and a fixed `category` of why it asks ([permissions.md](permissions.md#why-a-prompt-asks)).
  The tool's input (the command, the file, the URL, the query) is never copied into an event; the person reads it on the session's page.
- `url` is the direct link to the session, `https://claude.ai/code/session_<id>`.
- An event is emitted when a notice opens, again every `renotify_min` while it lasts, and `session.back` once when the session returns to normal.
  A permission prompt that a different one replaces is reported again as soon as it counts (at once without the permission hook); the same prompt is not reported again before `renotify_min`.
- Delivery is at least once; `id` lets a receiver drop a repeat.

### The journal: delivered and acknowledged

`events.jsonl` in the state folder is kharos's journal: every event is written there when it is queued, whatever the outputs are, and later lines mark what became of it, `kharos.mark.v1`:

```json
{"schema":"kharos.mark.v1","mark":"delivered","event":"k-0007:waiting_permission:1795632264","session":"k-0007","at":"2026-11-25T18:44:11Z","outputs":["config:0:notification"],"gave_up":[]}
{"schema":"kharos.mark.v1","mark":"acknowledged","event":"k-0007:waiting_permission:1795632264","session":"k-0007","at":"2026-11-25T18:44:12Z","by":"agent"}
```

- `delivered`: every output the event was meant for got it, or was given up on after five tries (`gave_up`).
- `acknowledged`: a follower handed the alert on, to your session in a follower agent's report (`by: "agent"`), or to the log of a follower process (`by: "shell"`).
- An alert is a `needs_you` or `terminal` event, except `session.unfollowed`.
  Until a follower acknowledges it, it stays on the session in the registry (the last 20), so a follower that starts again sends it first, even when the notice has cleared since: a prompt answered or a silence that ended while nobody followed still reaches the person, once, with its time and reason, in the next report.
- A follower process also delivers, when it starts, what a follower that stopped left in the queue.
- A reader of the journal tells lines apart by `schema`; a `file` output on the journal's own path writes nothing more, since the journal has every event already.
