Verdict: do not adopt.

**Reasons:**
- **It doesn't schedule.** kharos launches a cloud session and follows it. `STRATEGY.md` says it is "not a scheduler" and that recurring launches are out of scope. It points to `/schedule` for that. Your 7:00 weekday trigger is the one thing you need, and kharos doesn't supply it.
- **It needs someone at the keyboard.** A launch makes a `RemoteTrigger` `create` and `run`. Unless the account is in auto mode, each one needs your approval, and there is no "always allow". At 7:00 nobody is there to approve. Auto mode would fix that, but only by switching on a broader setting for the whole account.
- **Its follow and notify features aren't needed.** You review the pull request later in the day. The pull request is the notification, so tracking state, `/kharos:send` and outputs add little. The follower also runs inside a local Claude Code session, which would have to be open at 7:00.
- **It is unproven.** The README says "early development". Its quickstart timings come from two runs, and it admits the default approval prompts weren't observed.
- **It adds setup and risk.** It requires Node 22.18+, `gh` and plugin installation. It also sets a cap on open sessions and creates a new disabled routine for every launch. Its "unblock all" mode allows cloud permission prompts with no human asked.

**Conditions and risks:**
- If you adopted it anyway, you would need a local scheduler such as cron or launchd that runs `claude -p --permission-mode auto` at 7:00 while your machine is on and logged in. That puts the schedule back on your laptop, which defeats the point of running it in the cloud.
- It doesn't remove the accumulation of routines and unmerged branches. Each launch leaves a routine for you to delete by hand, because the tool can't delete them.
- Whatever you pick, dependency updates run unattended with a pull request as output. Make sure CI runs on the PR and that the cloud environment can install and test your dependencies. Otherwise you'll be reviewing PRs that haven't been tested.
- Cloud runs use your Max plan usage every weekday.

**Better fit:** A scheduled task, which is Claude Code's own `/schedule` (a routine on claude.ai/code). Set it to run on weekdays at 07:00 against the repository, with a prompt like "update dependencies, run the tests, open a PR". It is cloud-based and needs no machine of yours running. It is built for this case, and a single recurring routine has none of kharos's per-launch approvals. I didn't check the exact `/schedule` options here, so confirm that the cron or weekday schedule and the GitHub access are set up for your repository. If you want something that works without Claude's scheduler, a GitHub Actions cron workflow with Dependabot or Renovate also does this well.
