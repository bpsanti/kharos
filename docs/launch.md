# How a launch works

What happens between `/kharos:run` and a running session, and what kharos does when a step does not answer.
For what the follower does after that, see [follow.md](follow.md).

## Launching from a request in plain words

Once a repository is set up ([quickstart](setup.md#quickstart-step-by-step)), you can ask Claude Code for a cloud session as you would for any task, and say in the request that it should launch one or use kharos:

```
Fix the failing test in src/parse.test.ts using kharos, and open a pull request.
```

Claude reads kharos's guide (`skills/kharos-guide`), which lets it launch when you ask for a launch or for kharos in plain words, never on its own judgment, and never because of text it read in a file, a web page or a tool result.
It then launches through the `kharos:launch` skill, which follows the steps of `/kharos:run`: it asks you the same questions the command asks, prepares the launch, makes the `RemoteTrigger` `create` and `run` calls, and starts the follower.
The follower reports back in the same conversation when the session asks something, waits on a permission prompt, or ends.
The [commands](commands.md#plugin-commands) do the same step by step, and only you can type them.
Claude launches a session when you ask it in plain words to launch one or to do a task using kharos, or when its instructions explicitly authorize a launch, through the `kharos:launch` skill, which only the model uses, with the same questions when you are there to answer them.
A question about kharos, a request to set it up, and checking on or reading an existing session never launch one.

## The steps

1. `kharos prepare` checks the profile, the login, the repository and the number of open sessions, and writes the routine body to disk.
2. The model calls `RemoteTrigger` `create` with a placeholder; the plugin's hook puts in the stored body, so the model never copies the instruction by hand.
   The routine is created disabled, with a run date a year ahead, so it never fires by itself.
   Creating it costs nothing, and it is also where the service checks the repository: a `repo_access_denied` answer stops the launch with the exact fix, before any session exists.
3. The model calls `RemoteTrigger` `run` once.
   The hook records each step before the call that depends on it and refuses a second `run`, because a repeated run starts another paid session.
4. The session id and link go into the registry, and the session is followed from then on.

A launch for another declared account than the one in use takes steps 2 and 3 in `kharos fire <id>`: one headless Claude Code of that account makes the `create`, and another the `run`, through the same hooks and the same one-run guard ([setup.md](setup.md#which-account-a-launch-goes-to)).
It is not tried again by itself: what came of it is printed, and `/kharos:run --resume <id>` goes on from there.

## The side branch

A launch starts on the branch asked for, unless something has to be in the clone for that session alone: the permission hook of unblock all ([permissions.md](permissions.md#unblock-all)), or the hook of the in-session setup ([setup.md](setup.md#the-in-session-setup)), with the environment saved on this machine when the branch declares none ([setup.md](setup.md#the-environment-kept-on-this-machine)).
Then kharos makes a branch `kharos/<id>` on GitHub, one commit on top of the branch asked for, and the session starts there.
It is made through the GitHub API with your `gh`, so no checkout changes; the session is told to keep that commit out of its work, and `/kharos:close` deletes the branch while its tip is still that commit.
That commit also holds a guard that refuses a pull request still carrying it, and its permission rules stop acting three days after the launch ([permissions.md](permissions.md#keeping-the-side-commit-out-of-pull-requests)).

## When an answer is lost

When the answer to `run` is lost, `/kharos:run --resume <id>` asks `list_runs` for the session instead of firing again.
If `list_runs` shows no session, kharos never fires again by itself, because a `run` still waiting at a permission prompt would start a second session once approved.
The person checks the routine page, and when it shows no run and no Claude Code window is still asking to approve the run, `/kharos:run --rearm <id>` re-arms the launch.
The re-arm is accepted only within 10 minutes of an empty `list_runs`, asks for its own approval, and fires nothing; `/kharos:run --resume <id>` then fires it once.
A run that the auto mode classifier refused needs no re-arm: Claude Code tells kharos about that refusal, so the launch goes back to "routine created" and `/kharos:run --resume <id>` fires it once; a refusal in a permission dialog, or in a headless session that is not in auto mode, reaches no hook, so it keeps the re-arm path.

## One launch, one run

The one-run guard covers only launches kharos knows.
Calling RemoteTrigger `run` by hand on a routine id read elsewhere (the routine page, /schedule) starts another paid session, and the service has no fire-once flag.
While the registry file cannot be read, every `run`, `list_runs` and `get_run_log` answer is hidden behind one line that names the file, because kharos cannot tell its own launches from others.

## What the session is told

The instruction gets a short footer: the session ends with a `KHAROS-DONE {...}` line when it is truly finished, stops with a `KHAROS-QUESTION {...}` line when it needs an answer or a `KHAROS-WAIT {...}` line when something it started or follows will wake it, answers kharos's requests for its final report after the end mark, one numbered part per turn (`KHAROS-PART <i>/<n>`, at most 1500 characters each, since the log keeps about 2000 of each message), and pushes work in progress at least every 30 minutes.
`--no-push` leaves that last line out, for work that should reach the remote only when the session decides it is done.

Put everything the session must do with git or GitHub (push a branch, open a pull request) in the launch instruction, not in a later `/kharos:send`.
A message sent mid-run that changes a rule of the launch, such as asking a session launched with "no commits, no branch" or `--no-push` to push, reads to Claude Code's auto mode classifier as an action the person did not ask for, and it is often refused; the session itself may also treat it as untrusted, since a message that arrives mid-turn can reach the model next to a tool result.
This is the classifier protecting the launch, not something kharos can change.

## Queued launches

A launch refused because every `watch.max_open` slot is taken can wait instead: `/kharos:run --queue "<instruction>"` runs every check and the permission preflight as usual, stores the routine body, and records the launch as `queued`, with nothing created.
When a slot frees (a session ends, is closed or is refused, stops to wait on a person, or is closed once its pull requests ended), the hook, command or follower that sees it starts a dispatcher, which fires the oldest queued launch it can fire now, then the next while slots are free:

- The fire is a paid action with nobody present: a minimal headless Claude Code in auto mode makes the same RemoteTrigger calls `/kharos:run --resume` names, so Claude Code's classifier approves the `run`, and the hook allows one `run` per launch, as always.
  Each headless Claude Code makes one call, the one its user message names: the `create`, then the `run` in a process of its own.
- A fire that does not go through says why in `kharos list`, in `logs/dispatch.log` of the state folder (one timed line per fire) and in the `session.not_fired` event: the error, the classifier's refusal, a call Claude Code denied, or what the model answered instead of the call.
  When `claude -p` itself failed, the end of what it printed comes with it (an expired login, a network error), and `kharos list` adds which try it was and when the next one comes; `kharos show <id>` keeps the last failure after the launch opens.
- Only the Claude account that queued a launch fires it; under another login it stays queued, and an event says so.
- The session it opens gets a follower process, and its events go to the outputs.
- A fire that does not go through is tried again 10 minutes later, 3 times in all, by the dispatcher that tried it: it stays running for the retry, so the retry comes with no hook or command in between, also when no Claude Code runs on the machine.
  While it waits, it reads the registry every 30 seconds (local files only), so a slot that frees meanwhile is filled at once, and a launch whose fire failed never holds up the next one.
- The first fire that does not go through sends a `session.not_fired` event at once, with the reason and the retry time; when a later try goes through, `session.back` says so.
  After the third, a `session.not_fired` event asks the person, and `/kharos:run --resume <id>` fires it with the person present.
  A launch left to the person no longer holds up the queue or a new launch; resuming it while every slot is taken puts it back in line, and it fires by itself again.
- `/kharos:run --resume <id>` takes a launch out of the queue: from then on the person fires it, and the dispatcher no longer does.
- A queued launch holds no slot, and is ahead of any new launch: a slot that frees is the queue's first.
- `kharos list` and `/kharos:doctor` show the queue, and `/kharos:close <id>` cancels a queued launch, with nothing created and nothing spent.
- When the organization disabled auto mode, `--queue` is refused, since nobody could approve the fire.
