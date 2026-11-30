Verdict: do not adopt.

**Reasons:**
- **It doesn't schedule.** Its own scope says it is "not a scheduler" and that recurring launches are out of scope. STRATEGY.md says it "points to `/schedule`". Your need is a 7:00 weekday trigger, and kharos has no way to provide one.
- **Launches are meant to be started by a person.** Commands that spend usage "can only be started by you". An agent may launch only when explicitly authorized. Nothing runs unattended at 7:00.
- **Approvals would block an unattended run.** Each launch needs two `RemoteTrigger` approvals (create and run), and there is no "always allow". The only way around them is "unblock all". That puts every session on your account into auto mode and auto-allows cloud permission prompts with no one asked. This is a heavy trade for a dependency-update job.
- **Its main value isn't what you need.** kharos is for launching a session from a terminal or script and then following it, with state tracking, Slack and desktop alerts, and mid-run messages. You only need a PR waiting for you later. GitHub already notifies you when a PR opens.
- **Setup and requirements add cost.** It needs a local Node 22.18+ install, `gh`, the plugin and per-account setup. It describes itself as "early development".

**Conditions and risks:** If you adopted it anyway, you would still have to supply the schedule yourself, for example with a local cron job that runs `claude -p` with `/kharos:run`. That job would only work while your machine is on, and the 7:00 run would not be "in the cloud" in any meaningful way. It would also need auto mode (the account-wide side effect above), a logged-in claude.ai account with no `ANTHROPIC_API_KEY` set, and the Claude GitHub App on the repository. Commits would be authored as `Claude <noreply@anthropic.com>` unless you set environment variables. Each run spends plan usage on your Max plan. The two-approval limitation is documented, but I did not test headless, unattended behavior.

**Better fit:** A Claude Code scheduled task, which is what the README itself recommends for "a task that repeats on a schedule". Create it with `/schedule`, using a weekday 7:00 cron expression. For example, the prompt could be "update dependencies, run tests, open a PR". The routine runs on Anthropic's cloud on its own, with no local machine involved. It opens the PR for you to review later. Set the time zone and the connected GitHub repository, and check the routine's usage and run limits on your plan.

A non-Claude alternative is Dependabot or Renovate, which are built for this and use no plan usage. They are less flexible if you want Claude to fix breaking changes. I haven't checked current `/schedule` details beyond what this repo says, so confirm them in the routines docs.
