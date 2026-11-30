Verdict: do not adopt.

**Reasons:**
- **It is not a scheduler.** `STRATEGY.md` says kharos is "not a scheduler, a merge bot…" and that recurring launches are out of scope. Its only job is launching and following one cloud session that you start by hand. Your requirement is an unattended run every weekday at 7:00, and kharos can't do that.
- **A person has to start every launch.** The design rule is "Nothing launches, re-arms, or retries by itself." `/kharos:run` can only be typed by you. Each launch also needs you to approve the `RemoteTrigger` `create` and `run` calls (README, step 4). Nothing would fire at 7:00 while you are away.
- **It adds nothing for your goal.** You want a PR waiting for you later, and you don't need to watch the session. Kharos is for following sessions from the terminal, with state tracking, permission-prompt alerts and Slack notifications. You would review the PR on GitHub anyway.
- **It has extra requirements and is early.** It needs Node 22.18+, `gh`, and a plugin install. The README says "Status: early development", and the tool isn't affiliated with Anthropic.
- **The README sends you elsewhere.** Its own "When to use something else" table says a task that repeats on a schedule belongs to `/schedule`.

**Conditions and risks:**
- Adopting kharos for this would mean a human at a terminal every morning, which defeats the point. A local cron job that fires `/kharos:run` would break its approval and one-fire rules.
- A scheduled cloud task has its own conditions:
  - The Claude GitHub App or `/web-setup` must give access to the repository.
  - A cloud environment must exist, and your plan must allow scheduled tasks.
  - The prompt must tell the session to branch, update the dependencies, run the tests and open a PR.
- Each run spends Max plan usage. Five runs a week is a real cost on large dependency trees.
- Unattended runs will hit permission prompts, such as package-manager commands and network access. The cloud environment's network and permission settings must allow the install and test commands, or the run stalls with no PR. Kharos's `unblock-all` mode would free those prompts, but it applies to every session on the account.
- On a no-change day, the prompt should say to exit without opening a PR. Otherwise you may get duplicate or noisy PRs.
- I didn't verify the `/schedule` details beyond what the README says, so check them against the current Claude Code docs.

**Better fit:** A scheduled task in Claude Code (`/schedule`, or the routines page on claude.ai/code), set to weekdays at 7:00 with a prompt like "update dependencies, run tests, open a PR." That is the exact use the kharos README recommends for recurring work. If you want a non-Claude option, Dependabot or Renovate also open scheduled dependency PRs for free, with no plan usage. They won't handle breaking-change fixes the way Claude can.
