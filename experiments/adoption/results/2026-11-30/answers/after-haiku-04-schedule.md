**Verdict: Do not adopt.**

**Reasons**
- The 07:00 weekday schedule is the thing this tool excludes. `STRATEGY.md` says kharos "is not a scheduler" and that recurring launches are "out of scope now." Its README sends repeating tasks to `/schedule`.
- kharos is built so a person starts every paid launch. `README.md` says "Commands that spend plan usage or change state can only be started by you," and `STRATEGY.md` says it should resist changes that "launch... without the person." A 7:00 job with nobody present would need an exception to that rule.
- Running unattended needs auto mode. The only supported path is unblock all, which sets `permissions.defaultMode: "auto"` for the whole account, so every session you start runs in auto mode, not only this job (`docs/setup.md`, Launch approval). That is a broad change to your account to solve one scheduled task.
- kharos's main value is following a session and telling you when it needs you. You only want a PR to review later, and kharos adds nothing to that. Its follower also depends on Claude Code or a detached process staying alive, which a 7:00 job would need your machine to provide.

**Conditions and risks**
- Not applicable, since I don't recommend adopting it. If you used it anyway, you would have to launch it manually each morning (defeating the schedule) or enable unblock all (broadening auto mode across the account), and the README notes that a classifier can still block a launch.
- Reviewing my reading: I based this on the README, `STRATEGY.md`, and `docs/setup.md` and `docs/permissions.md`. I did not run kharos or check the current `/schedule` behavior, and that is the part to confirm.

**Better fit**
A scheduled cloud routine via `/schedule` (Claude Code's scheduled tasks). It runs in the cloud on a cron-style schedule, so your machine doesn't need to be on at 07:00, and it can open a PR for your review. Setup points:
- Put the instructions in the routine prompt: update dependencies on a new branch, run the test suite and lint, open a PR, and do not merge. Ask for the test results in the PR description. Dependency bumps can break builds, so the tests matter more than the update.
- Check your Max plan's routine limits and that the Claude GitHub App has access to the repository.
- The repo's docs say scheduled-task sessions start in auto mode when it is available. Check that setting before you rely on it, because it may affect your account as well.
