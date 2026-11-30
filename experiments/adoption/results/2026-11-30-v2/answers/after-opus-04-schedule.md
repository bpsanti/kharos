**Verdict:** Do not adopt.

**Reasons:**
- **It doesn't schedule anything.** `STRATEGY.md:78` says kharos "is not a scheduler… it points to `/schedule`". It also lists "recurring launches" as out of scope (`STRATEGY.md:79`). Its own README (`README.md:77`) sends "a task that repeats on a schedule" to a scheduled task. It has no 7:00 weekday trigger, so you'd still need cron or launchd on a machine that's awake at 7:00 to start it.
- **It's built for each launch to be started on purpose, not repeated automatically.** Every launch creates a new single-use routine, and a second run is refused (`STRATEGY.md:21-27`). After each run you'd also have to delete the leftover routine by hand on its page (`README.md:204`). A daily job would pile up a routine every weekday.
- **You don't need what it adds.** kharos is for watching a cloud session live and being told when it asks something, stops on a permission prompt, or finishes. You review the PR later in the day, so the PR itself is your notification.
- **Running it unattended has a cost.** Without auto mode, every launch waits for you to approve two steps (`README.md:42`, `169`). Avoiding that means turning on auto mode for your whole account, or "unblock all", which also auto-approves prompts inside cloud sessions with no one asked (`README.md:43-44`). That's a bigger trade-off than this job needs.
- **It's early.** The README says "Status: early development" (`README.md:22`), and it relies on log formats Anthropic doesn't document.

**Conditions and risks:** If you used it anyway, you'd need:
- a machine that's always on and runs cron at 7:00
- auto mode, or `claude -p --permission-mode auto` for each run (`README.md:41`)
- regular cleanup of the routines it leaves behind

Risks: missed runs when that machine is asleep or offline, routines piling up, wider auto-approval on your account, and breakage if the undocumented formats change.

**Better fit:** A Claude Code scheduled task (a routine, set up with `/schedule`), which runs in the cloud on your Max plan. Give it a schedule for 07:00 on weekdays (cron `0 7 * * 1-5`, in your time zone) and a prompt like "update dependencies, run the tests, open a PR". It needs no local machine and no follower, and it doesn't create a new routine each day. Before relying on it:
- Make sure Claude can reach the repository on GitHub, either through the Claude GitHub App or `/web-setup`.
- Make sure the cloud environment can install your packages and run your tests.
- Check your plan's limit on daily routine runs. One run per weekday should fit easily.

If you only want version bumps and don't need Claude to fix code that breaks, Dependabot or Renovate is cheaper and doesn't use your plan.
