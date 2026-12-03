**Verdict:** Do not adopt.

**Reasons:**
- **The tool itself says it can't schedule.** `STRATEGY.md:79` says kharos "is not a scheduler… it points to `/schedule`", and `STRATEGY.md:80` lists recurring launches as out of scope. The README's "When to use something else" table (`README.md:80`) says that for "A task that repeats on a schedule", you should use a scheduled task (`/schedule`). Your whole need is a recurring 7:00 weekday run, which is the one thing it leaves out.
- **What it adds isn't something you need.** kharos is a launch-and-follow loop: it starts a cloud session from your terminal, watches it, lets you message it mid-run, and tells you when it needs you or is done (`README.md:59-69`). You review the PR later in the day, so you don't need live updates. The PR itself is your signal that the run finished.
- **It needs your machine and approvals at launch time.** A kharos launch is two `RemoteTrigger` calls made from a local Claude Code session, and its follower runs on your machine. Unless you turn on auto mode for your whole account, you have to approve both calls every time (`README.md:43-48`, `:183`). At 7:00 with nobody at the keyboard, you'd need a local cron job plus `claude -p --permission-mode auto`. That's a fragile setup that does what the built-in scheduler already does in the cloud.
- **The easy way to remove prompts is too broad for a dependency bot.** "Unblock all" starts every session on your account in auto mode and approves cloud permission prompts without asking anyone (`README.md:47-48`). That's a big change just to get one recurring job running.
- **It's early.** The README says "Status: early development" (`README.md:26`).

**Conditions and risks (if you used it anyway):**
- Your Mac would need to be awake, logged in and running a local scheduler at 7:00. If it's asleep or off, nothing launches.
- Each launch creates its own routine, and you have to delete those routines by hand on the routines page (`README.md:218`). With about 20 weekday runs a month, they pile up.
- You'd have to accept auto mode for the account, or unblock all, to avoid approval prompts.
- These apply to any cloud option, including the one I recommend below:
  - Claude needs GitHub access: either the Claude GitHub App on the repo or `/web-setup`.
  - The cloud environment needs network access to your package registries and a setup script that installs your toolchain.
  - The prompt should tell Claude to run the tests before opening the PR.
  - Each run uses your Max plan's usage.
  - Check that the schedule's time zone matches the 7:00 you mean.

**Better fit:** A Claude Code scheduled task (a routine), created with `/schedule` in Claude Code or on claude.ai/code, set to run weekdays at 7:00 (cron `0 7 * * 1-5`). The prompt would be something like: "update dependencies, run the test suite, open a PR with a summary of what changed." It runs entirely in Anthropic's cloud on your Max plan with no machine of yours involved, and it opens the PR you review later. kharos's own docs recommend this for recurring tasks. If you mainly want version bumps and not Claude's judgment, Dependabot or Renovate does that for free without using plan usage. You could also combine them: let Dependabot or Renovate open the PRs, and have a scheduled Claude task fix any that break the build.
