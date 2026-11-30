Verdict: **Do not adopt.**

**Reasons:**
- **It is not a scheduler.** `STRATEGY.md` says kharos is "not a scheduler" and that recurring launches are "out of scope now". It also says "Nothing launches, re-arms, or retries by itself" and that commands which spend usage "are typed by the person, never started by the model". A 7:00 weekday job with nobody at the keyboard is the one thing it is designed not to do. `README.md` sends recurring work to `/schedule`.
- **It solves a problem you don't have.** Its value is launching a cloud session from a terminal and then following it: state, permission prompts, messages sent mid-run, and notifications. You want a fire-and-forget job whose output is a pull request that you review later. GitHub already notifies you of that.
- **It adds setup and risk.**
  - You would need Node 22.18 or newer, `gh`, and a plugin install.
  - Without auto mode, each launch needs two manual approvals.
  - Its "unblock all" option puts every session on the account into auto mode and lets cloud permission prompts through without asking anyone. That is a poor trade for an unattended dependency-update job.
- **The project is early.** The README says "Status: early development", and some of the features it describes are marked "not built yet".

**Conditions and risks:** Not applicable, since I don't recommend adopting it. If you used it anyway, you would still have to start each launch yourself every morning, so there would be no automation. Turning on unblock-all to avoid prompts would widen permissions for all your sessions.

**Better fit:** Claude Code's own scheduled tasks, which are Claude Code routines on a cron schedule. The kharos README recommends `/schedule` for "a task that repeats on a schedule". Create a routine with a weekday 7:00 schedule (`0 7 * * 1-5`, in the timezone the routine uses). The prompt would be along the lines of "update dependencies, run the tests, open a PR". Point it at your GitHub repository, with the Claude GitHub App or `/web-setup` for access. It runs in the cloud on your Max plan without needing your machine, and you review the pull request later. I haven't checked the current routines docs, so confirm the details there, such as the minimum schedule interval, the timezone handling, and how much of your plan the runs use. If you want automatic version-bump pull requests with no model usage, Dependabot or Renovate also cover this case. Claude is only needed if you want it to fix breakage from the updates.
