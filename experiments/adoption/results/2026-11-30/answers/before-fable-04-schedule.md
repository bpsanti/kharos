Verdict: do not adopt (for this job).

Reasons:
- **kharos does not schedule.** Its README routes "a task that repeats on a schedule" to `/schedule` (`README.md:38`), and `STRATEGY.md:76-77` says it is "not a scheduler" and that recurring launches are out of scope.
- **Its design works against unattended recurrence.** Every launch is a one-shot routine, created disabled and fired once by a person, and "nothing launches, re-arms, or retries by itself" (`STRATEGY.md:19-25`).
- **Its real value is something you don't need.** It follows a session live from the terminal and alerts you when it asks a question or stalls. You review a pull request later in the day, so GitHub already gives you that.
- **A cron workaround would move the dependency back to your machine.** `docs/scripts.md` shows a headless launch (`claude -p --permission-mode auto '/kharos:run ...'`), but your computer would have to be awake and logged in at 7:00, which defeats "in the cloud".
- **It is early and third-party.** The README says "Status: early development", and it is not affiliated with Anthropic.

Conditions and risks (if you forced it to work anyway):
- **Local prerequisites at 7:00:** a machine that is on, with Claude Code 2.1.323+, Node 22.18+, `gh` logged in, a valid claude.ai login and no `ANTHROPIC_API_KEY` set.
- **Launch approval is not guaranteed.** Each fire needs auto mode, where a classifier approves the create and run calls. A refusal means no pull request that day until you resume it by hand (`docs/setup.md:52-66`).
- **Routines pile up.** Each launch leaves a disabled routine the tool cannot delete, so about five a week need removing by hand on claude.ai (`docs/commands.md:88`).
- **Sessions can stall unseen.** By default kharos never answers a permission prompt; a session waiting on one sits until you open its page. The fix, `unblock-all`, puts every session on your account in auto mode, not just this one.
- **Any approach needs the same Claude-side setup:** the Claude GitHub App (or `/web-setup`) with access to the repository, and a cloud environment whose network access allows your package registries.
- **Usage:** each run spends Max plan usage like any other session.

Better fit: Claude Code's built-in scheduled tasks (`/schedule`).
- **It matches the request directly.** It creates a cloud routine with a weekday 7:00 schedule, the repository, and a prompt such as "update dependencies, run the tests, open a pull request". It runs on Anthropic's side with your machine off.
- **It is the same mechanism kharos uses, without the wrapper.** kharos's docs note that a routine-started session begins in auto mode (`docs/permissions.md:18`), so permission prompts are less of a concern.
- **Check the timezone when you create it,** so that 7:00 is your local time; I did not verify how `/schedule` handles timezones.

If you want no AI in the loop for routine version bumps, Dependabot or Renovate is the conventional alternative. kharos becomes worth a look only if you later want to fire ad hoc cloud sessions from the terminal and be notified as they progress.
