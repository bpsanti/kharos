# Session states and events

kharos follows every open session and turns its log into a state.
The rules are code (`src/classify.ts`), not the judgment of a model: they are reproducible, tested on recorded logs, and cheap.
A follower ([follow.md](follow.md)) makes the reads; the hooks store, classify and answer with one short line, so the log text never reaches a model.

## Reads

- `kharos wait` reads a session's log every 15 to 60 seconds: the interval starts at 15 seconds, doubles while nothing new comes, and goes back to 15 seconds when new events come.
- A read is `get_run_log` for a session, or `list_runs` while the session id is unknown and every sixth read, to see whether the session was archived or removed.
- When more than 200 events happened between two reads, the newest page does not reach the stored events; the hook asks for older pages until one reaches them, at most two.
- Each read is made by a kharos reader, the minimal headless `claude -p` that one of the followers due at that moment starts for all their reads (a read round, [follow.md](follow.md#read-rounds)).
  A reader may only read: its hook denies `create`, `run`, `update` and `create_webhook_trigger` on a kharos routine.
  Routines outside kharos pass untouched.
- A machine that sleeps loses no notice for good: the first read after it wakes classifies the current state.

## How a session ends

A session ends only on a declaration, and no rule ends it at a time.
Four parties can declare it:

| Who | How | State or step | Event |
|---|---|---|---|
| the session | its own `KHAROS-DONE` mark at a turn end (`ok` or `failed`) | `finished` or `failed` | `session.finished`, `session.failed` |
| the person | `/kharos:close` | step `closed` | `session.closed` ([below](#closed-by-the-person)) |
| GitHub | every pull request the session opened is merged or closed, and it stopped with nothing declared ([below](#closed-once-its-pull-requests-ended)) | step `closed` | `session.auto_closed` |
| the platform | the session was archived, or removed, or its environment failed before the first `init` | `ended_unmarked`, or `failed` | `session.ended_unmarked`, `session.failed` |

Time only raises notices (silent, provisioning slow, a reminder that a session waits on you), and a notice never changes whether a session ended.
"Could not read" is never an end either: failed reads make a session `invisible`, a notice.

kharos keeps three things apart:

1. **The turn**, a fact of the log: is a turn open, or did the last one stop (its last event is a `result`)?
   Lines the platform adds that neither open nor stop a turn (`code change published`, `system`, `permission_denied`) do not count as the last event.
2. **The work**, a declaration: did someone say the work is over, or that the session waits?
3. **The slot** (`watch.max_open`), a policy over the first two ([below](#the-slot)); it never decides a state.

### The work, from the marks at turn ends

A mark counts at a turn end: it is the last mark in what the session said after its last tool call, the `result` line included.
A mark said before a tool call, or in a turn whose `result` the log does not show yet, declares nothing.
A repository's Stop hook that held the turn open (`user: Stop hook feedback: ...`) marks a turn end for what the session said before it, since Claude Code runs the Stop hook only when the session ends its turn.

The work is read from the log in order:

| Event | What it does to the work |
|---|---|
| a message from a person (the prompt, or `/kharos:send`) | reopens it: nothing is declared any more, and an earlier end no longer stands |
| a turn end with `KHAROS-DONE` | ends it (`ok` or `failed`) |
| a turn end with `KHAROS-QUESTION` | asks, unless it ended |
| a turn end with `KHAROS-WAIT`, with its object, or alone as a whole message | waits, unless a question stands or it ended |
| a turn end with no mark | nothing, except that a wait was about one stop only, so it is over |
| a message from kharos (the question whether it finished, a request for a part of the final report), a task notification, a hook's feedback | nothing |

An ended session that events wake (pull request activity, CI) stays ended, whatever it says or does in those turns: only a message from a person reopens it.
A message a person sent that the log does not show yet counts as one at the end of the log ([below](#a-message-on-its-way)).

### States

Times come from the log events; `now` is the clock of the machine that reads.
The rules are checked in this order, and the first that matches wins.

| State | Rule | Notice | Holds a slot |
|---|---|---|---|
| `invisible` | two failed reads in a row (HTTP error, an empty log for a session that had events), or the account logged in now is not the one that launched it | yes | yes |
| `turn_closed`, `running` | the end mark stands and the log lacks a part of the final report, for a session that is not archived | none: the follower asks for the next part ([below](#the-final-report-one-part-per-turn)) | yes |
| `finished` | `KHAROS-DONE` with `ok` stands | yes, terminal | no |
| `failed` | `KHAROS-DONE` with `failed` stands | yes, terminal | no |
| `failed` | an environment error (setup or clone) in the current turn before the first `init` | yes, terminal | no |
| `running`, `silent` | a message the person sent is on its way ([below](#a-message-on-its-way)) | `silent` after `silence_min` from the later of its send and the last event | yes |
| `provisioning` | no `init` line yet, when the stored events reach the start of the session | after `provision_min` | yes |
| `waiting_permission` | a `permission prompt` event that is still open: the calls open at that moment do not all have results, and the model has not spoken again since; when the session's branch had the permission hook at launch, seen on two reads | yes, naming the tool; again every `remind_min` | no |
| `waiting_answer` | `AskUserQuestion` as the last event | yes; again every `remind_min` | no |
| `usage_limit` | a plan usage limit in the last events of the turn, in text the service writes (an error `result`, an environment or system line), seen on two reads | yes | only while the turn is open |
| `looping` | an open turn where `loop_failures` calls in a row failed with the same tool and the same error (numbers, paths and ids removed), seen on two reads | yes | yes |
| `silent` | an open turn with no new event for `silence_min` | at `silence_min`, again at `silence_severe_min` | yes |
| `running` | any other open turn | no | yes |
| `waiting_answer` | the turn stopped and a `KHAROS-QUESTION` stands | yes; again every `remind_min` | no |
| `waiting_wake` | the turn stopped with `KHAROS-WAIT`: something the session started or follows will wake it | `silent` after `silence_severe_min` with nothing new, a warning | yes |
| `turn_closed` | the turn stopped with an error `result` | `turn_error`; again every `remind_min` | no |
| `turn_closed` | the turn stopped with nothing declared | none at first: kharos asks the session whether it finished (below); `quiet_unmarked` when that brought no declaration, again every `remind_min` | while kharos's question is due or on its way |

A session archived in `list_runs` without an end mark becomes `ended_unmarked`, terminal, at its next log read: an end mark that read brings still makes it `finished` or `failed`; a session with a message on its way is not, until that message shows in its log.
A session whose routine `list_runs` reads with no run of it, on two such answers in a row, was removed by the platform: it becomes `ended_unmarked`, terminal, with a reason that says so.
Each launch has a routine of its own with one run, and a follower reads only with the account that launched the session, so another login shows as `invisible`, never as removed; an answer that cannot be read is a failed read.

A session that wrote `KHAROS-DONE` ends on the read that brings the last part of its final report, or the reason kharos stopped asking for it: `finished` and `failed` are terminal, so the session holds no `watch.max_open` slot from that read on and its follower stops, with nobody running `/kharos:close`.

### The question whether it finished

Most turn ends declare nothing: on recorded logs, most turn ends had no mark, and the session was most often woken again by a person or by something it waited for.
Only the session knows whether it finished, so kharos asks it, once per turn end:

- when the same turn end (the key of its `result`) is the last one on two reads of the newest page in a row, since a Stop hook can hold a turn open right after its `result`; this counts reads, not time;
- as one message, sent by the follower that holds the session's lease, as with `/kharos:send`, which shows both lines whole, since the session may not have its footer's:

  ```text
  kharos: your turn closed without the end mark. If you have finished, send this line as your last message, with any other field your instructions asked it to have:
  KHAROS-DONE {"status":"ok|failed","pr":"<url or null>","branch":"<name or null>","summary":"<up to 200 characters>"}
  If you stopped to wait for something that will wake you, send this line as your last message:
  KHAROS-WAIT {"for":"<up to 100 characters>"}
  If not, go on with your work.
  ```

- recorded before it is sent, with the turn end it is about, so it goes once; a send that fails is kept with its reason, and `session.end_asked` (`progress`) says it was sent or why not;
- about a turn the question itself started only when the session worked in it;
- never to an archived session, nor to one that turn ended in an error.

Only the answer ends the session: `KHAROS-DONE` ends it, after which kharos collects the final report ([below](#the-final-report-one-part-per-turn)), `KHAROS-WAIT` makes it `waiting_wake`, and work makes it `running`.
An answer with none of them, a question that could not be sent, or one that no turn answered while 12 reads in a row still showed the same turn end, leaves the session `turn_closed` with `session.quiet_unmarked` (`needs_you`): it waits on you, holds no slot, and is reminded of every `remind_min`, until you answer it with `/kharos:send`, close it, or its pull requests end.
A session whose pull requests all ended is closed instead of asked ([below](#closed-once-its-pull-requests-ended)).

### It waits on you

A session that stopped and waits on a person, for an answer to its question, a permission prompt, or a declaration it did not give, holds no slot, and nothing else would bring it back to mind.
So its notice comes again every `watch.remind_min` (120 minutes) while it lasts, as a `needs_you` event with the same name, and its follower reports it again.
A reminder changes nothing else: not the state, not since when, and not the slot.
`/kharos:list` shows these sessions first, under `waiting on you`, each with its link and, for one that asked a question, the start of the question on a line of its own, as text from the session (`/kharos:result <id>` shows it whole).

### The slot

`watch.max_open` bounds the sessions that run, not the sessions that are open.
A session holds a slot only while it can run without a new act of a person:

- its turn is open (`provisioning`, `running`, `silent`, `looping`), or kharos cannot tell (`invisible`);
- it declared `KHAROS-WAIT`;
- a message to it is on its way: one the person sent that its log does not show yet, the question whether it finished, or a request for a part of its final report;
- a launch that is being created or fired.

An ended or closed session holds none, nor a queued launch, nor a session that stopped and waits on a person.
`/kharos:send` does not check `watch.max_open`: a message runs the session again whatever the count, since it runs in the cloud whatever kharos counts.
So when a person answers several stopped sessions at once, each runs again and holds a slot, and the total can pass `watch.max_open`; this is by design, not a bug, since the slot follows the turn and a session that waits on a person holds none.
`/kharos:list` says so.
A queued launch waits until the count is under the cap again.

### A message on its way

A message the person sends (`/kharos:send`) to a session that is not closed, and does not wait on a permission prompt (below):

- runs the session without checking `watch.max_open`: its state is `running`, and it holds a slot, even when that puts the count over the cap (by design, [above](#the-slot));
- starts a follower process when no follower reads the session, as after an end, when the last one stopped; the reply then reaches the log and the outputs, and the next end raises its event and frees the slot;
- is not in the log at once: until a read shows a message from a person newer than the ones stored at the send, the stop or end the log still shows, and an archive that `list_runs` still reports, are from before the message, so the session stays `running`, with no question whether it finished;
- that never shows is never replaced by the old end after a while: the session stays `running`, and `silent` says that nothing came.

A message does not answer a permission prompt: the session stays `waiting_permission`, waits on the person without a slot, and the prompt is answered on the session's page.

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
- The report belongs to the end mark of the work it describes: after a message from a person, the next end mark gets a collection of its own.

kharos stops asking, and the session ends with a `reason` that says the report is incomplete and why, when:

- a request brought no turn while 12 reads in a row still showed the turn end it followed;
- a request could not be sent three times;
- the report has more than 100 parts;
- the requests sent since the last message from a person reach one per part and two more, with a part still missing (an answer that came without its part, or with only the end mark again).

A turn that a request opened, or the end mark's own turn before its `result` shows, is read as any open turn, `running` and then `silent`, and the end waits for it to close; kharos then asks again, within the same count.

`/kharos:result` then names the missing parts with that reason, and the follower's end report carries it as `Final report: incomplete in the log (...)`.
A part the log cut, because the session wrote more than it keeps, is shown as cut and is not asked for again.

### Closed once its pull requests ended

The pull requests of a session are the ones its log shows it publish: the `code change published: <URL>` line the platform writes, the result of a call that creates one (`gh pr create`, or a GitHub tool that creates a pull request), and the one its `KHAROS-DONE` names.
Each raises `session.pr_opened` once.

A session that opened a pull request is closed by its follower, with `session.auto_closed` (`terminal`), when all of these hold on a read:

- every pull request it opened is merged or closed on GitHub;
- it stopped with nothing declared: the state is `turn_closed`, the last event is a `result`, and that turn end showed on two reads in a row, so a turn that the merge itself woke shows first;
- no question whether it finished is on its way about that turn end, and kharos is not collecting its final report.

Then the follower closes it instead of asking it whether it finished.
A session that works, waits (`KHAROS-WAIT`), asks, or waits on a permission prompt is never closed this way, and neither is one that opened no pull request.
It asks GitHub through the person's own `gh` (`gh pr view <url> --json state`), only while the conditions above hold, and keeps each answer on the session for 5 minutes; a merge is final and never asked again.
A `gh` that fails closes nothing and is asked again only after those 5 minutes, not on every read, and a read that lands while `gh` answers and shows new events keeps the session open.
The session is never stopped: kharos only stops following it, and the cloud session stays as it is.

### Closed by the person

`/kharos:close` is the person's word that the work is over: the session is closed at once, frees its slot, and is not read or asked anything again.
It queues one `session.closed` and delivers it at once, so an output that still holds something of it open can close it; cancelling a queued launch does the same.
It never stops the cloud session; `--ask-stop` first sends the session a message that asks it to stop, and the session page stops it.

## Why these numbers

- A command in the foreground can run up to 10 minutes; gaps of almost 10 minutes with no event are normal, so `silence_min` is 15.
- A closed turn is not a sure end: on recorded logs, a session closed its turn, stayed quiet for over 10 minutes, and woke up by itself when a background command finished; most turn ends declared nothing and were followed by more work.
  So kharos never reads an end from quiet: it asks, and the answer decides.
  A session that knows something will wake it says so with `KHAROS-WAIT`, and is not asked.
- The question goes after two reads of the same turn end, the same pattern as the warnings that need two reads, because recorded logs showed turns that went on right after their `result`, held by a Stop hook.
- A message kharos sent counts as unanswered after 12 reads that still show the same turn end; reads back off to one a minute, so that is several minutes, measured in reads, not in time.
- Repeated calls of the same script are normal (waiting for CI, for example); only the same error in a row counts as a loop.
- The end is said by the session itself, with a mark it sends as its own last message: the condensed log cuts each event at about a thousand characters, so a mark at the end of a long message would be lost.
- The marks in the prompt (the footer) do not count: only `assistant` and `result` events at a turn end are read.
- `remind_min` is 120 minutes, longer than `renotify_min`: a session that waits on you does nothing meanwhile, so a reminder every two hours is enough to bring it back to mind.
- The final report is asked for one part per turn because of what recorded logs of many sessions show.
  Those sessions were asked to send the report by themselves before the end mark, each part a message of its own with a call that does nothing after it.
  Where almost every part should be, the log has `assistant: [thinking]` followed at once by the call: the session wrote the part while it thought, and the log never shows that.
  The log does keep a visible message that follows a thinking step, before a call or at the end of a turn, so nothing was lost between the service and kharos.
  Every part the same sessions sent as the only message of a turn, when asked, showed in the log.
  The cap of 100 parts and the two spare requests bound what a session can make kharos ask for.
- `last_event_at` of `list_runs`, `worker_status` and the routine's `last_run` are not used as signs of life or of an end: `last_run.finished_at` is the end of the first turn, not of the work, and `worker_status` was seen as `idle` on sessions that woke again.
- A page of the log can say that older events exist, or that the newest events filled it and the older ones did not fit: both mean it does not reach the start of the session.
  Events of one timestamp can fall on both sides of a page's edge, so the stored events keep the order the pages show, not the order the pages came in.

- A permission request shows in the log as `permission prompt <Tool>: {...}`.
  A message sent while it is open shows as a `user` event but stays queued behind it, so it does not count as an answer; neither does the result of another call made in parallel.
  `list_runs` was seen with `worker_status: requires_action` for a pending prompt, but the log event is the sign kharos reads, so one rule serves every read.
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

- `class` is `progress` (`session.opened`, `session.back`, `session.queued`, `session.pr_opened`, `session.closed`), `needs_you` (every warning, `session.pr_hook_files` too), or `terminal` (`session.finished`, `session.failed`, `session.ended_unmarked`, `session.auto_closed`); `session.end_asked` (`progress`) says kharos asked a session whose turn closed without a declaration whether it finished.
- `session.quiet_unmarked` (`needs_you`) says a session stopped with nothing declared and waits on you: kharos asked it whether it finished and no declaration came, or the question could not be sent.
  `session.turn_error` (`needs_you`) says its last turn ended in an error.
- `session.queued` (`progress`) says a launch made with `--queue` waits for a slot; `session.not_fired` (`needs_you`) says kharos did not fire a queued launch by itself (another account is logged in, a refusal, or fires that did not go through) and the person decides; it also comes at the first fire that does not go through, with when it is tried again, and a `session.back` follows when a later try goes through.
- `session.pr_opened` (`progress`) says the session opened a pull request, with its URL in `pr`, as soon as a read shows it: the platform's `code change published` line, the result of the call that created it (`gh pr create`, or a GitHub tool that creates one), or the pull request its `KHAROS-DONE` names; once per pull request.
- `session.pr_hook_files` (`needs_you`) says a pull request the session opened carries kharos's hook files, which would run in every cloud session once merged: `pr` is that pull request and `reason` names the files and says to remove them before merging; once per pull request, and again when a read after a refused diff finds a different set of files ([the check](permissions.md#keeping-the-side-commit-out-of-pull-requests)).
- `session.auto_closed` (`terminal`) says kharos closed a session that stopped with nothing declared once every pull request it opened was merged or closed ([above](#closed-once-its-pull-requests-ended)); `pr` is the last one it opened, `pr_state` is `merged` when all of them were merged and `closed` otherwise, and `reason` names each pull request with how it ended, after a warning for each one that carried kharos's hook files ([the check](permissions.md#keeping-the-side-commit-out-of-pull-requests)).
- `session.closed` (`progress`) says the person closed a session, or cancelled a queued launch ([above](#closed-by-the-person)); `open_notice` names the notice it still had open, if any.
- `session.ended_unmarked` (`terminal`) says the platform archived or removed the session with no end mark; its `reason` says which.
- `session.unfollowed` (`needs_you`) comes from a follower process that stops because reads keep failing: nobody reads the session until a follower starts again.
- `reason` is a fixed text written by the classifier; it never copies the log, except the name of the tool a permission prompt is for, with the fixed text of its category.
  Only `session.waiting_answer` carries `question`, and only `session.finished` carries `summary`, both cleaned of control characters and cut.
  The `reason` of `session.finished` and `session.failed` says when kharos collected the final report, or that it is incomplete in the log and why, with part numbers and a time only.
  The pull request URLs in the reason of `session.auto_closed` are the ones `session.pr_opened` carried, which only match `https://github.com/<owner>/<repo>/pull/<n>`.
- Only `session.waiting_permission` carries `permission`: the name of the tool the prompt is for, and a fixed `category` of why it asks ([permissions.md](permissions.md#why-a-prompt-asks)).
  The tool's input (the command, the file, the URL, the query) is never copied into an event; the person reads it on the session's page.
- `url` is the direct link to the session, `https://claude.ai/code/session_<id>`.
- An event is emitted when a notice opens, again while it lasts, and `session.back` once when the session returns to normal.
  A notice that waits on you (`waiting_answer`, `waiting_permission`, `quiet_unmarked`, `turn_error`) comes again every `remind_min` (120 minutes); the others every `renotify_min` (60 minutes).
  A repeat changes nothing else: not the state, and not the slot.
  A permission prompt that a different one replaces is reported again as soon as it counts (at once without the permission hook); the same prompt is not reported again before `remind_min`.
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
