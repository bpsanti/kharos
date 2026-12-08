# Testing

## Offline

```
npm ci
npm run check        # typecheck and tests, no network
npm run validate     # claude plugin validate . --strict
```

The tests use a fake `claude` binary and a temporary `KHAROS_HOME` (`test/accounts.test.ts` a temporary home with several account folders), and never reach the network.
They set `KHAROS_RELEASES_API=off`, which turns off every read of kharos's latest release; the tests of the update check point it at a local server instead.
The log fixtures in `test/fixtures/` are recorded test sessions with their ids replaced; any new fixture must be synthetic or anonymized.

`test/endstate.test.ts` checks the end model with property tests (fast-check, a development dependency only): logs generated as `get_run_log` text and parsed by kharos's own parser.
They check that a session ends only on its own end mark at a turn end, that no time decides a state or a slot, that an ended session never runs again or takes a slot until a person speaks, that a session holds a slot exactly while it can run without a person, that the forge's word is taken only from a session that stopped with nothing declared, and that pages read as kharos reads them give the state of the whole log.
`FAST_CHECK_RUNS` sets the cases per property (300 by default); run more before a change to the classifier:

```
FAST_CHECK_RUNS=20000 node --test --disable-warning=ExperimentalWarning test/endstate.test.ts
```

The kharos mod (`hooks/mod/`) is tested twice.
`test/mod.test.ts` runs its drawing code under Node, with elements that record what they get: the list and the checklist it draws lay out as the same text the CLI prints, with the theme colors, the bar and the cut at the edge where they belong.
`hooks/mod/test/mod.test.ts` runs the mod itself in Claude Code's own test host, `claude plugin test`: what it answers to `/kharos:list`, what it draws in the output row and under a setup call, and that the skill answers wherever it does not draw.
`test/mod.test.ts` runs those too, on a copy of the plugin's manifest and `hooks/` (`claude plugin test` takes every `*.test.ts` under its folder, and the Node tests are not its kind), whenever a `claude` as new as the manifest's `engines` is on the PATH, and skips them otherwise.

## Replaying your own sessions

`test/replay.test.ts` replays synthetic logs of each kind of ending in the repository.
The logs of real sessions hold their text and stay on your machine, so their replay is local and off by default: name kharos state folders in `KHAROS_REPLAY`, separated by `:`, and the test reads each one's `sessions.json` and `logs/` read-only, prints how kharos recorded each session against what the end model makes of its stored log, and fails on a difference other than the two expected ones (an end mark whose turn end the stored log does not have yet, and a session an earlier version left in its deadline state).

```
KHAROS_REPLAY="$HOME/.local/state/kharos:$HOME/.local/state/kharos/accounts/<account>" \
  node --test --disable-warning=ExperimentalWarning --test-reporter=tap test/replay.test.ts
```

It never writes to those folders, and what it prints stays in your terminal.

## End to end, with real cloud sessions

Each run spends plan usage, so keep the task small.

1. Use a separate state folder, so the test does not touch your own sessions:
   ```
   export KHAROS_HOME=$(mktemp -d)
   ```
2. Load the plugin from the working copy, in a lean headless session:
   ```
   claude -p --plugin-dir . --model haiku --setting-sources "" --strict-mcp-config --allowedTools RemoteTrigger Bash "/kharos:doctor"
   ```
3. Write a profile on a branch made for the test, with `kharos setup --repo <owner/repo> --revision <branch> --environment env_... --permissions as-is` (with no `--from-schedule`, an `env_...` id is taken as it is), and add a `command` output that appends events to a file, to see each delivery.
4. Launch with `/kharos:run`.
   In a headless session the `run` step needs an approval that `--allowedTools` does not give: launch with `--permission-mode auto` (or from an account whose sessions start in auto mode).
   A `run` the auto mode classifier refuses goes back to `launch routine_created`, and `/kharos:run --resume <id>` fires it once.
   A `run` refused at a prompt in any other way leaves the launch at `launch firing`; `/kharos:run --resume <id>` then finds no session in `list_runs` and says to re-arm it, and `/kharos:run --rearm <id>` followed by `/kharos:run --resume <id>` fires it once.
5. Follow it: an interactive `/kharos:run` starts the `kharos:follow` agent in the background, and its reports arrive in the launching session.
   A headless one starts `kharos follow <id>` detached instead and exits; its JSON lines are in `logs/<id>.follower.log` of the state folder.
   `kharos wait <id> --max 60` in a shell shows one wait's JSON line without an agent.
6. Check each step against the session page on claude.ai/code.

What to provoke:

| Case | How |
|---|---|
| Permission request | an `ask` rule in the test branch's `.claude/settings.json` for one exact command, and an instruction that runs it |
| Question | an instruction that asks a question with `KHAROS-QUESTION` before changing anything; answer it with `/kharos:send` |
| Mid-run message | `/kharos:send` while the session works; the reply shows on the next read |
| End | the session's `KHAROS-DONE` mark, with the pull request |
| Wait | an instruction that runs `sleep 180` in the background and stops its turn with `KHAROS-WAIT`, then once without it: the first is `waiting_wake` and is not asked, the second is asked whether it finished after two reads |
| Waiting on you | an instruction that stops with no mark and answers the question with words only: `quiet_unmarked`, no slot, listed under `waiting on you`, and reminded after `remind_min` |
| Follower after an answer | answer a question with `/kharos:send`; the next report must be the next change, not the same question |
| Message after the end | `/kharos:send` to a session that ended; the send starts a follower process, the reply shows in `kharos log --full`, and the next `KHAROS-DONE` frees the slot |
| Follower after a restart | close the launching Claude Code session while the cloud session runs, open it again, and end a turn: the Stop hook starts a follower process |

A session left waiting on a permission request cannot be answered from the terminal; open its page, or leave it to idle.
Routines are created disabled; delete them on claude.ai/code when the test is over.

Set `KHAROS_DEBUG_HOOKS=1` to keep every hook input in `hook-inputs.jsonl` of the state folder, when an answer format seems to have changed.
That file holds remote session content: delete it when done.
