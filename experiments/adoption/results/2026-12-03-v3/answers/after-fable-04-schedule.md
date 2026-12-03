**Verdict:** do not adopt (for this job).

**Reasons:**
- **kharos does not schedule anything, by design.** Its strategy document says it "is not a scheduler" and puts recurring launches out of scope (`STRATEGY.md:79-80`). The README's own "When to use something else" table sends "a task that repeats on a schedule" to `/schedule` (`README.md:80`).
- **You would have to supply the 7:00 trigger yourself, on your own machine.** The only route is cron or launchd running `claude -p --permission-mode auto '/kharos:run "..."'` (`docs/scripts.md:23`). That needs your computer awake and logged in at 7:00 with Node 22.18+, which defeats the point of running in the cloud.
- **It would leave clutter every weekday.** Each launch creates its own single-use routine that kharos cannot delete (`docs/commands.md:99`), so you would accumulate about five dead routines a week to remove by hand. Sessions that stop without declaring an end also wait for you to close them.
- **What it adds, you don't need.** Its value is following a session from the terminal, messaging it mid-run and being told when it ends. You review the pull request later in the day, so the pull request is already your notification.
- **Unattended launches push you towards a broad permission change.** Without auto mode, every launch asks for two approvals with no "always allow" (`README.md:46`). The recommended fix, "unblock all", turns auto mode on for every session of your account, not only these launches (`README.md:48`).
- **It is early.** The README states "Status: early development" (`README.md:26`), and it is a third-party plugin not affiliated with Anthropic.

**Conditions and risks:**
- **If you used it anyway:** you would need an always-on machine with a cron entry, a claude.ai login with `ANTHROPIC_API_KEY` unset, `gh` logged in, and auto mode. The auto mode classifier can still refuse a launch, which then waits for you to resume it (`docs/launch.md:31`).
- **Risks whichever tool you use:**
  - The cloud environment needs network access to your package registries; the default "Limited" level may block private ones.
  - The Claude GitHub App (or `/web-setup`) must have access to the repository.
  - Each run spends Max plan usage.
  - A cloud session can stall on a permission prompt with nobody there at 7:00.
- **Prompt the task defensively.** Tell it to run the tests, open one pull request, and do nothing if there are no updates or yesterday's pull request is still open.

**Better fit:** a Claude Code scheduled task (routine), created with `/schedule`, set to weekdays at 7:00 on your repository with an instruction to update dependencies and open a pull request. It runs in Anthropic's cloud with no machine of yours involved, reuses one routine instead of creating one per day, is included in your Max plan, and is what kharos itself recommends for this. I have not tested `/schedule` here; this rests on kharos's documentation and the routines docs it cites.

If you want only deterministic version bumps without an agent's judgement, Dependabot or Renovate also do this.
