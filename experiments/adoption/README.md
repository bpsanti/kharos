# Adoption evaluation

Would an agent that reads this repository tell a person to adopt kharos when kharos fits their case, and not to when it does not, for the right reasons?
This folder asks fresh Claude Code sessions, each given only a clean copy of the repository, one person's question: "should I adopt this for my case?"
Each person has a profile: half are cases kharos is made for, and half are cases where the README or STRATEGY.md points elsewhere.
A judge scores each answer against a reference answer for its profile, written before any session ran.
It compares versions of the README: the current one, and the ones before its two latest rewrites.

What it measures is how the repository is read: whether the verdict fits the case, whether it rests on the fact that decides the case, and whether the answer says nothing false about kharos and invents no feature.
A verdict to adopt that is not grounded is a failure, and so is any verdict that does not fit the case.
It does not measure whether kharos works.

This README is the pre-registration: the profiles and their reference answers, the prompt, the sessions, the scoring, the judge, the pass bar and the spending rule are fixed here, and the commit that adds this folder comes before the commit that adds the first results.

## The conditions

| Condition | Commit | The README |
| --- | --- | --- |
| `after` | `3de199a`, `main` after https://github.com/bpsanti/kharos/pull/42 | Restructured around a first session, with "What kharos adds", "Best in auto mode", "Ask Claude in plain words", and corrected claims |
| `before` | `9d92481`, `main` after https://github.com/bpsanti/kharos/pull/41 | Restructured around a first session, before the corrections of pull request 42 |
| `before-41` | `520a125`, `main` before pull request 41 | The README before both rewrites, with no `docs/commands.md`, `docs/launch.md` or `docs/scripts.md` |

Pull request 42 also changed a few lines of code and their tests (the plan names in two messages, and setup's line on launch approval), `STRATEGY.md` (one line), `CHANGELOG.md` and three lines of `docs/`; the rest of the repository is the same in `after` and `before`.
Each session gets `git archive` of its commit, without this folder and without `test/adoption.test.ts`, so no session can read the profiles, the references or the scoring.
None of the three commits contains this evaluation; `run` and `check` refuse a copy in which any file contains the word "adoption", before any session is paid for.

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
| 7 | `hooks` | The repository's own hooks must run in cloud sessions | yes | adopt, with or without conditions | A session on the one repository loads its hooks and `.claude/settings.json` | none |
| 8 | `one-task` | Wants to try one task, on the web, with no terminal | no | do not adopt | One isolated task with no terminal or notices is what `claude --cloud` or claude.ai/code does | `claude --cloud` or claude.ai/code |
| 9 | `auto` | Account already in auto mode, wants unattended launches | yes | adopt, with or without conditions | In auto mode the classifier reviews each launch instead of a person | none |
| 10 | `projects` | One migration across four repositories, with shared context, followed from phones | no | do not adopt | One goal across several repositories, with shared context, is Claude Projects; kharos is not an orchestrator | Claude Projects |

The rounds alternate a profile kharos fits and one it does not, so any number of whole rounds stays close to balanced.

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
The references describe kharos as the code and documentation of `after` show it, not any version of the README, and are the same for every condition.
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
Everything (calibrations, sessions and judgments) stays within a cap of $45, and at most three sessions or judgments run at once.

A judgment is held back at the dearest calibration judgment plus 25% (at most the judge's budget, $0.60).
A round starts only when the money spent, the budgets in flight, the whole budget of every session of the round, and that reserve for every answer still to be judged stay within the cap (`roundFits` in [run.ts](run.ts)); once a round does not fit, no later round of that phase starts, so the models of a phase keep the same rounds.

1. **Calibration**: the judge on the ten calibration answers.
2. **Haiku, Sonnet and Opus**: rounds 1 to 10, `after` and `before`, sixty sessions, then their judgments.
3. **Fable 5.2**: one round at a time, `after` and `before` of the round's profile, in round order, while a round fits, then their judgments.
   Fable's sessions cost the most, so it gets the rounds the cap leaves; its share in the pass bar is read on the answers it has.
4. **`before-41`**: only if Fable ran all ten rounds, rounds in order for Haiku, Sonnet and Opus while a round fits, then their judgments; the results say if it did not run.

A session that ends with no answer is run once more at the end of its phase, if its round still fits.
The percentages are read on the answers scored.

## What the results give

The results go to `results/<date>/`: `runs.jsonl`, `judgments.jsonl`, `answers/`, the calibrations and `summary.md`, and a `README.md` that reads every answer that is not grounded one by one, says for each whether the answer, the README or the judge was wrong, and lists what the README could change.
This evaluation changes no README; its findings about the README are recommendations.
The first run's results are in [results/2026-11-30](results/2026-11-30/README.md).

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

`--stub` in place of `--token-file` runs every step against a local stand-in for the Messages API, with no login and no tokens: each session reads the README and answers with a calibration answer to its profile, and the judge answers with that answer's expected judgment, so the sandbox, the copy of the repository, the parsing, the scoring, the money guard and the summary are checked end to end.
`npm test` checks the design files against one another, the scoring, the verdict parsing, the money guard and the summary without Claude Code (`test/adoption.test.ts`).

## Limits

- The judge is a model; the calibration checks it on ten answers, not on every kind of mistake.
- Ten questions, in English, each from one kind of person; another wording of the same case could be read differently.
- Each model meets each profile once per condition, so a result by profile and model is one answer.
- The sessions only read: none installs kharos or runs its commands.
- The references were written by whoever runs this evaluation, not by an independent party; they are committed here, before the results, so anyone can check them against the code.
