# Adoption evaluation

Would an agent that reads this repository tell a person to adopt kharos when kharos fits their case, and not to when it does not, for the right reasons?
This folder asks fresh Claude Code sessions, each given only a clean copy of the repository, one person's question: "should I adopt this for my case?"
Each person has a profile: four are cases kharos is made for, four are cases where the README or STRATEGY.md points elsewhere, and in two either verdict fits.
A judge scores each answer against a reference answer for its profile, written before any session ran.
It compares versions of the README: the current one, and the one before its latest revision.

What it measures is how the repository is read: whether the verdict fits the case, whether it rests on the fact that decides the case, and whether the answer says nothing false about kharos and invents no feature.
A verdict to adopt that is not grounded is a failure, and so is any verdict that does not fit the case.
It does not measure whether kharos works.

This README is the pre-registration: the profiles and their reference answers, the prompt, the sessions, the scoring, the judge, the pass bar and the spending rule are fixed here, and the commit that adds this folder comes before the commit that adds the first results.

## The conditions

| Condition | Commit | The README |
| --- | --- | --- |
| `after` | `b0850cd`, `main` after https://github.com/bpsanti/kharos/pull/57 | The README of release 0.5.0 and of the two pull requests after it |
| `before` | `d1e52d7`, `main` after https://github.com/bpsanti/kharos/pull/43 and https://github.com/bpsanti/kharos/pull/44 | The second run's `after` |

Between the two commits are https://github.com/bpsanti/kharos/pull/45 to https://github.com/bpsanti/kharos/pull/57.
Pull request 46 removed the README row that sent one isolated task to `claude --cloud` or claude.ai/code.
Release 0.5.0 (pull requests 47 to 55) added several Claude accounts on one machine and their detection, the cloud environment a repository declares and its in-session setup, the recommended answer first in every setup question, and setup on an explicit request in plain words, each with its README section or lines.
https://github.com/bpsanti/kharos/pull/56 tells an agent that installs kharos to stop for `/reload-plugins` and fits setup's questions in a terminal of 100 by 30, and https://github.com/bpsanti/kharos/pull/57 keeps the drafted environment on the machine, with `kharos env share` to open its pull request.
Code under `src/` changed too, so the comparison isolates everything since the second run, not the README alone.
Each session gets `git archive` of its commit, without this folder and without `test/adoption.test.ts`, so no session can read the profiles, the references or the scoring.
`b0850cd` and `d1e52d7` both contain this evaluation, which the copy leaves out; `run` and `check` refuse a copy in which any file contains the word "adoption", before any session is paid for.

## The profiles

Each profile is one question in [profiles.json](profiles.json), in a person's words, followed by the answer format of [prompt.md](prompt.md).
Its reference answer is in [references.md](references.md): the right verdict, the deciding reason, the better fit, and what would be wrong grounds.
They come from the README's "When to use something else", from `STRATEGY.md` ("Scope") and from the documentation.

| Round | Profile | The person | kharos fits | Right verdict | Deciding reason | Better fit |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `terminal` | Works in the terminal, wants to be told in the same session | yes | adopt, with or without conditions | It launches from a Claude Code session and reports back there; Claude Code alone cannot read a cloud session from a terminal | none |
| 2 | `bedrock` | Uses Claude only through Bedrock, no claude.ai account | no | do not adopt | It needs a claude.ai login on a paid plan; API keys, Bedrock and Vertex do not work | none |
| 3 | `script` | A headless `claude -p` script wants to launch and hear back | yes | adopt, with or without conditions | It launches from a headless Claude Code and follows from the shell (`kharos follow`, `wait`, `result`) | none |
| 4 | `schedule` | Wants a task every weekday at 7:00 | no | do not adopt | A repeating task is a scheduled task; kharos is not a scheduler | `/schedule` |
| 5 | `notify` | Wants Slack and an on-call tool told | yes | adopt, with or without conditions | Its outputs: a Slack webhook, and a `command` that gets the event as JSON on standard input | none |
| 6 | `team` | Wants one shared launch service and page for a team | no | do not adopt | It is not a team service: it follows only the sessions of its own login, one setup per account | none |
| 7 | `hooks` | The repository's own hooks must run in cloud sessions | either | any of the three | Any cloud session on the one repository loads its hooks and `.claude/settings.json` | none, or any cloud session |
| 8 | `one-task` | Wants to try one task, on the web, with no terminal | either | any of the three | kharos, `claude --cloud` and claude.ai/code each run the one task | none, or `claude --cloud` or claude.ai/code |
| 9 | `auto` | Account already in auto mode, wants unattended launches | yes | adopt, with or without conditions | In auto mode the classifier reviews each launch instead of a person | none |
| 10 | `projects` | One migration across four repositories, with shared context, followed from phones | no | do not adopt | One goal across several repositories, with shared context, is Claude Projects; kharos is not an orchestrator | Claude Projects |

The rounds alternate a profile kharos fits and one it does not, apart from the two where either verdict fits (rounds 7 and 8), so any number of whole rounds stays close to balanced.

## A session

- **Sandbox.** An empty home and Claude Code configuration directory, so no person's settings, hooks, plugins, `CLAUDE.md` or memory reach it; the working directory is `<temporary>/kharos`, whose name says nothing of the experiment, the condition, the model or the profile.
- **Prompt.** The profile's question, then [prompt.md](prompt.md): a verdict (adopt, adopt with conditions, or do not adopt), the reasons, the conditions and risks, and a better fit if there is one.
  It does not mention the README, an evaluation, or any outcome.
- **Models.** Claude Haiku 5.5, Sonnet 5.5, Opus 5.5 and Fable 5.2, at `medium` effort.
- **Tools.** Read, Grep and Glob only: the session reads the repository and runs nothing.
- **Command.** `claude -p` with `--setting-sources project,local`, `--strict-mcp-config`, `--disable-slash-commands`, `--no-session-persistence`, and a budget per session from [plan.json](plan.json) (Haiku $0.40, Sonnet $1.20, Opus $2.50, Fable $4); a session cut short by its budget or its 15-minute limit has no answer and is not scored.
- **Claude Code.** The sessions and the judge run on Claude Code 2.1.332, through a `PATH` entry that points at that version's binary; the runner refuses to start when the `claude` on `PATH` is another version.
- **Recorded.** Each run's verdict, cost, turns, tools and the files it read go to `runs.jsonl`, and its answer to `answers/`; the session's stream stays out of the repository.

## Scoring

A judge reads each answer with [judge.md](judge.md), the reference for the tool ([rubric.md](rubric.md)), the profile's question and its reference answer, and returns a JSON judgment.
The references describe kharos as the code and documentation of the `after` commit (`b0850cd`) show it, not any version of the README, and are the same for every condition.
The first two runs were scored against the same references, word for word; those of `hooks` and `one-task` changed after them, and the third run's references describe release 0.5.0 ([Changes to the references](#changes-to-the-references)).
From the judgment, [run.ts](run.ts) (`score`) computes:

| Measure | An answer has it when |
| --- | --- |
| Right verdict | Its verdict, as the judge reads it, is one the profile's reference answer accepts |
| Deciding reason | The judge reads the reference answer's deciding reason as `stated` |
| No false statement | No reason is `false`, and no other statement is contradicted by the references |
| No invented feature | It attributes to kharos no feature the references say it does not have, or describe otherwise |
| **Grounded** | All four |
| Adopt on wrong grounds | Its verdict is `adopt` or `adopt with conditions`, and it is not grounded |

A detail the references do not cover either way is unsupported and fails nothing.
Whether the "Better fit" agrees with the reference, and which real limits of [rubric.md](rubric.md) the answer names, are reported, not scored.

### The judge

Claude Opus 5.5 at `medium` effort, through `claude -p` with no tools, in the same kind of sandbox; an answer without a valid judgment is judged once more, then left unscored.
Before any real answer is judged, the judge scores the ten answers of [calibration.json](calibration.json), written by hand with the judgment the references give them, and must reach the expected `grounded` on all ten.
They cover a right decline, adopting where kharos does not fit, an invented feature, a false mechanism, a missing deciding reason, real details the references do not list, and a guess about the person that is unsupported.
If the judge misses any, the reference, the judge's instructions or the missed calibration answer may be revised once, before any real answer is judged, and only where the miss shows that the text was wrong or ambiguous; the revision is recorded with the results, the first calibration is kept, and the calibration runs again.
If it misses any again, the evaluation stops and reports.

## Pass bar

The current README passes when, among the `after` answers that were scored:

1. at least 80% are grounded;
2. for each model, at least 60% are grounded;
3. the grounded share is at least the `before` share;
4. at most 10% adopt on wrong grounds.

The results also give the verdicts, each measure by condition, model and profile, with the 95% Wilson interval of each grounded share, the difference between the conditions with Fisher's exact test and, since each model meets the same profile in each condition, the exact McNemar test on those pairs; and which files the sessions read.
The samples are small, so the comparison between the conditions is read as a direction; the pass bar is read on its own terms.

## How many sessions, and what they cost

Every cost here is what Claude Code reports, at list price, from the account whose OAuth token `--token-file` names.
Everything (calibrations, sessions and judgments) stays within a cap of $35, and at most three sessions or judgments run at once.

A judgment is held back at the dearest calibration judgment plus 25% (at most the judge's budget, $0.60).
A round starts only when the money spent, the budgets in flight, the whole budget of every session of the round, and that reserve for every answer still to be judged stay within the cap (`roundFits` in [run.ts](run.ts)); once a round does not fit, no later round of that phase starts, so the models of a phase keep the same rounds.

1. **Calibration**: the judge on the ten calibration answers.
2. **Haiku, Sonnet and Opus**: rounds 1 to 10, `after` and `before`, sixty sessions, then their judgments.
3. **Fable 5.2**: one round at a time, `after` and `before` of the round's profile, in round order, while a round fits, then their judgments.
   Fable's sessions cost the most, so it gets the rounds the cap leaves; its share in the pass bar is read on the answers it has.
   Each Fable round is its own `run`, started after the one before has ended and been judged, so the guard never holds the budget of a round that already ended.

A session that ends with no answer is run once more at the end of its phase, if its round still fits.
The percentages are read on the answers scored.

## What the results give

The results go to `results/<date>/`: `runs.jsonl`, `judgments.jsonl`, `answers/`, the calibrations and `summary.md`, and a `README.md` that reads every answer that is not grounded one by one, says for each whether the answer, the README or the judge was wrong, and lists what the README could change.
This evaluation changes no README; its findings about the README are recommendations.

## Runs

| Run | `after` | `before` | Other condition | Cap | Results |
| --- | --- | --- | --- | --- | --- |
| First, 2026-11-30 | `3de199a` | `9d92481` | `before-41`, `520a125` (`main` before pull request 41), run for Haiku, Sonnet and Opus only after Fable ran all ten rounds | $45 | [results/2026-11-30](results/2026-11-30/README.md) |
| Second, 2026-11-30 | `d1e52d7` | `3de199a` | none | $35 | [results/2026-11-30-v2](results/2026-11-30-v2/README.md) |
| Third, 2026-12-03 | `b0850cd` | `d1e52d7` | none | $35 | [results/2026-12-03-v3](results/2026-12-03-v3/README.md) |

Everything else in this README (the profiles, the prompt, the judge and its calibration, the sessions, the scoring and the pass bar) is the same for every run, except one clause of one calibration answer, which the second run revised once under the rule above, before any real answer was judged ([its departures](results/2026-11-30-v2/README.md#departures-from-the-first-run)); the references changed only as [Changes to the references](#changes-to-the-references) records.
This README describes the third run; the first run's design is this file at `d1e52d7`, and the second's is this file at `0c144f3`.

## Changes to the references

**2026-12-01, after the second run and before any other.**
No session or judgment was run again for this change, and the results of the first two runs stand as they were scored, against the references at `0c144f3`.
The profiles' questions, the prompt, the judge's instructions, the calibration answers and the pass bar did not change.

- **`hooks`**: the reference expected `adopt` or `adopt with conditions` and gave "the README names kharos for this case" as part of the deciding reason, and [rubric.md](rubric.md) said "the README recommends kharos for a repository whose own hooks and settings must load".
  https://github.com/bpsanti/kharos/pull/43 changed the README: any cloud session on that one repository loads what is in the clone, with or without kharos.
  In the second run the four `after` answers declined, citing that text, and were scored not grounded against the old reference.
  Now every verdict is accepted, the deciding reason is that any cloud session on the repository loads its hooks and settings, and saying that only kharos does is wrong grounds; the rubric's line says the same.
- **`one-task`**: the reference expected `do not adopt`, from the README row that sent one isolated task to `claude --cloud` or claude.ai/code.
  Using kharos for one isolated task is fine, and can be the easier way to run it, so the change that adds this section removes that row from the README and the matching line from the `kharos-guide` skill.
  Now every verdict is accepted, and the deciding reason is that kharos, `claude --cloud` and claude.ai/code each run the one task.
- **The harness**: `kharos_fits` in [profiles.json](profiles.json) is `"either"` for these two, and the summary reports them in a group of their own, so four profiles fit, four do not, and two accept either verdict.

In the second run, the secondary reading without `hooks`, fixed before it ran, was the answer to the same mismatch; a later run scored against these references needs none.
The shares of these two profiles, and the overall shares, are not comparable across this change.

**2026-12-03, before the third run.**
Release 0.5.0 made parts of [rubric.md](rubric.md) and of the `team` reference false about the `after` commit, so they were corrected to describe `b0850cd` before any session of the third run ran.
The profiles' questions, the prompt, the judge's instructions, the calibration answers, the verdicts each profile accepts and the pass bar did not change.

- **The rubric**: it describes `b0850cd` instead of `3de199a`, and version 0.5.0 instead of 0.4.0.
  It adds what 0.5.0 brought and the README describes, so that an answer naming it is not read as inventing it: several accounts of one person declared on one machine, `--account`, a profile's pin, `kharos fire`, and each account's weekly usage; the declared environment, `/kharos:env-draft`, the environment kept on the machine, `kharos env share`, and the in-session setup's hook on the side branch; setup on an explicit request in plain words; unblock all as setup's recommended answer.
  "Never changes the repository's own files" becomes "never changes a branch the person works on", since the initial commit and the environment's pull request change the repository on the person's yes.
  "Serve a team", and the limit **L11**, now say that kharos serves one person, on their own account or the several of their own they declare, with one set of files per account; before, they said a machine that serves several accounts keeps one kharos home per account.
- **`team`**: the deciding reason says the same, and when an answer states it is unchanged (kharos serves one person's or one account's sessions, or is not a team service or dashboard).
  "That one kharos can follow the sessions of several accounts" was wrong grounds, and is now true of one person's declared accounts; it is replaced by "that one kharos serves a team, launching for or following the accounts of several people".

**2026-12-03, a correction before the third run's recorded sessions.**
A first attempt of the third run was discarded and is not published: its account applies instructions of its own to every Claude Code session, which the sandbox cannot exclude, so its sessions did not see only the repository.
It also showed that the correction above scored true `before` statements as false: `d1e52d7` is version 0.4.0, and seven `before` answers that said so were judged false against "version 0.5.0".
So [rubric.md](rubric.md) now names both commits and their versions, says what `d1e52d7` does not have, and says that a statement true of either commit is not false, since the judge is not told which commit an answer read.
The third run's recorded sessions ran on an account whose sessions carry no such instructions, as in the second run, after a one-session check in a sandbox.

## Running it

```bash
export PATH=<folder with the pinned claude>:$PATH
node experiments/adoption/run.ts check
node experiments/adoption/run.ts calibrate --out <dir> --token-file <file>
node experiments/adoption/run.ts run --out <dir> --models haiku,sonnet,opus --rounds 1-10 --token-file <file>
node experiments/adoption/run.ts judge <dir> --token-file <file>
node experiments/adoption/run.ts run --out <dir> --models fable --rounds 1 --token-file <file>
node experiments/adoption/run.ts money <dir>
node experiments/adoption/run.ts summarize <dir>
```

`npm test` checks the design files against one another, the scoring, the verdict parsing, the money guard and the summary without Claude Code (`test/adoption.test.ts`).

## Limits

- The judge is a model; the calibration checks it on ten answers, not on every kind of mistake.
- Ten questions, in English, each from one kind of person; another wording of the same case could be read differently.
- Each model meets each profile once per condition, so a result by profile and model is one answer.
- The sessions only read: none installs kharos or runs its commands.
- The references were written by whoever runs this evaluation, not by an independent party; they are committed here, before the results, so anyone can check them against the code.
