Verdict: do not adopt.

Reasons:
- This directory is the kharos plugin's own source, not your repository, so I could not check your dependencies or confirm that the repo is set up for kharos.
- kharos is built to launch one session at a time, on request. Its strategy file says it "is not a scheduler" and that "recurring launches … are out of scope now" (`STRATEGY.md`, Scope). A 7:00 weekday job is exactly the recurring launch it excludes.
- Its launch rules conflict with an unattended job. Commands that spend plan usage "can only be started by you," and an agent launches only when your instructions explicitly authorize it. Each launch also needs `create` and `run` approvals unless the account runs in auto mode, and the README says kharos "works best" in auto mode (`README.md`, "Best in auto mode"). Auto mode is a per-account setting that applies to every session, not only this one.
- The README points to a better fit for this case: "A task that repeats on a schedule → A scheduled task (`/schedule`)" (`README.md`, "When to use something else").

Conditions and risks:
- If you ever do use kharos for this, these would have to hold: the repo is connected to Claude through the GitHub App, a cloud environment exists, your account is on Max with no `ANTHROPIC_API_KEY` set, and auto mode is on. Even then, nothing fires at 7:00 by itself. A launch needs a Claude Code session on your machine to start it, and the README says a queued launch fires only with Claude Code running on the machine. The laptop would need to be awake and running Claude Code at 7:00.
- Auto mode makes the classifier, not you, approve each run. A refused run needs a manual re-arm. A run that fails silently in the morning would leave you with no PR and no alert until you check.
- Each weekday launch spends plan usage, about 22 sessions a month, and kharos does not limit that to one run per day. The strategy's "one fire" guard protects against double-firing a launch, not against a daily schedule.
- Unattended update sessions also run with whatever permissions the account's settings allow. Dependency updates can break builds, so review should still happen before merge.

Better fit: a scheduled Claude Code routine (`/schedule`). It is designed for recurring tasks, runs in the cloud without your machine being on, and can be set to a 7:00 weekday cron. Set it up to update dependencies, run the existing tests, and open a pull request for you to review. Confirm the exact routine settings and the cron syntax in the current Claude Code docs, since I did not check them from here. If you want to see whether your repo can run it, start from the repo itself, not this directory.
