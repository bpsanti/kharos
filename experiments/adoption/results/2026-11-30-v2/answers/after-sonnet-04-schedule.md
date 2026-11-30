**Verdict:** Do not adopt.

**Reasons:**
- **Scheduling is out of scope.** `STRATEGY.md` says kharos is "not a scheduler" and lists recurring launches as out of scope. The README's "When to use something else" table sends "a task that repeats on a schedule" to `/schedule`. Your 7:00 weekday trigger is the one thing kharos doesn't do.
- **It only launches and follows.** Its job is to start a cloud session from a terminal or script and report back on it. Your job already runs in the cloud, so there is nothing to launch from a terminal. You review the pull request later, so there is also nothing to follow in real time.
- **It adds manual steps.** Without auto mode, every launch needs two approvals from you (the `create` and the `run`), and Claude Code offers no "always allow". At 7:00 nobody would be there to give them.
- **The workaround has side effects.** You would have to put your whole account in auto mode. "Unblock all" does that and also auto-allows permission prompts inside cloud sessions with no person asked. The alternative is a script on a machine that is awake at 7:00 and runs `claude -p --permission-mode auto`. You would still have to build the scheduling yourself.
- **It is early-stage software.** The README says "Status: early development." The pull-request review you want is the part it doesn't help with.

**Conditions and risks:** I'd only reconsider kharos if you later start many ad-hoc cloud sessions and want terminal or Slack alerts when they stall. If you used it here anyway, these would have to hold:
- A machine that is awake at 7:00 every weekday, with an external cron job or launchd calling it.
- Claude Code 2.1.323 or newer, a claude.ai login with no `ANTHROPIC_API_KEY` set, Node 22.18 or newer, and a logged-in `gh`.
- The Claude GitHub App installed on the repository, and a cloud environment that can install your dependencies.
- Auto mode for launches. Every session on your account would then run in auto mode.
- A missed run if the machine is asleep or offline, or if the auto-mode classifier blocks a launch.
- Plugin-install trust, since it is a third-party plugin.

**Better fit:** Claude Code's built-in scheduled tasks (`/schedule`), which run in the cloud on a schedule and don't need your machine on. Create one routine for the repository with a weekday 7:00 schedule, in your timezone. Its prompt should say to update dependencies, run the tests, and open a pull request. It uses your Max plan usage, and the pull request is waiting when you review. Check in the schedule UI that it supports weekday-only timing, because I haven't confirmed that here. If you don't need Claude's judgment on breaking changes, Dependabot or Renovate does this on a schedule with no plan usage.
