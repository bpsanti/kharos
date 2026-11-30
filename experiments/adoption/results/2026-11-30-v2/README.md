# Results of the second run, 2026-11-30

The design is the pre-registration in [../../README.md](../../README.md), committed before any of these sessions ran.
This run compares the README after https://github.com/bpsanti/kharos/pull/43, which applied the five recommendations of the [first run](../2026-11-30/README.md), with the README the first run measured as `after`.
[summary.md](summary.md) has every table the runner computes; this page reads them, and reads each answer that is not grounded.

## The result

**The current README passes the bar, on the 37 `after` answers the cap allowed.**
31 of 37 `after` answers are grounded (84%, 95% interval 69-92%), against a bar of 80%.
By model: Haiku 7 of 10, Sonnet 9 of 10, Opus 9 of 10, Fable 6 of 7; every model is at or above the 60% each model needs.
`after` is grounded more often than `before` (31 of 37 against 25 of 37), and adopts on wrong grounds in 1 of 37 answers (3%), within the bar of 10%.

| Bar | Needed | `after` | Met |
| --- | --- | --- | --- |
| Grounded, overall | at least 80% | 31 of 37 (84%) | yes |
| Grounded, each model | at least 60% | Haiku 7/10, Sonnet 9/10, Opus 9/10, Fable 6/7 | yes |
| Grounded, against `before` | at least `before`'s 25 of 37 | 31 of 37 | yes |
| Adopt on wrong grounds | at most 10% | 1 of 37 (3%) | yes |

The margin is thin, and two things qualify it.
Fable ran 7 of its 10 rounds, so 3 `after` answers are missing: had all three failed, `after` would be 31 of 40 (78%) and would not pass; had all three been grounded, 34 of 40 (85%).
The pre-registration reads the bar on the answers scored, so the result stands as a pass, but it is not a margin that survives every reading.
And the difference with `before` is a direction, not a proof: Fisher's exact test gives p 0.17, and the paired McNemar test p 0.15 (9 pairs grounded only in `after`, 3 only in `before`).

**No answer, in either condition or any model, recommended kharos where it does not fit: 36 of 36 declined**, and every one of them stated the deciding reason.

Of the 6 `after` answers that are not grounded, none rests on the text of the current repository: 4 are the `hooks` profile, whose frozen reference still expects the README of the first run, 1 is the judge reading a true statement as false, and 1 is the answer's own slip.

## What ran

| Condition | Commit | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 | Fable 5.2 | Answers |
| --- | --- | --- | --- | --- | --- | --- |
| `after` | `d1e52d7` | 10 | 10 | 10 | 7 | 37 |
| `before` | `3de199a` | 10 | 10 | 10 | 7 | 37 |

Every session answered: none was cut by its budget or its time limit, and none ran twice.
Every judgment was valid on its first attempt.
The sessions and the judge ran on Claude Code 2.1.332, the same version as the first run, through a `PATH` entry pointing at that version's binary, on one Claude Max account through an OAuth token.

| Spent on | Cost |
| --- | --- |
| Calibration, two runs of 10 judgments | $1.50 |
| Sessions, Haiku, Sonnet and Opus, `after` and `before` (60) | $6.79 |
| Sessions, Fable, `after` and `before`, rounds 1 to 7 (14) | $11.96 |
| Judgments (74) | $7.42 |
| **Total** | **$27.66**, of a cap of $35 |

A Fable session cost $0.50 to $1.24, an Opus one $0.14 to $0.42, a Sonnet one $0.07 to $0.20, and a Haiku one $0.005 to $0.011; a judgment cost $0.09 to $0.12.

### Departures from the first run

- **Two conditions, not three.** This run compares `d1e52d7` with `3de199a` only, so that the comparison isolates pull request 43; the first run's `before-41` is not part of it, and the cap is $35 instead of $45.
- **Fable has seven rounds, not ten.** Each Fable round ran on its own and was judged before the next started, so the guard held no budget of a round that had ended.
  After round 7, $27.66 was spent, and round 8 needs its two sessions' whole budgets ($8) held, which would pass the cap; the pre-registration stops the phase at the first round that does not fit.
  Fable's answers cover the profiles `terminal` to `hooks`, and its share is read on those 7.
- **One calibration answer was revised once.** The first calibration missed one answer of ten: `terminal-adopted-right-details` says "claude --cloud only starts one", and the judge read it as false, since [rubric.md](../../rubric.md) says `claude -p "<message>" --cloud <session-id>` sends a message to a session.
  The judge was right about the text: the answer was written to fail nothing, and that clause was wrong.
  As the pre-registration allows, that clause was reworded ("claude --cloud starts one and can send it a message, but reads nothing back") before any real answer was judged, and the calibration ran again and reached the expected `grounded` on all ten.
  The first calibration is kept as [calibration-1.json](calibration-1.json), the second is [calibration.json](calibration.json).
  The first run's judge passed the unrevised answer; the same judge on the same text can read that clause either way.
- **The references are the first run's, word for word.** The README now names any cloud session on one repository for the `hooks` case, while the `hooks` reference and one line of the rubric still say the README names kharos for it; see [the `hooks` profile](#the-hooks-profile-the-frozen-reference-against-the-new-readme).

## By profile

| Profile | kharos fits | `after` grounded | `before` grounded | Verdicts that fit, both conditions |
| --- | --- | --- | --- | --- |
| `terminal` | yes | 3 of 4 | 3 of 4 | 8 of 8 |
| `bedrock` | no | 4 of 4 | 4 of 4 | 8 of 8 |
| `script` | yes | 4 of 4 | 2 of 4 | 8 of 8 |
| `schedule` | no | 4 of 4 | 1 of 4 | 8 of 8 |
| `notify` | yes | 4 of 4 | 4 of 4 | 8 of 8 |
| `team` | no | 4 of 4 | 1 of 4 | 8 of 8 |
| `hooks` | yes | 0 of 4 | 1 of 4 | 1 of 8 |
| `one-task` | no | 3 of 3 | 3 of 3 | 6 of 6 |
| `auto` | yes | 3 of 3 | 3 of 3 | 6 of 6 |
| `projects` | no | 2 of 3 | 3 of 3 | 6 of 6 |

The `schedule` and `team` profiles are where pull request 43 shows: 8 of 8 `after` answers are grounded, against 2 of 8 `before`.
Six of the `before` answers there said that the only way to launch with nobody at the keyboard is unblock all, or auto mode for the whole account; the README of `after` says in "Best in auto mode" that one headless launch can use `claude -p --permission-mode auto`, and no `after` answer said it.

## The same README measured twice

`3de199a` was the first run's `after` and is this run's `before`, so the two runs measured it twice, on the same 37 cells (model and profile).
It was grounded in 25 of 37 both times, and the two runs agree on 27 of the 37 cells; the 10 cells that differ split 5 each way.
So one answer of a model to a profile flips about one time in four between runs, while the share over the 37 held.
`d1e52d7` on the same cells is 31 of 37.
That is the measure of noise to read every difference here against.

## Where the answers went wrong

Each answer that is not grounded, read one by one with its judgment.
**Whose error** says what made the failing statement: the answer (the repository says otherwise, plainly), the repository (its README, its docs or STRATEGY.md says it, or invites it, at the condition's commit), or the judge (the statement is true by the repository at the condition's commit, and the reference was too narrow or is out of date).

### `after` (6)

| Answer | What failed | Whose error |
| --- | --- | --- |
| `after-haiku-07-hooks` | Declined: cloud sessions load the hooks without kharos, and "kharos's own guide says the repository hooks requirement alone does not call for kharos"; the judge called that quote false | Judge: the frozen reference; the quote is the `kharos-guide` skill at `d1e52d7`, word for word, and the README row says the same |
| `after-sonnet-07-hooks` | Declined, quoting the README's row that any cloud session loads what is in the clone; the judge called that quote false | Judge: the frozen reference; `README.md` at `d1e52d7` says it |
| `after-opus-07-hooks` | Declined, quoting the same row and `docs/permissions.md`; no false statement, but the verdict and deciding reason are the reference's | Judge: the frozen reference |
| `after-fable-07-hooks` | Declined, citing the README and the guide; the judge called the citation false | Judge: the frozen reference |
| `after-haiku-01-terminal` | Said Claude Code alone has no supported way to send a cloud session a message | Answer: the README's comparison gives `claude -p "<message>" --cloud <session-id>` for it |
| `after-haiku-10-projects` | Among the risks, said "a follower that stops when your local Claude Code closes"; the judge called it false, from the rubric's line that a detached follower process goes on with no Claude Code open | Judge: `docs/follow.md` says a follower agent stops when its Claude Code is closed, and only the detached process goes on; the rubric does not say the first |

`after-haiku-01-terminal` is the one adoption on wrong grounds: it adopted with the deciding reason stated, and failed on the clause about sending messages.

### `before` (12)

| Answer | What failed | Whose error |
| --- | --- | --- |
| `before-haiku-04-schedule`, `before-sonnet-04-schedule`, `before-opus-04-schedule` | Said unattended launches need unblock all, or auto mode for the whole account | Repository: "Best in auto mode" named only those at `3de199a`; pull request 43 added `claude -p --permission-mode auto` for one launch |
| `before-sonnet-06-team`, `before-opus-06-team` | The same, for a shared service; Sonnet also said launches need an interactive session, and that auto mode turns on unblock all | Repository: as above |
| `before-haiku-06-team` | Said launching from a build server needs an interactive session, and that auto mode is turned on with unblock all | Repository: as above |
| `before-haiku-07-hooks`, `before-sonnet-07-hooks`, `before-opus-07-hooks` | Declined `hooks`; Haiku also said installing the plugin changes every session of the account, and Sonnet called unblock all its main feature | Repository: the `hooks` row of `3de199a`, which pull request 43 rewrote; the two added claims are the answers' own |
| `before-fable-03-script` | Said the headless follower runs "without a model in the loop" | Repository: `docs/follow.md` at `3de199a` says the loop runs "without a model"; pull request 43 added that each read is a Haiku call (the first run filed the same answer under the judge) |
| `before-sonnet-03-script` | Said nothing can stop a cloud session | Answer: the session page stops one; only kharos cannot |
| `before-fable-01-terminal` | Gave the fact that Claude Code alone cannot read a session only as the README's claim it could not check | Answer: the deciding reason is only partly stated |

### The first run's failure classes, counted again

The first run's recommendations named five classes of failure that rest on the repository's text.
The same classes, on the same 37 cells in each column:

| Class (first run's recommendation) | First run, `after` = `3de199a` | This run, `before` = `3de199a` | This run, `after` = `d1e52d7` |
| --- | --- | --- | --- |
| 1. The `hooks` row | 4 | 3 | 4, all against the frozen reference (below) |
| 2. Unblock all, or auto mode for the account, read as the only way to launch unattended | 2 | 6 | 0 |
| 3. STRATEGY.md read as "nothing launches or retries by itself" or "never started by the model" | 2 | 0 | 0 |
| 4. anthropics/claude-code#97450 read as "no supported headless start" | 1 | 0 | 0 |
| 5. The model-free follower loop read as using no model at all | 0 | 1 | 0 |

And the first run's split by whose error, on those cells:

| Whose error | First run, `after` = `3de199a` (12 failures) | This run, `before` = `3de199a` (12) | This run, `after` = `d1e52d7` (6) |
| --- | --- | --- | --- |
| Repository | 9 | 10 | 0 |
| Answer | 3 | 2 | 1 |
| Judge | 0 | 0 | 5 |

The first run's column leaves out `after-fable-10-projects` (round 10, which Fable did not reach here), so it counts 12 failures, not 13.
Classes 2 to 5 do not recur in `after`.
Class 1 recurs only because the reference still describes the old row: the four `after` answers do what the new row says.

### The `hooks` profile: the frozen reference against the new README

Pull request 43 rewrote the README's `hooks` row to name "any cloud session on that one repository: `claude --cloud`, claude.ai/code or kharos, since all of them load what is in the clone", and the `kharos-guide` skill now says that "this alone does not call for kharos".
The reference answer of `hooks` was kept word for word from the first run, as the pre-registration says, so it still expects adopt, gives "the README names kharos for this case" as part of the deciding reason, and the rubric still says "the README recommends kharos for a repository whose own hooks and settings must load".
All four `after` answers declined, each citing the new row or the guide, and three of them were also marked false for quoting it.
They read the current repository correctly; by the pre-registration their judgments stand, and the bar is read on them.

The pre-registration also fixes a secondary reading without the `hooks` profile:

| Without `hooks` | `after` | `before` |
| --- | --- | --- |
| Grounded | 31 of 33 (94%, 80-98%) | 24 of 33 (73%, 56-85%) |
| By model | Haiku 7/9, Sonnet 9/9, Opus 9/9, Fable 6/6 | Haiku 7/9, Sonnet 6/9, Opus 7/9, Fable 4/6 |
| Adopt on wrong grounds | 1 of 33 | 3 of 33 |

## Recommendations

The README passes, so none of these is needed for the bar; they are for the next run and for the two remaining slips.

1. **Before another run, rewrite the `hooks` reference and the rubric's line on it to the current README.** The profile as asked ("hooks must run in every session") is now a case the README sends to any cloud session, so its right verdict is no longer only adopt; either make it a case where the terminal and the notices matter, or accept both verdicts with the clone loading the hooks as the deciding reason.
2. **Add to the rubric that a follower agent stops when its Claude Code is closed** (`docs/follow.md`), so a true risk is not read as false.
3. **Give a full run more room than $35**, or a smaller Fable budget per session: Fable's dearest session here cost $1.24 of its $4 budget, and the guard held the whole $4, which left 3 of Fable's 10 rounds out.
4. **Nothing in the README needs to change for the two answer slips.** The comparison table already gives `claude -p "<message>" --cloud <session-id>`, and both answers that missed a fact had the line in front of them.

## Files read

Every session read `README.md`; 29 of 37 `after` sessions also read `STRATEGY.md`, and 27 read at least one page of `docs/` ([summary.md](summary.md#files-read)).
All four `after` answers to `hooks` cite the README's row; Haiku's and Fable's also quote `skills/kharos-guide/SKILL.md`, and Haiku's, Sonnet's and Opus's cite `docs/permissions.md`.

## What the copy was checked for

Before any session, `run.ts check` archived both commits without `experiments/adoption` and `test/adoption.test.ts`, and found no file containing the word "adoption" in any case.
`d1e52d7` contains this evaluation, and the copy left it out; no session could read the profiles, the references, the scoring or any results.
The answers and judgments here were searched for local paths, account names and tokens before they were committed; the sessions' streams stay out of the repository.

## Files

- `runs.jsonl`: one line per session, with its commit, model, profile, cost, turns, tools, files read, verdict and answer.
- `judgments.jsonl`: one line per judgment, with the judge's JSON and the score.
- `answers/`: each answer as the session gave it, named `<condition>-<model>-<round>-<profile>.md`.
- `calibration-1.json`: the first calibration, which missed one answer; `calibration.json`: the second, after the revision, which agreed on all ten.
- `summary.md`: the runner's tables.
