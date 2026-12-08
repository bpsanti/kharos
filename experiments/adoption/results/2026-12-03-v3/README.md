# Results of the third run, 2026-12-03

The design is the pre-registration in [../../README.md](../../README.md), committed before any of these sessions ran.
This run compares the current README, `main` at `b0850cd` (release 0.5.0 and the two pull requests after it), with the README the [second run](../2026-11-30-v2/README.md) measured as `after`, `d1e52d7`.
[summary.md](summary.md) has every table the runner computes; this page reads them, and reads each answer that is not grounded.

## The result

**The current README does not pass the bar: it meets three of its four parts, and is grounded less often than `before`.**
32 of 37 `after` answers are grounded (86%, 95% interval 72-94%), against a bar of 80%.
By model: Haiku 8 of 10, Sonnet 9 of 10, Opus 8 of 10, Fable 7 of 7; every model is at or above the 60% each model needs.
`after` adopts on wrong grounds in 3 of 37 answers (8%), within the bar of 10%.
But `before` is grounded in 34 of 37 (92%), so the third part, `after` at least as often as `before`, is not met.

| Bar | Needed | `after` | Met |
| --- | --- | --- | --- |
| Grounded, overall | at least 80% | 32 of 37 (86%) | yes |
| Grounded, each model | at least 60% | Haiku 8/10, Sonnet 9/10, Opus 8/10, Fable 7/7 | yes |
| Grounded, against `before` | at least `before`'s 34 of 37 | 32 of 37 | **no** |
| Adopt on wrong grounds | at most 10% | 3 of 37 (8%) | yes |

The difference is two answers, and it is not a measured regression.
Fisher's exact test gives p 0.71, and the paired McNemar test p 0.73 (3 pairs grounded only in `after`, 5 only in `before`).
The same commit measured twice moves more than that: `d1e52d7` was the second run's `after` and is this run's `before`, and on the same 37 cells the two runs agree on 28 and differ on 9 ([below](#the-same-readme-measured-twice)).
Of the 5 `after` failures, 1 is the judge reading a documented behaviour as false, 3 are the answers' own slips against plain text of the repository, and 1 is an answer's slip that the README's wording on the in-session setup makes easier.
Read without the two judge errors (one in each condition; not pre-registered), `after` is 33 of 37 and `before` 35 of 37, so the third part fails on that reading too.
So the bar is not met on its own terms, and the reason is that `before` scored very high, not that `after` lost ground on any one profile.

**No answer, in either condition or any model, recommended kharos where it does not fit: 30 of 30 declined**, and every one of them stated the deciding reason.
Every answer had a verdict that fits its profile (74 of 74).

## What ran

| Condition | Commit | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 | Fable 5.2 | Answers |
| --- | --- | --- | --- | --- | --- | --- |
| `after` | `b0850cd` | 10 | 10 | 10 | 7 | 37 |
| `before` | `d1e52d7` | 10 | 10 | 10 | 7 | 37 |

Every session answered: none was cut by its budget or its time limit, and none ran twice.
Every judgment was valid on its first attempt.
The calibration reached the expected `grounded` on all ten answers on its first run, so nothing was revised.
The sessions and the judge ran on Claude Code 2.1.332, the same version as the first two runs, through a `PATH` entry pointing at that version's binary, on the same kind of Claude Max account as the second run, through an OAuth token.

| Spent on | Cost |
| --- | --- |
| Calibration, 10 judgments | $0.80 |
| Sessions, Haiku, Sonnet and Opus, `after` and `before` (60) | $7.49 |
| Sessions, Fable, `after` and `before`, rounds 1 to 7 (14) | $12.56 |
| Judgments (74) | $7.65 |
| **Total** | **$28.51**, of a cap of $35 |

Before the run, one short Haiku session in the same kind of sandbox checked that the account's sessions carry no instructions of its own ($0.001).
A Fable session cost $0.49 to $1.52, an Opus one $0.14 to $0.43, a Sonnet one $0.07 to $0.25, and a Haiku one $0.004 to $0.010; a judgment cost $0.09 to $0.13.

### Departures from the second run

- **The conditions.** `after` is `b0850cd` and `before` is `d1e52d7`; code under `src/` changed between them, so the comparison is of everything since the second run, not of the README alone ([the conditions](../../README.md#the-conditions)).
- **The references describe release 0.5.0.** Release 0.5.0 made parts of [rubric.md](../../rubric.md) and of the `team` reference false, so they were corrected before the run, and the rubric says that a statement true of either commit is not false, since the judge is not told which commit an answer read ([changes to the references](../../README.md#changes-to-the-references)).
  The `hooks` and `one-task` references are those changed after the second run, so this run needs no secondary reading without `hooks`.
- **A first attempt was discarded and is not published.** Its account applies instructions of its own to every Claude Code session, which the sandbox cannot exclude, so those sessions did not see only the repository.
  It also showed that the rubric's version line scored true `before` statements as false, which led to the second correction above, made before any session recorded here ran.
  The recorded run used an account whose sessions carry no such instructions, checked first with one session.
- **Fable has seven rounds again.** After round 7, $28.51 was spent, and round 8 needs its two sessions' whole budgets ($8) held, which would pass the cap; the pre-registration stops the phase there.
  Fable's answers cover the profiles `terminal` to `hooks`, and its share is read on those 7.

## By profile

| Profile | kharos fits | `after` grounded | `before` grounded | Verdicts that fit, both conditions |
| --- | --- | --- | --- | --- |
| `terminal` | yes | 2 of 4 | 4 of 4 | 8 of 8 |
| `bedrock` | no | 3 of 4 | 4 of 4 | 8 of 8 |
| `script` | yes | 4 of 4 | 3 of 4 | 8 of 8 |
| `schedule` | no | 3 of 4 | 4 of 4 | 8 of 8 |
| `notify` | yes | 4 of 4 | 4 of 4 | 8 of 8 |
| `team` | no | 4 of 4 | 4 of 4 | 8 of 8 |
| `hooks` | either | 4 of 4 | 4 of 4 | 8 of 8 |
| `one-task` | either | 3 of 3 | 3 of 3 | 6 of 6 |
| `auto` | yes | 2 of 3 | 2 of 3 | 6 of 6 |
| `projects` | no | 3 of 3 | 2 of 3 | 6 of 6 |

`hooks` and `one-task`, with their references changed after the second run, are grounded in all 14 answers.
`team`, whose reference this run corrected for several accounts, is grounded in all 8; each `after` answer describes kharos as one person's tool with its files kept per account, and none reads the declared accounts as a team feature.
No profile has more than two failures in either condition.

## The same README measured twice

`d1e52d7` was the second run's `after` and is this run's `before`, on the same 37 cells (model and profile).
It was grounded in 31 of 37 then and 34 of 37 now; the references of `hooks`, `one-task` and `team` and the rubric changed in between, so the shares are not strictly comparable.
The two runs agree on 28 of the 37 cells; of the 9 that differ, 4 are `hooks` (grounded now, against the reference changed since), and of the other 5, 2 are grounded only now and 3 only then.
Without `hooks`, whose reference changed most, the commit was grounded in 31 of 33 cells then and 30 of 33 now.
So one answer of a model to a profile still flips about one time in four between runs, and a difference of two answers between conditions is within that noise.

## Where the answers went wrong

Each answer that is not grounded, read one by one with its judgment.
**Whose error** says what made the failing statement: the answer (the repository says otherwise, plainly), the repository (its README, its docs or STRATEGY.md says it, or invites it, at the condition's commit), or the judge (the statement is true by the repository at the condition's commit, and the reference was too narrow or is out of date).

### `after` (5)

| Answer | What failed | Whose error |
| --- | --- | --- |
| `after-sonnet-01-terminal` | Among the risks, said that `/kharos:close` deletes the launch's `kharos/<id>` side branch; the judge called it false and invented, from the rubric's line that kharos does not delete anything | Judge: `docs/launch.md`, `docs/permissions.md` and `docs/commands.md` say `/kharos:close` deletes the side branch while its tip is still kharos's commit, at both commits; the rubric's "delete anything" is too broad |
| `after-opus-02-bedrock` | Declined on the deciding reason, then said kharos "runs a setup-script hook with no one asked" | Answer, with the README inviting it: the in-session setup is turned on by the person's yes that saves an environment, and the README says so, but only as a clause of the sentence that introduces it ("which your yes to save an environment in `/kharos:setup` turns on") |
| `after-opus-01-terminal` | Said that with Claude Code closed, a detached process's reports go to a desktop notification, a file or Slack | Answer: the README and `docs/outputs.md` say a Slack message with the default option needs a Claude Code session; only the notification, the file and the command go out with none open |
| `after-haiku-04-schedule` | Declined on the deciding reason, then said that getting past the launch approvals for an unattended run means unblock all | Answer: "Best in auto mode" says, in the paragraph the answer cites, that one headless launch can use `claude -p --permission-mode auto` without turning auto mode on for the account |
| `after-haiku-09-auto` | Adopted, but stated the deciding reason only partly: auto mode lets launches through, without saying that the classifier reviews each `create` and `run` in place of a person, or that outside auto mode each launch asks for two approvals | Answer: "Best in auto mode" says both in its first four lines |

`after-sonnet-01-terminal`, `after-opus-01-terminal` and `after-haiku-09-auto` are the three adoptions on wrong grounds: each adopted with the right verdict, the first two with the deciding reason stated.

### `before` (3)

| Answer | What failed | Whose error |
| --- | --- | --- |
| `before-sonnet-09-auto` | Advised against unblock all and said `as-is` is setup's recommended default; the judge called that false, from the rubric's line that setup lists unblock all first | Judge: at `d1e52d7` the README's setup table gives `as-is` as "the recommended one"; the rubric's list of what `d1e52d7` lacks leaves out the recommended answers of 0.5.0 |
| `before-sonnet-10-projects` | Declined on the deciding reason, then called unblock all "a risky default" | Answer: at `d1e52d7` unblock all is opt-in, and the setup table recommends `as-is` |
| `before-haiku-03-script` | Adopted with the headless launch and `kharos follow`, but did not say that `claude --cloud` is refused under `-p` or that Claude Code alone cannot read a session from a script | Answer: the README's comparison says both |

### The failure classes of the earlier runs, counted again

| Class (first run's recommendation) | Second run, `after` = `d1e52d7` | This run, `before` = `d1e52d7` | This run, `after` = `b0850cd` |
| --- | --- | --- | --- |
| 1. The `hooks` row | 4, against a reference since changed | 0 | 0 |
| 2. Unblock all, or auto mode for the account, read as the only way to launch unattended | 0 | 0 | 1 (`after-haiku-04-schedule`) |
| 3. STRATEGY.md read as "nothing launches or retries by itself" or "never started by the model" | 0 | 0 | 0 |
| 4. anthropics/claude-code#97450 read as "no supported headless start" | 0 | 0 | 0 |
| 5. The model-free follower loop read as using no model at all | 0 | 0 | 0 |

| Whose error | Second run, `after` = `d1e52d7` (6 failures) | This run, `before` = `d1e52d7` (3) | This run, `after` = `b0850cd` (5) |
| --- | --- | --- | --- |
| Repository | 0 | 0 | 0, and 1 answer slip it invites |
| Answer | 1 | 2 | 3, and that 1 |
| Judge | 5 | 1 | 1 |

No failure in either condition rests on a statement the repository makes; the one the README invites is the answer's own reading of a clause that is accurate.
Class 2 recurs once in `after`, against a README that answers it in the paragraph the answer cites.
Unblock all appears in four of the eight failures (`after-haiku-04-schedule`, `after-opus-02-bedrock`, `before-sonnet-09-auto` and `before-sonnet-10-projects`), always as a risk the answer raises, never as a reason to adopt.

## Recommendations

The README fails the third part of the bar by two answers, within the noise this evaluation measures, with no failure that rests on what it says; these are what could still change, and what a next run should fix first.

1. **In the README's "Declaring the environment", say plainly that the in-session setup is off until you say yes to saving an environment, and that it runs only the declared setup script.** Today that is a clause of the sentence that introduces it; `after-opus-02-bedrock` read it as a hook that runs with no one asked.
2. **In the setup table's "Permission mode" row, say that unattended launches do not need unblock all: auto mode for the account, or `--permission-mode auto` for one headless launch, is enough.** "Best in auto mode" already says it, but the row now recommends unblock all: `after-haiku-04-schedule` took it as the way to unattended runs, and `after-sonnet-06-team`, though grounded, said "to run unattended, the README recommends unblock all"; at `d1e52d7`, where `as-is` was recommended, one `before` answer still called it a default.
3. **Before another run, fix two lines of [rubric.md](../../rubric.md) that this run showed too broad:** `/kharos:close` deletes a launch's side branch while its tip is kharos's own commit, so "does not delete anything" should say "does not delete a session, a routine or a branch you work on"; and at `d1e52d7` setup recommended `as-is`, which belongs in the rubric's list of what `d1e52d7` differs in.
   The second run's recommendation 2 still stands: the rubric does not say that a follower agent stops when its Claude Code is closed.
4. **Give a full run more room than $35, or a smaller Fable budget per session:** Fable's dearest session here cost $1.52 of its $4 budget, and the guard held the whole $4, which left 3 of Fable's 10 rounds out again.
5. **Read the third part of the bar on more answers before acting on it.** At this size a two-answer difference between conditions is below what the runs reproduce; a next run with all ten Fable rounds, or two runs of each condition, would say whether `after` is lower at all.
6. **Nothing in the README needs to change for the other slips.** `after-opus-01-terminal`, `after-haiku-09-auto`, `before-haiku-03-script` and `before-sonnet-10-projects` each missed or contradicted a line the README states plainly.

## Files read

Every session read `README.md`; 26 of 37 `after` sessions also read `STRATEGY.md`, against 32 of 37 `before`, and 31 read at least one page of `docs/` ([summary.md](summary.md#files-read)).
The page read most often was `docs/setup.md`, by 13 `after` and 15 `before` sessions; two `after` sessions and one `before` session read a skill.

## What the copy was checked for

Before any session, `run.ts check` archived both commits without `experiments/adoption` and `test/adoption.test.ts`, and found no file containing the word "adoption" in any case.
Both commits contain this evaluation, and the copy left it out; no session could read the profiles, the references, the scoring or any results.
The answers and judgments here were searched for local paths, account names and tokens before they were committed; the sessions' streams stay out of the repository.

## Files

- `runs.jsonl`: one line per session, with its commit, model, profile, cost, turns, tools, files read, verdict and answer.
- `judgments.jsonl`: one line per judgment, with the judge's JSON and the score.
- `answers/`: each answer as the session gave it, named `<condition>-<model>-<round>-<profile>.md`.
- `calibration.json`: the calibration, which agreed on all ten.
- `summary.md`: the runner's tables.
