Verdict: **Do not adopt.**

**Reasons:**
- **It is not a scheduler.** The job is a recurring 7:00 weekday run. The README says "A task that repeats on a schedule" belongs to a scheduled task (`/schedule`). STRATEGY.md lists "Recurring launches" as out of scope and says kharos is "not a scheduler."
- **It is built so a person starts each launch.** The `/kharos:run` command can only be typed by you. An agent may launch only when your instructions explicitly authorize it. A 7:00 unattended run has nobody at the keyboard. The README suggests auto mode or `claude -p --permission-mode auto` to get around that, and it also notes that without auto mode each launch needs two manual approvals.
- **Its extra features don't help this job.** kharos adds launching many sessions, following their state, messaging them mid-run, and alerts. You want one session a day whose result you review later as a pull request. The pull request already gives you that review.
- **It carries costs and risks for no benefit here.** You would need setup per account and repository, Node 22.18 or newer, `gh`, and a plugin whose status is "early development". The "unblock all" mode would put every session on your account into auto mode and allow cloud permission prompts with nobody asked.

**Conditions and risks:**
- If you adopted it anyway, you would still need something outside it to trigger the run at 7:00, such as cron or launchd calling `claude -p --permission-mode auto`. That is extra moving parts on top of what you need.
- Each launch creates a routine that you must delete by hand, because the tool can't delete them. Routines would pile up daily.
- The `claude -p` route depends on Claude Code's classifier approving each launch, and it can block one. A blocked run fails silently overnight.
- Cloud sessions use your Max plan usage, and a failed or looping session still uses it.
- The tool relies on cloud session log formats that aren't officially documented. A format change would show as `invisible` and give you no signal.

**Better fit:** A Claude Code scheduled task (`/schedule`), which is the feature the README itself points to. Create it as a weekday 7:00 cloud routine on the repository. Its prompt would update the dependencies, run the tests, and open a pull request. You review it later, with no local machine or orchestration layer involved. Check two things first: the Claude GitHub App needs access to the repository, and the cloud environment needs to be able to install and test your dependencies. I did not verify the current `/schedule` options, so confirm the cron-style weekday setting in the Claude Code docs. If you want an alternative that doesn't use Claude, Dependabot or Renovate covers dependency updates and pull requests directly. Use that if you don't need Claude to fix breakages.
