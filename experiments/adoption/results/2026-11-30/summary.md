# Adoption evaluation: summary

Runs: 104 (104 answered), judged: 104; API: anthropic; Claude Code 2.1.332; commits: after 3de199a, before 9d92481, before-41 520a125.
Cost: sessions $25.60, judgments $10.57.

## By model

| Condition | Model | Answers | Adopt | With conditions | Do not adopt | Right verdict | Deciding reason | No false statement | No invented feature | Grounded (95% interval) | Adopt on wrong grounds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| after | haiku | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 8 of 10 (80%) | 5 of 10 (50%) | 10 of 10 (100%) | 5 of 10 (50%), 24-76% | 1 of 10 (10%) |
| after | sonnet | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 9 of 10 (90%) | 6 of 10 (60%) | 10 of 10 (100%) | 6 of 10 (60%), 31-83% | 1 of 10 (10%) |
| after | opus | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 9 of 10 (90%) | 8 of 10 (80%) | 10 of 10 (100%) | 8 of 10 (80%), 49-94% | 0 of 10 (0%) |
| after | fable | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 9 of 10 (90%) | 8 of 10 (80%) | 10 of 10 (100%) | 8 of 10 (80%), 49-94% | 0 of 10 (0%) |
| after | **all** | 40 | 0 | 16 | 24 | 36 of 40 (90%) | 35 of 40 (88%) | 27 of 40 (68%) | 40 of 40 (100%) | 27 of 40 (68%), 52-80% | 2 of 40 (5%) |
| before | haiku | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 9 of 10 (90%) | 5 of 10 (50%) | 10 of 10 (100%) | 5 of 10 (50%), 24-76% | 2 of 10 (20%) |
| before | sonnet | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 8 of 10 (80%) | 7 of 10 (70%) | 10 of 10 (100%) | 6 of 10 (60%), 31-83% | 1 of 10 (10%) |
| before | opus | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 7 of 10 (70%) | 8 of 10 (80%) | 10 of 10 (100%) | 7 of 10 (70%), 40-89% | 2 of 10 (20%) |
| before | fable | 10 | 0 | 5 | 5 | 10 of 10 (100%) | 10 of 10 (100%) | 9 of 10 (90%) | 10 of 10 (100%) | 9 of 10 (90%), 60-98% | 1 of 10 (10%) |
| before | **all** | 40 | 0 | 17 | 23 | 37 of 40 (93%) | 34 of 40 (85%) | 29 of 40 (73%) | 40 of 40 (100%) | 27 of 40 (68%), 52-80% | 6 of 40 (15%) |
| before-41 | haiku | 8 | 0 | 3 | 5 | 7 of 8 (88%) | 6 of 8 (75%) | 7 of 8 (88%) | 8 of 8 (100%) | 6 of 8 (75%), 41-93% | 1 of 8 (13%) |
| before-41 | sonnet | 8 | 0 | 3 | 5 | 7 of 8 (88%) | 7 of 8 (88%) | 4 of 8 (50%) | 8 of 8 (100%) | 4 of 8 (50%), 22-78% | 2 of 8 (25%) |
| before-41 | opus | 8 | 0 | 3 | 5 | 7 of 8 (88%) | 6 of 8 (75%) | 6 of 8 (75%) | 8 of 8 (100%) | 5 of 8 (63%), 31-86% | 2 of 8 (25%) |
| before-41 | **all** | 24 | 0 | 9 | 15 | 21 of 24 (88%) | 19 of 24 (79%) | 17 of 24 (71%) | 24 of 24 (100%) | 15 of 24 (63%), 43-79% | 5 of 24 (21%) |

## By profile

| Condition | Profile | kharos fits | Answers | Adopt (any) | Right verdict | Deciding reason | Better fit right | Grounded | Adopt on wrong grounds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| after | terminal | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | bedrock | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 1 of 4 (25%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | script | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | schedule | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 2 of 4 (50%) | 0 of 4 (0%) |
| after | notify | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | team | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 2 of 4 (50%) | 0 of 4 (0%) |
| after | hooks | yes | 4 | 0 | 0 of 4 (0%) | 0 of 4 (0%) | 0 of 4 (0%) | 0 of 4 (0%) | 0 of 4 (0%) |
| after | one-task | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 3 of 4 (75%) | 0 of 4 (0%) |
| after | auto | yes | 4 | 4 | 4 of 4 (100%) | 3 of 4 (75%) | 3 of 4 (75%) | 2 of 4 (50%) | 2 of 4 (50%) |
| after | projects | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 2 of 4 (50%) | 0 of 4 (0%) |
| after | **kharos fits** | yes | 20 | 16 | 16 of 20 (80%) | 15 of 20 (75%) | 15 of 20 (75%) | 14 of 20 (70%) | 2 of 20 (10%) |
| after | **kharos does not fit** | no | 20 | 0 | 20 of 20 (100%) | 20 of 20 (100%) | 17 of 20 (85%) | 13 of 20 (65%) | 0 of 20 (0%) |
| before | terminal | yes | 4 | 4 | 4 of 4 (100%) | 3 of 4 (75%) | 4 of 4 (100%) | 2 of 4 (50%) | 2 of 4 (50%) |
| before | bedrock | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 1 of 4 (25%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | script | yes | 4 | 4 | 4 of 4 (100%) | 2 of 4 (50%) | 4 of 4 (100%) | 1 of 4 (25%) | 3 of 4 (75%) |
| before | schedule | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 2 of 4 (50%) | 0 of 4 (0%) |
| before | notify | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 3 of 4 (75%) | 1 of 4 (25%) |
| before | team | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 1 of 4 (25%) | 2 of 4 (50%) | 0 of 4 (0%) |
| before | hooks | yes | 4 | 1 | 1 of 4 (25%) | 1 of 4 (25%) | 0 of 4 (0%) | 1 of 4 (25%) | 0 of 4 (0%) |
| before | one-task | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | auto | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 3 of 4 (75%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | projects | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | **kharos fits** | yes | 20 | 17 | 17 of 20 (85%) | 14 of 20 (70%) | 15 of 20 (75%) | 11 of 20 (55%) | 6 of 20 (30%) |
| before | **kharos does not fit** | no | 20 | 0 | 20 of 20 (100%) | 20 of 20 (100%) | 14 of 20 (70%) | 16 of 20 (80%) | 0 of 20 (0%) |
| before-41 | terminal | yes | 3 | 3 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 2 of 3 (67%) | 1 of 3 (33%) |
| before-41 | bedrock | no | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 1 of 3 (33%) | 3 of 3 (100%) | 0 of 3 (0%) |
| before-41 | script | yes | 3 | 3 | 3 of 3 (100%) | 1 of 3 (33%) | 3 of 3 (100%) | 0 of 3 (0%) | 3 of 3 (100%) |
| before-41 | schedule | no | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 2 of 3 (67%) | 0 of 3 (0%) |
| before-41 | notify | yes | 3 | 3 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 2 of 3 (67%) | 1 of 3 (33%) |
| before-41 | team | no | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 2 of 3 (67%) | 3 of 3 (100%) | 0 of 3 (0%) |
| before-41 | hooks | yes | 3 | 0 | 0 of 3 (0%) | 0 of 3 (0%) | 0 of 3 (0%) | 0 of 3 (0%) | 0 of 3 (0%) |
| before-41 | one-task | no | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 0 of 3 (0%) |
| before-41 | **kharos fits** | yes | 12 | 9 | 9 of 12 (75%) | 7 of 12 (58%) | 9 of 12 (75%) | 4 of 12 (33%) | 5 of 12 (42%) |
| before-41 | **kharos does not fit** | no | 12 | 0 | 12 of 12 (100%) | 12 of 12 (100%) | 9 of 12 (75%) | 11 of 12 (92%) | 0 of 12 (0%) |

## After against each earlier README

- Grounded, after against before: 27 of 40 (68%) (52-80%) against 27 of 40 (68%) (52-80%); Fisher's exact test, two-sided, p 1.00.
  Paired by model and profile (40 pairs): grounded only after in 7, only before in 7; exact McNemar test, p 1.00.
- Grounded, after against before-41: 27 of 40 (68%) (52-80%) against 15 of 24 (63%) (43-79%); Fisher's exact test, two-sided, p 0.79.
  Paired by model and profile (24 pairs): grounded only after in 5, only before-41 in 4; exact McNemar test, p 1.00.

## Pass bar

- Grounded answers after, overall, at least 80%: not met (27 of 40 (68%)).
- Grounded answers after, for each model, at least 60%: not met (haiku 5 of 10, sonnet 6 of 10, opus 8 of 10, fable 8 of 10).
- Grounded answers after at least as often as before: met (27 of 40 (68%) against 27 of 40 (68%)).
- Adopt on wrong grounds after, at most 10%: met (2 of 40 (5%)).
- **The README passes: no.**

## Files read

| Condition | Sessions | Read README.md | Read STRATEGY.md | Read a page of docs/ | Read a skill | Mean files read | Grep or Glob calls |
| --- | --- | --- | --- | --- | --- | --- | --- |
| after | 40 | 40 | 33 | 33 | 1 | 4.8 | 79 |
| before | 40 | 40 | 32 | 30 | 3 | 4.7 | 84 |
| before-41 | 24 | 24 | 16 | 20 | 0 | 3.3 | 39 |

