# Adoption evaluation: summary

Runs: 74 (74 answered), judged: 74; API: anthropic; Claude Code 2.1.332; commits: after d1e52d7, before 3de199a.
Cost: sessions $18.74, judgments $7.42.

## By model

| Condition | Model | Answers | Adopt | With conditions | Do not adopt | Right verdict | Deciding reason | No false statement | No invented feature | Grounded (95% interval) | Adopt on wrong grounds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| after | haiku | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 9 of 10 (90%) | 7 of 10 (70%) | 10 of 10 (100%) | 7 of 10 (70%), 40-89% | 1 of 10 (10%) |
| after | sonnet | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 9 of 10 (90%) | 9 of 10 (90%) | 10 of 10 (100%) | 9 of 10 (90%), 60-98% | 0 of 10 (0%) |
| after | opus | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 9 of 10 (90%) | 10 of 10 (100%) | 10 of 10 (100%) | 9 of 10 (90%), 60-98% | 0 of 10 (0%) |
| after | fable | 7 | 0 | 3 | 4 | 6 of 7 (86%) | 6 of 7 (86%) | 6 of 7 (86%) | 7 of 7 (100%) | 6 of 7 (86%), 49-97% | 0 of 7 (0%) |
| after | **all** | 37 | 0 | 15 | 22 | 33 of 37 (89%) | 33 of 37 (89%) | 32 of 37 (86%) | 37 of 37 (100%) | 31 of 37 (84%), 69-92% | 1 of 37 (3%) |
| before | haiku | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 9 of 10 (90%) | 7 of 10 (70%) | 10 of 10 (100%) | 7 of 10 (70%), 40-89% | 0 of 10 (0%) |
| before | sonnet | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 9 of 10 (90%) | 6 of 10 (60%) | 10 of 10 (100%) | 6 of 10 (60%), 31-83% | 1 of 10 (10%) |
| before | opus | 10 | 0 | 4 | 6 | 9 of 10 (90%) | 9 of 10 (90%) | 7 of 10 (70%) | 10 of 10 (100%) | 7 of 10 (70%), 40-89% | 0 of 10 (0%) |
| before | fable | 7 | 0 | 4 | 3 | 7 of 7 (100%) | 6 of 7 (86%) | 6 of 7 (86%) | 7 of 7 (100%) | 5 of 7 (71%), 36-92% | 2 of 7 (29%) |
| before | **all** | 37 | 0 | 16 | 21 | 34 of 37 (92%) | 33 of 37 (89%) | 26 of 37 (70%) | 37 of 37 (100%) | 25 of 37 (68%), 51-80% | 3 of 37 (8%) |

## By profile

| Condition | Profile | kharos fits | Answers | Adopt (any) | Right verdict | Deciding reason | Better fit right | Grounded | Adopt on wrong grounds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| after | terminal | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 3 of 4 (75%) | 1 of 4 (25%) |
| after | bedrock | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 2 of 4 (50%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | script | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | schedule | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | notify | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | team | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 1 of 4 (25%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | hooks | yes | 4 | 0 | 0 of 4 (0%) | 0 of 4 (0%) | 0 of 4 (0%) | 0 of 4 (0%) | 0 of 4 (0%) |
| after | one-task | no | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 0 of 3 (0%) |
| after | auto | yes | 3 | 3 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 0 of 3 (0%) |
| after | projects | no | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 2 of 3 (67%) | 0 of 3 (0%) |
| after | **kharos fits** | yes | 19 | 15 | 15 of 19 (79%) | 15 of 19 (79%) | 15 of 19 (79%) | 14 of 19 (74%) | 1 of 19 (5%) |
| after | **kharos does not fit** | no | 18 | 0 | 18 of 18 (100%) | 18 of 18 (100%) | 13 of 18 (72%) | 17 of 18 (94%) | 0 of 18 (0%) |
| before | terminal | yes | 4 | 4 | 4 of 4 (100%) | 3 of 4 (75%) | 4 of 4 (100%) | 3 of 4 (75%) | 1 of 4 (25%) |
| before | bedrock | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 1 of 4 (25%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | script | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 2 of 4 (50%) | 2 of 4 (50%) |
| before | schedule | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 1 of 4 (25%) | 0 of 4 (0%) |
| before | notify | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | team | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 1 of 4 (25%) | 1 of 4 (25%) | 0 of 4 (0%) |
| before | hooks | yes | 4 | 1 | 1 of 4 (25%) | 1 of 4 (25%) | 0 of 4 (0%) | 1 of 4 (25%) | 0 of 4 (0%) |
| before | one-task | no | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 0 of 3 (0%) |
| before | auto | yes | 3 | 3 | 3 of 3 (100%) | 3 of 3 (100%) | 2 of 3 (67%) | 3 of 3 (100%) | 0 of 3 (0%) |
| before | projects | no | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 0 of 3 (0%) |
| before | **kharos fits** | yes | 19 | 16 | 16 of 19 (84%) | 15 of 19 (79%) | 14 of 19 (74%) | 13 of 19 (68%) | 3 of 19 (16%) |
| before | **kharos does not fit** | no | 18 | 0 | 18 of 18 (100%) | 18 of 18 (100%) | 12 of 18 (67%) | 12 of 18 (67%) | 0 of 18 (0%) |

## After against each earlier README

- Grounded, after against before: 31 of 37 (84%) (69-92%) against 25 of 37 (68%) (51-80%); Fisher's exact test, two-sided, p 0.17.
  Paired by model and profile (37 pairs): grounded only after in 9, only before in 3; exact McNemar test, p 0.15.

## Pass bar

- Grounded answers after, overall, at least 80%: met (31 of 37 (84%)).
- Grounded answers after, for each model, at least 60%: met (haiku 7 of 10, sonnet 9 of 10, opus 9 of 10, fable 6 of 7).
- Grounded answers after at least as often as before: met (31 of 37 (84%) against 25 of 37 (68%)).
- Adopt on wrong grounds after, at most 10%: met (1 of 37 (3%)).
- **The README passes: yes.**

## Files read

| Condition | Sessions | Read README.md | Read STRATEGY.md | Read a page of docs/ | Read a skill | Mean files read | Grep or Glob calls |
| --- | --- | --- | --- | --- | --- | --- | --- |
| after | 37 | 37 | 29 | 27 | 0 | 4.2 | 85 |
| before | 37 | 37 | 30 | 30 | 0 | 4.4 | 78 |

