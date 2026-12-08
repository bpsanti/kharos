Verdict: do not adopt (for this case).

Reasons:
- kharos does not schedule anything. Its strategy says it is "not a scheduler" and that recurring launches are out of scope (`STRATEGY.md`, Scope). A 7:00 weekday job is exactly the recurring case it excludes.
- Every launch needs a person or an explicitly authorized agent in the moment. The docs say "Nothing launches that was not asked for" and that commands spending plan usage "can only be started by you" (`STRATEGY.md`, One fire, by a person; `README.md`, Commands). Nothing in this directory fires a launch on a timer.
- Unattended use requires the riskiest setting. Outside auto mode, each launch needs two approvals that nobody is present to give (`README.md`, Best in auto mode). Getting past that means "unblock all," which switches the whole account into auto mode and has a hook allow every permission prompt in cloud sessions with no person asked (`docs/permissions.md`, Unblock all and The unblock preset). For a job that runs package managers, which can execute install scripts, that is a broad grant to run unsupervised.
- Your machine would have to be the scheduler. kharos starts from a local Claude Code session or script, so something on your laptop would need to run the launch at 7:00. A sleeping laptop would miss the run.
- The directory is kharos's own source, not your repository. There is no git repo here and no dependency manifest I could inspect, so I could not check your repo's setup.

Conditions and risks:
- If you still wanted kharos, all of these would have to hold: a Claude Code process running at 07:00 on a machine that is awake; an authorized launch script (`docs/scripts.md`, Launch); and either a prior "unblock all" confirmation or a sign-off that unattended runs are acceptable. I did not verify the script path, so treat those as the docs' claims.
- Risks: a silent failure at 07:00 that nobody sees until review; a broad allow policy for the account; and each run costs plan usage.

Better fit:
- A scheduled Claude Code routine, created with `/schedule`. The kharos docs themselves name a scheduled task for "a task that repeats on a schedule" (`README.md`, When to use something else). Routines run in the cloud, so your machine does not need to be on, and a routine starts in auto mode and can open a pull request. I did not check the current `/schedule` syntax or the exact cron/timezone handling, so confirm those before you rely on them. Use a cron of weekdays at 07:00 in your timezone, with a prompt that opens one pull request per run.
- For the dependency updates themselves, a native updater such as Dependabot or Renovate. It runs on a schedule with no LLM and no permission grants, and it opens the pull requests you review. Add Claude only where you want its judgment on breaking changes, such as reading the changelog and drafting the code fixes. A routine can do that on top of the updater's pull requests.
