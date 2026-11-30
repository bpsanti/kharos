**Verdict:** do not adopt.

**Reasons:**
- **kharos rules out your use case itself.** `STRATEGY.md` says it "is not a scheduler" and that recurring launches are out of scope. The README's "When to use something else" table sends "a task that repeats on a schedule" to a scheduled task (`/schedule`).
- **It has no timer of its own.** Each launch is a one-off: it creates a routine that is disabled and fires it once by hand. A 7:00 weekday run would need your own cron or launchd job calling `claude -p --permission-mode auto` on a machine that is awake and logged in, which defeats "in the cloud".
- **Unattended launches depend on auto mode.** Every launch needs two approvals (`create` and `run`) with no "always allow". With nobody at the keyboard, the auto mode classifier has to approve both and can refuse.
- **What it adds, you don't need.** Its value is following a session live from a terminal, sending messages mid-run, and notifying you. You review a pull request hours later, and the pull request is already your notification.
- **It is immature and leaves clutter.** The README says "Status: early development". Each launch also leaves a routine that kharos cannot delete, so about five a week would pile up for you to remove by hand.

**Conditions and risks:**
- **What would have to hold if you used it anyway:** a machine on at 7:00 with a valid claude.ai login, Node 22.18+, `gh` logged in, your own cron wrapper, and auto mode for the launch.
- **What could go wrong:** the laptop is asleep, the login has expired, or the classifier refuses, and no pull request appears. A session could also stop at a permission prompt nobody sees until you check.
- **The fix for stuck prompts has a cost.** "Unblock all" turns on auto mode for every session of your account and answers cloud prompts with no person asked.
- **Risks that apply to any cloud approach:** runs spend Max plan usage, Claude needs GitHub access to the repository (the Claude GitHub App or `/web-setup`), and the cloud environment needs network access to your package registries.

**Better fit:** Claude Code's built-in scheduled tasks (routines), created with `/schedule` or on claude.ai/code.
- **It does this job natively.** A routine with a weekday 7:00 schedule and a prompt like "update dependencies, run the tests, open a pull request" runs in the cloud with no machine of yours on.
- **It needs no launch approval.** kharos's own docs note that a session a routine starts begins in auto mode, and one saved routine is reused instead of a new one per run.
- **It is on your plan.** kharos's requirements list Max among the plans with cloud sessions, and kharos itself drives the same routine mechanism.
- **Check the time zone when you create it,** so that 7:00 means your local 7:00; I did not verify how the schedule handles time zones.

If you don't need Claude's judgment on the updates (fixing breakage, reading changelogs), Dependabot or Renovate would do plain version bumps without spending plan usage.
