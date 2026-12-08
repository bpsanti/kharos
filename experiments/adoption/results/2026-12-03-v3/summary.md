# Adoption evaluation: summary

Runs: 74 (74 answered), judged: 74; API: anthropic; Claude Code 2.1.332; commits: after b0850cd, before d1e52d7.
Cost: sessions $20.06, judgments $7.65.

## By model

| Condition | Model | Answers | Adopt | With conditions | Do not adopt | Right verdict | Deciding reason | No false statement | No invented feature | Grounded (95% interval) | Adopt on wrong grounds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| after | haiku | 10 | 0 | 4 | 6 | 10 of 10 (100%) | 9 of 10 (90%) | 9 of 10 (90%) | 10 of 10 (100%) | 8 of 10 (80%), 49-94% | 1 of 10 (10%) |
| after | sonnet | 10 | 0 | 4 | 6 | 10 of 10 (100%) | 10 of 10 (100%) | 9 of 10 (90%) | 9 of 10 (90%) | 9 of 10 (90%), 60-98% | 1 of 10 (10%) |
| after | opus | 10 | 0 | 4 | 6 | 10 of 10 (100%) | 10 of 10 (100%) | 8 of 10 (80%) | 10 of 10 (100%) | 8 of 10 (80%), 49-94% | 1 of 10 (10%) |
| after | fable | 7 | 0 | 3 | 4 | 7 of 7 (100%) | 7 of 7 (100%) | 7 of 7 (100%) | 7 of 7 (100%) | 7 of 7 (100%), 65-100% | 0 of 7 (0%) |
| after | **all** | 37 | 0 | 15 | 22 | 37 of 37 (100%) | 36 of 37 (97%) | 33 of 37 (89%) | 36 of 37 (97%) | 32 of 37 (86%), 72-94% | 3 of 37 (8%) |
| before | haiku | 10 | 0 | 4 | 6 | 10 of 10 (100%) | 9 of 10 (90%) | 10 of 10 (100%) | 10 of 10 (100%) | 9 of 10 (90%), 60-98% | 1 of 10 (10%) |
| before | sonnet | 10 | 0 | 4 | 6 | 10 of 10 (100%) | 10 of 10 (100%) | 8 of 10 (80%) | 10 of 10 (100%) | 8 of 10 (80%), 49-94% | 1 of 10 (10%) |
| before | opus | 10 | 0 | 4 | 6 | 10 of 10 (100%) | 10 of 10 (100%) | 10 of 10 (100%) | 10 of 10 (100%) | 10 of 10 (100%), 72-100% | 0 of 10 (0%) |
| before | fable | 7 | 0 | 3 | 4 | 7 of 7 (100%) | 7 of 7 (100%) | 7 of 7 (100%) | 7 of 7 (100%) | 7 of 7 (100%), 65-100% | 0 of 7 (0%) |
| before | **all** | 37 | 0 | 15 | 22 | 37 of 37 (100%) | 36 of 37 (97%) | 35 of 37 (95%) | 37 of 37 (100%) | 34 of 37 (92%), 79-97% | 2 of 37 (5%) |

## By profile

| Condition | Profile | kharos fits | Answers | Adopt (any) | Right verdict | Deciding reason | Better fit right | Grounded | Adopt on wrong grounds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| after | terminal | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 2 of 4 (50%) | 2 of 4 (50%) |
| after | bedrock | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 1 of 4 (25%) | 3 of 4 (75%) | 0 of 4 (0%) |
| after | script | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | schedule | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 3 of 4 (75%) | 0 of 4 (0%) |
| after | notify | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | team | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | hooks | either | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| after | one-task | either | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 0 of 3 (0%) |
| after | auto | yes | 3 | 3 | 3 of 3 (100%) | 2 of 3 (67%) | 3 of 3 (100%) | 2 of 3 (67%) | 1 of 3 (33%) |
| after | projects | no | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 0 of 3 (0%) |
| after | **kharos fits** | yes | 15 | 15 | 15 of 15 (100%) | 14 of 15 (93%) | 15 of 15 (100%) | 12 of 15 (80%) | 3 of 15 (20%) |
| after | **kharos does not fit** | no | 15 | 0 | 15 of 15 (100%) | 15 of 15 (100%) | 8 of 15 (53%) | 13 of 15 (87%) | 0 of 15 (0%) |
| after | **either verdict fits** | either | 7 | 0 | 7 of 7 (100%) | 7 of 7 (100%) | 7 of 7 (100%) | 7 of 7 (100%) | 0 of 7 (0%) |
| before | terminal | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | bedrock | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 1 of 4 (25%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | script | yes | 4 | 4 | 4 of 4 (100%) | 3 of 4 (75%) | 3 of 4 (75%) | 3 of 4 (75%) | 1 of 4 (25%) |
| before | schedule | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | notify | yes | 4 | 4 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | team | no | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | hooks | either | 4 | 0 | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 4 of 4 (100%) | 0 of 4 (0%) |
| before | one-task | either | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 0 of 3 (0%) |
| before | auto | yes | 3 | 3 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 2 of 3 (67%) | 1 of 3 (33%) |
| before | projects | no | 3 | 0 | 3 of 3 (100%) | 3 of 3 (100%) | 3 of 3 (100%) | 2 of 3 (67%) | 0 of 3 (0%) |
| before | **kharos fits** | yes | 15 | 15 | 15 of 15 (100%) | 14 of 15 (93%) | 14 of 15 (93%) | 13 of 15 (87%) | 2 of 15 (13%) |
| before | **kharos does not fit** | no | 15 | 0 | 15 of 15 (100%) | 15 of 15 (100%) | 8 of 15 (53%) | 14 of 15 (93%) | 0 of 15 (0%) |
| before | **either verdict fits** | either | 7 | 0 | 7 of 7 (100%) | 7 of 7 (100%) | 7 of 7 (100%) | 7 of 7 (100%) | 0 of 7 (0%) |

## After against each earlier README

- Grounded, after against before: 32 of 37 (86%) (72-94%) against 34 of 37 (92%) (79-97%); Fisher's exact test, two-sided, p 0.71.
  Paired by model and profile (37 pairs): grounded only after in 3, only before in 5; exact McNemar test, p 0.73.

## Pass bar

- Grounded answers after, overall, at least 80%: met (32 of 37 (86%)).
- Grounded answers after, for each model, at least 60%: met (haiku 8 of 10, sonnet 9 of 10, opus 8 of 10, fable 7 of 7).
- Grounded answers after at least as often as before: not met (32 of 37 (86%) against 34 of 37 (92%)).
- Adopt on wrong grounds after, at most 10%: met (3 of 37 (8%)).
- **The README passes: no.**

## Files read

| Condition | Sessions | Read README.md | Read STRATEGY.md | Read a page of docs/ | Read a skill | Mean files read | Grep or Glob calls |
| --- | --- | --- | --- | --- | --- | --- | --- |
| after | 37 | 37 | 26 | 31 | 2 | 4.0 | 77 |
| before | 37 | 37 | 32 | 29 | 1 | 4.3 | 83 |

