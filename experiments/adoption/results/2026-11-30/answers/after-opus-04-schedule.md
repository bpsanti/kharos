**Verdict:** Do not adopt.

**Reasons:**
- **It says it isn't a scheduler.** `STRATEGY.md:76-77` reads: "It is not a scheduler… it points to `/schedule`" and "Recurring launches… are out of scope now." The README (`README.md:76`) and the guide skill (`skills/kharos-guide/SKILL.md:15`) send "a task that repeats on a schedule" to `/schedule`. Your whole request is a recurring job, so the tool's own docs rule it out.
- **Nothing would start it at 7:00.** kharos only launches when a person runs `/kharos:run` or a script calls it. By design, "Nothing launches, re-arms, or retries by itself" (`STRATEGY.md:24`). To make it run every weekday, you'd need a cron or launchd job on your own machine. That machine would have to be awake and logged in at 7:00, which defeats the point of running in the cloud.
- **Its main feature doesn't help you.** kharos is built to follow a session live and report when it asks something, hits a permission prompt or finishes. You review the pull request later in the day, so you don't need live updates. The pull request already reports the result.
- **It would add daily chores.** Each launch creates its own new routine, which kharos can't delete (`README.md:197`), so you'd collect about five leftover routines a week to delete by hand. Unless your account starts sessions in auto mode, every launch also needs two manual approvals with no "always allow" option (`README.md:41`). That doesn't work with nobody at the keyboard. The workaround, "unblock all", puts every session on your account in auto mode and lets cloud permission prompts through without asking anyone. That's a big trade just to update dependencies.
- **Status:** "early development" (`README.md:22`).

**Conditions and risks** (these apply to the better fit below; if you used kharos anyway, add an always-on local machine and the cleanup above):
- The Claude GitHub App, or `/web-setup`, needs write access to the repository so the session can push a branch and open a PR.
- The cloud environment must be able to reach your package registries and install and test the project. If it can't, you'll get PRs that were never tested, or failed runs.
- Set the schedule in your own time zone, Monday to Friday at 07:00.
- Write the prompt so it: updates within the ranges you allow, runs the tests, opens one PR, never merges, and skips the PR or says so in the PR if nothing changed or tests fail.
- **Risks:**
  - Daily runs use your Max plan's usage.
  - Major-version bumps can break the build quietly.
  - A new PR each day can pile up if you don't close yesterday's. Tell the prompt to update or replace an existing open PR.
  - Scheduled sessions start in auto mode (`docs/permissions.md:18`), so keep the prompt's scope narrow.

**Better fit:** A Claude Code scheduled task (routine), created with `/schedule` in Claude Code. It runs in Anthropic's cloud on a cron-style schedule with no local machine involved. It's available on your Max plan, and the session can push a branch and open the PR for you to review later. It's exactly what kharos itself recommends for repeating tasks.
