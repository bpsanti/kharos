**Verdict:** Do not adopt.

**Reasons:**
- **It doesn't schedule anything.** `STRATEGY.md:76` says kharos "is not a scheduler", and `STRATEGY.md:77` lists recurring launches as out of scope. Its own "When to use something else" table (`README.md:76`) sends a task that repeats on a schedule to `/schedule`. Your main need, a run every weekday at 7:00, is exactly what it leaves out.
- **It is built so that only a person can launch.** "Nothing launches, re-arms, or retries by itself" and "Commands that spend usage or change state are typed by the person" (`STRATEGY.md:24-25`). Each launch also creates a new single-use routine that kharos can't delete (`README.md:197`). To get a daily run you'd need your own cron or launchd job on a machine that is awake at 7:00. That job would create a new routine every day, and you'd have to delete those routines by hand. That works against how the tool is meant to be used.
- **Its main feature doesn't help you.** kharos exists to follow a session and tell you right away when it needs you or finishes. You review the PR later in the day, so the PR itself is your notice. You'd be setting up Node 22.18+, `gh`, a profile and a follower process for alerts you don't need.
- **Unattended runs need risky settings.** To run without approvals you'd have to turn on auto mode for the whole account, or "unblock all", which auto-allows permission prompts in cloud sessions (`README.md:39-43`). That affects every session on your account, not just the dependency job.
- **It's young.** The README says "Status: early development" (`README.md:22`).

**Conditions and risks** (only if you used it anyway):
- You'd need a machine that is on and logged in at 7:00 every weekday, running cron or launchd to call kharos's script interface (`docs/scripts.md`).
- Unattended runs require auto mode or unblock-all across the whole account. Without that, every launch waits for two manual approvals (`README.md:165`).
- Routines would pile up, because kharos can't delete them.
- Its default cap of 10 open sessions (`watch.max_open`) could hold launches in a queue if old ones are never closed.
- Each run uses your Max plan allowance either way.
- The tool reads formats Anthropic doesn't document. If those change, it reports "invisible" instead of failing loudly.

**Better fit:** A Claude Code scheduled task (a routine, created with `/schedule`), which is what kharos itself recommends. It runs in the cloud on a cron schedule (weekdays at 7:00), works on a Max plan, starts each session in auto mode (`docs/permissions.md:18`), and can open the PR with no machine of yours awake. Set it up once with a prompt like "update dependencies, run the tests, open a PR", connect GitHub through the Claude GitHub App or `/web-setup`, and pick a cloud environment that can install your dependencies and run your tests.

If you only need routine version bumps and not Claude's judgment, Dependabot or Renovate on a weekday 7:00 schedule would also do it without using your plan at all.
