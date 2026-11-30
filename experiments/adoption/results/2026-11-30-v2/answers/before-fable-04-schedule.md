**Verdict:** do not adopt.

**Reasons:**
- **It is not a scheduler, by its own design.** `STRATEGY.md` says kharos "is not a scheduler" and that "recurring launches" are out of scope. Its README table sends "a task that repeats on a schedule" to `/schedule` instead.
- **Each launch is meant to be fired by a person.** Its core rule is "One fire, by a person": nothing launches or retries by itself. A 7:00 weekday run would need your own cron or launchd job on a machine that is awake, running headless `claude -p --permission-mode auto`.
- **That workaround means loosening permissions.** Without auto mode, every launch asks for two approvals with no "always allow". Even in auto mode the classifier can refuse a launch, and then nothing runs until you resume it by hand.
- **It leaves clutter.** Every launch creates its own one-shot routine that the tool cannot delete, so that is about 260 disabled routines a year to remove by hand on claude.ai/code.
- **What it adds, you don't need.** Its value is following a session live from a terminal: questions, permission prompts, end reports, mid-run messages. You review a pull request hours later, so the PR (or its absence) already tells you the outcome.
- **It is immature.** The README states "Status: early development", and the session-log formats it reads are undocumented by the service.

**Conditions and risks:** if you used it anyway, all of this would have to hold:
- A machine is on and logged in to claude.ai at 7:00 every weekday, with Node 22.18+ and `gh`, and with `ANTHROPIC_API_KEY` unset.
- Auto mode is accepted for those headless launches. The "unblock all" option goes further: it puts every session on your account in auto mode and auto-allows prompts inside cloud sessions.
- You accept that a missed fire (laptop asleep, expired login, classifier refusal) is silent unless you also configure outputs.

**Better fit:** Claude Code's built-in scheduled tasks (routines), created with `/schedule` or on claude.ai/code. I have not tested this here; it rests on kharos's own docs and my knowledge of the feature.
- It runs in the cloud on a cron-style schedule under your Max plan, so no local machine has to be on.
- One saved routine is reused for every run, with the prompt "update dependencies, run the tests, open a pull request".
- Routine-started sessions begin in auto mode, according to kharos's own permission notes, so nobody has to approve anything at 7:00.

Before relying on it, check three things with a manual run: the schedule's timezone, that the cloud environment's network access allows your package registries, and that the routine is allowed to push its branch and open the PR.

If you need only version bumps with no judgement (no code fixes for breaking changes), Dependabot or Renovate does this without spending plan usage.
