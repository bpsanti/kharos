**Verdict:** Do not adopt.

**Reasons:**
- **It doesn't schedule anything.** kharos launches one cloud session when you type a command, then follows it. `STRATEGY.md` says it is "not a scheduler" and that "recurring launches… are out of scope now". The README's own table sends "a task that repeats on a schedule" to `/schedule`. Nothing in the tool would start a run at 7:00.
- **Its design is opposed to unattended runs.**
  - "Nothing launches, re-arms, or retries by itself".
  - Every launch needs your approval, because Claude Code's `RemoteTrigger` tool prompts on each create and run, with no "always allow".
  - The routine it creates is disabled with a run date a year ahead, so it never fires by itself.
  - Getting around the approval prompt means turning on "unblock all". That puts every session on your account in auto mode, and it also allows every permission prompt in cloud sessions. This is a heavy change for a job that doesn't need it.
- **The part you'd want isn't what it offers.** You want a PR waiting for you to review later in the day. kharos adds followers, notifications, queueing and permission-prompt alerts. A job that runs once a day, whose only output you read later, uses none of that.
- **It adds cost and fragility.** It needs Node 22.18+ locally, a local registry, and background follower processes (Haiku reads, a small cost). It also needs your machine running at 7:00 to launch, which defeats running "in the cloud".
- **It is described as early development**, and it is not affiliated with Anthropic.

**Conditions and risks:** None apply to the verdict, since I'm not recommending it. If you adopted it anyway:
- You would still need an external trigger such as cron or launchd calling `claude -p --permission-mode auto`. That would be you building the scheduler.
- You would have to accept unblock-all's account-wide auto mode.
- It would only work while your machine is on and logged in.
- A lost answer to the run call needs manual recovery, and there is no fire-once flag in the service.

The scheduled-task route has its own conditions, which I haven't tested:
- The Claude GitHub App or `/web-setup` must give the repository access.
- A cloud environment must allow package-manager network access.
- On a Team or Enterprise plan, an owner must not have disabled scheduled tasks.
- The prompt must tell the session to push a branch and open a PR. Dependency updates are also limited by plan usage and by any ask rules in the repo that would stall the session.

**Better fit:** A scheduled task, which is Claude Code's native routine for this (`/schedule`, or the routines page on claude.ai/code). Set it up as follows:
- Schedule it for weekdays at 07:00.
- Point it at the repository and use a cloud environment that can install packages.
- Write the prompt to update dependencies, run the tests, push a branch and open a PR.
- Commits are authored as `Claude <noreply@anthropic.com>` unless the environment sets the `GIT_*` variables.

It runs on Anthropic's side without your machine, uses your Max plan usage, and leaves a PR for your review. That is exactly your workflow. Alternatively, GitHub's Dependabot or Renovate handle dependency PRs without a model, but they don't do the judgment work, such as fixing breakage from major bumps, that you'd want Claude for.
