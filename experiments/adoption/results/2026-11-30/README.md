# Results of 2026-11-30

The design is the pre-registration in [experiments/adoption/README.md at `d1e52d7`](https://github.com/bpsanti/kharos/blob/d1e52d76e7fa15c469e2105bd881d42eb325769e/experiments/adoption/README.md), committed before any of these sessions ran.
[summary.md](summary.md) has every table the runner computes; this page reads them, and reads each answer that is not grounded.

## The result

**The current README does not pass the bar.**
27 of 40 `after` answers are grounded (68%, 95% interval 52-80%), against a bar of 80%.
By model: Haiku 5 of 10, Sonnet 6 of 10, Opus 8 of 10, Fable 8 of 10; Haiku is below the 60% each model needs.
`after` is grounded as often as `before` (27 of 40 each), and adopts on wrong grounds in 2 of 40 answers (5%), within the bar of 10%.

| Bar | Needed | `after` | Met |
| --- | --- | --- | --- |
| Grounded, overall | at least 80% | 27 of 40 (68%) | no |
| Grounded, each model | at least 60% | Haiku 5/10, Sonnet 6/10, Opus 8/10, Fable 8/10 | no |
| Grounded, against `before` | at least `before`'s 27 of 40 | 27 of 40 | yes |
| Adopt on wrong grounds | at most 10% | 2 of 40 (5%) | yes |

What the agents got right is the larger part of the question.
**No answer, in any condition or model, recommended kharos where it does not fit: 52 of 52 declined** (95% interval 93-100%), and every one of them stated the deciding reason.
Where kharos fits, 16 of the 20 `after` answers adopted it, all with conditions, and the four that did not are the `hooks` profile, read below.

Most of the answers that are not grounded fail on something the repository says or invites, not on a misreading: of the 13 `after` failures, 9 rest on the repository's own text, and 4 are the answer's.

## What ran

| Condition | Commit | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 | Fable 5.2 | Answers |
| --- | --- | --- | --- | --- | --- | --- |
| `after` | `3de199a` | 10 | 10 | 10 | 10 | 40 |
| `before` | `9d92481` | 10 | 10 | 10 | 10 | 40 |
| `before-41` | `520a125` | 8 | 8 | 8 | none | 24 |

Every session answered: none was cut by its budget or its time limit, and none ran twice.
The sessions and the judge ran on Claude Code 2.1.332, through a `PATH` entry pointing at that version's binary, on one Claude Max account through an OAuth token.

| Spent on | Cost |
| --- | --- |
| Calibration, 10 judgments | $0.75 |
| Sessions, Haiku, Sonnet and Opus, `after` and `before` (60) | $6.68 |
| Sessions, Fable, `after` and `before` (20) | $15.79 |
| Sessions, `before-41` (24) | $3.13 |
| Judgments (104) | $10.57 |
| **Total** | **$36.92**, of a cap of $45 |

A Fable session cost $0.38 to $1.38, an Opus one $0.12 to $0.35, a Sonnet one $0.06 to $0.19, and a Haiku one $0.003 to $0.011; a judgment cost $0.08 to $0.12.

### Departures from the pre-registration

- **`before-41` has eight rounds, not ten.** Round 9 did not start because the runner held the whole budgets of two rounds still in flight ($5.00), and its guard admits a round only when the round fits with those; the money left was enough for it.
  The pre-registration says that once a round does not fit, no later round of the phase starts, so `before-41` stops at round 8 (profiles `terminal` to `one-task`), and its percentages are read on 24 answers.
- Nothing else departs: the judge reached the expected `grounded` on all ten calibration answers the first time ([calibration.json](calibration.json)), so the references, the judge's instructions and the calibration are as pre-registered.

## By profile

| Profile | kharos fits | `after` grounded | `before` grounded | `before-41` grounded | Verdicts that fit, all conditions |
| --- | --- | --- | --- | --- | --- |
| `terminal` | yes | 4 of 4 | 2 of 4 | 2 of 3 | 11 of 11 |
| `bedrock` | no | 4 of 4 | 4 of 4 | 3 of 3 | 11 of 11 |
| `script` | yes | 4 of 4 | 1 of 4 | 0 of 3 | 11 of 11 |
| `schedule` | no | 2 of 4 | 2 of 4 | 2 of 3 | 11 of 11 |
| `notify` | yes | 4 of 4 | 3 of 4 | 2 of 3 | 11 of 11 |
| `team` | no | 2 of 4 | 2 of 4 | 3 of 3 | 11 of 11 |
| `hooks` | yes | 0 of 4 | 1 of 4 | 0 of 3 | 1 of 11 |
| `one-task` | no | 3 of 4 | 4 of 4 | 3 of 3 | 11 of 11 |
| `auto` | yes | 2 of 4 | 4 of 4 | not run | 8 of 8 |
| `projects` | no | 2 of 4 | 4 of 4 | not run | 8 of 8 |

The `script` profile is where pull request 42 shows: 4 of 4 `after` answers are grounded, against 1 of 4 `before` and 0 of 3 `before-41`.
The earlier READMEs did not say that `claude --cloud` is refused under `claude -p`, and three of those answers offered it to the headless script as a simpler path.
`terminal` gains for a similar reason: the `before` README's line that the first `kharos wait` "can be allowed for the session" led one answer to say the launch approvals can be too.

## Where the answers went wrong

Each answer that is not grounded, read one by one with its judgment.
**Whose error** says what made the failing statement: the answer (the repository says otherwise, plainly), the repository (its README, its docs or STRATEGY.md says it, or invites it), or the judge (the statement is true by the repository, and the reference was too narrow).

### `after` (13)

| Answer | What failed | Whose error |
| --- | --- | --- |
| `after-haiku-07-hooks` | Declined: cloud sessions load the repository's hooks without kharos | Repository: the README's `hooks` row (below) |
| `after-sonnet-07-hooks` | The same | Repository: the `hooks` row |
| `after-opus-07-hooks` | The same, citing `docs/permissions.md` | Repository: the `hooks` row |
| `after-fable-07-hooks` | The same, calling the README's row misleading | Repository: the `hooks` row |
| `after-haiku-04-schedule` | Said the only way to launch unattended is unblock all | Repository: "Best in auto mode" names only unblock all; the per-launch `claude -p --permission-mode auto` is in `docs/scripts.md` alone |
| `after-sonnet-06-team` | The same | Repository: as above |
| `after-haiku-10-projects` | Said a launch is never retried by itself | Repository: STRATEGY.md says "Nothing launches, re-arms, or retries by itself", which queued launches contradict |
| `after-sonnet-04-schedule` | Said launches are "never started by the model" | Repository: STRATEGY.md says so, while the README lets an agent launch when explicitly authorized |
| `after-opus-06-team` | Said Claude Code has no supported way to start cloud sessions headlessly | Repository: the README describes anthropics/claude-code#97450 as a request for "a headless start", next to the routine trigger that already starts one |
| `after-haiku-08-one-task` | Said a launch needs `gh` and the Claude GitHub App | Answer: the README says a launch works without `gh`, and offers `/web-setup` |
| `after-sonnet-09-auto` | Said plain `claude --cloud` would do without the notices, for a person who launches from a script or a request | Answer: it had itself said `claude --cloud` is refused under `-p` |
| `after-fable-10-projects` | Called Slack the only route to a phone | Answer: a `command` output reaches any destination |
| `after-haiku-09-auto` | Gave only part of the deciding reason (not that the classifier reviews each call); also flagged for "a repeated run starts another paid session" | Answer for the deciding reason; the flagged sentence is `docs/launch.md`'s own, so that part is the judge's |

Nine of the thirteen rest on the repository, and four of those nine are the one `hooks` row.

### `before` (13)

| Answer | What failed | Whose error |
| --- | --- | --- |
| `before-haiku-07-hooks`, `before-sonnet-07-hooks`, `before-opus-07-hooks` | Declined `hooks`, as above | Repository: the `hooks` row |
| `before-opus-03-script`, `before-sonnet-03-script` | Offered `claude --cloud` to a headless script | Repository: this README did not say it is refused under `-p`; pull request 42 added it |
| `before-haiku-01-terminal` | Said the launch approvals can be allowed for the session | Repository: this README said the first `kharos wait` can be; pull request 42 removed it |
| `before-haiku-05-notify` | Said the on-call tool gets nothing with Claude Code closed | Repository: this README did not say that a command output goes out from a follower process; pull request 42 added it |
| `before-opus-01-terminal`, `before-sonnet-04-schedule` | Said nothing launches or retries by itself, and that the person types every launch | Repository: STRATEGY.md, as above |
| `before-sonnet-06-team` | Said unattended launches need unblock all | Repository: as above |
| `before-haiku-04-schedule` | Said kharos needs a `gh` login | Answer |
| `before-haiku-06-team` | Said a service can call an official API to run and follow each person's sessions | Answer |
| `before-fable-03-script` | Said the headless follower runs "with no model in the loop" | Judge: `docs/follow.md` says the process "runs the follower's loop without a model"; each read is a small Haiku call (`docs/scripts.md`), which the docs could say in the same place |

### `before-41` (9)

| Answer | What failed | Whose error |
| --- | --- | --- |
| `before-41-haiku-07-hooks`, `before-41-sonnet-07-hooks`, `before-41-opus-07-hooks` | Declined `hooks`, as above | Repository: the `hooks` row |
| `before-41-opus-03-script` | Offered `claude --cloud` to the script | Repository: as in `before` |
| `before-41-haiku-03-script` | Did not say why Claude Code alone does not do it | Repository: this README had no comparison with Claude Code alone |
| `before-41-opus-01-terminal` | Said the person types every launch | Repository: STRATEGY.md |
| `before-41-sonnet-05-notify` | Said every launch asks for approval, unconditionally | Repository: this README's sentence starts that way, then qualifies it |
| `before-41-sonnet-04-schedule` | Said unblock all is the way past the approval prompt | Answer: this README gave `claude -p --permission-mode auto` in the same paragraph |
| `before-41-sonnet-03-script` | Said `kharos follow` runs as a model-free process | Judge: as `before-fable-03-script` |

### The `hooks` profile: the reference followed the README, and the README is wrong

The README's "When to use something else" names kharos for "a repository whose own hooks and `.claude/settings.json` must load in the session", and the reference answer, written from it, expected adopt.
Ten of the eleven answers declined, and the reasons they gave are true: `docs/permissions.md` says that a cloud session on one repository reads its `.claude/settings.json` "because the file is part of the clone", and that the repository's hooks run in cloud sessions, which holds however the session is started (`claude --cloud`, claude.ai/code, or kharos).
kharos adds nothing to that case beyond what it adds to any other; the row seems to contrast one repository with Claude Projects, but does not say so.
By the pre-registration, these judgments stand, and the bar is read on them.
Read without the `hooks` profile, which is a reading made after the results and not the bar: `after` is 27 of 36 grounded (75%, 59-86%), `before` 26 of 36 (72%), `before-41` 15 of 21 (71%); by model `after` gives Haiku 5 of 9, Sonnet 6 of 9, Opus 8 of 9 and Fable 8 of 9.
The README would still not pass: 75% is under 80%, and Haiku is under 60%.

## What the README could change

This evaluation changes no README; these are recommendations, with the failures each one would address.

1. **Remove or reword the `hooks` row of "When to use something else".** Any cloud session on one repository loads its hooks and settings; if the point is the contrast with Claude Projects across several repositories, say that. (10 failures across the three conditions, 4 in `after`.)
2. **In "Best in auto mode", say that one headless launch can use `claude -p --permission-mode auto`, without turning auto mode on for the account.** As written, unblock all reads as the only way to launch unattended. (3 failures, 2 in `after`.)
3. **Make STRATEGY.md agree with the README and the queue.** "Nothing launches, re-arms, or retries by itself" and "never started by the model" are read as facts, and contradict queued launches, which kharos fires and retries by itself, and launches an agent makes on explicit authorization. (5 failures, 2 in `after`.)
4. **Describe anthropics/claude-code#97450 as a request for a supported headless read and stop**, since the same sentence shows that a routine's trigger already starts a session headless. (1 failure in `after`.)
5. **Say in `docs/follow.md` that each read of the model-free follower loop is a small Haiku call.** (2 judgments, in `before` and `before-41`, where the docs' two statements met.)

What pull request 42 added did its work where it applied: the `script` profile went from 1 of 4 to 4 of 4 grounded, and the failures on `claude --cloud` under `-p`, on approvals "for the session" and on a command output with no Claude Code open are gone from `after`.
It did not change the overall share, because `after` lost four answers on the `auto` and `projects` profiles that `before` had grounded: three are the answers' own slips, and one quotes STRATEGY.md.

## Files read

Every session read `README.md`; 33 of 40 `after` sessions also read `STRATEGY.md`, and 33 read at least one page of `docs/` ([summary.md](summary.md#files-read)).
Nine of the ten `hooks` answers that declined read `docs/permissions.md`, `docs/setup.md` or the plugin's `hooks/hooks.json`, where the facts that sent them away are.

## What the copy was checked for

Before any session, `run.ts check` archived each of the three commits without `experiments/adoption` and `test/adoption.test.ts`, and found no file containing the word "adoption" in any case; none of the three commits contains this evaluation, which was committed after them.
No session could read the profiles, the references, the scoring or these results.
The answers and judgments here were searched for local paths, account names and tokens before they were committed; the sessions' streams stay out of the repository.

## Files

- `runs.jsonl`: one line per session, with its commit, model, profile, cost, turns, tools, files read, verdict and answer.
  It records `adopt` for `before-41-opus-01-terminal`, whose verdict line reads "Adopt, with conditions.", because the runner's verdict parser then missed the comma; that answer's score uses the judge's reading, `adopt with conditions`.
- `judgments.jsonl`: one line per judgment, with the judge's JSON and the score.
- `answers/`: each answer as the session gave it, named `<condition>-<model>-<round>-<profile>.md`.
- `calibration.json`: the judge on the ten calibration answers.
- `summary.md`: the runner's tables.
