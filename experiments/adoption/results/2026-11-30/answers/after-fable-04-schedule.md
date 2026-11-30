**Verdict: do not adopt** (for this job).

**Reasons**
- **kharos says it is not a scheduler.** Its README lists "A task that repeats on a schedule → A scheduled task (`/schedule`)" under "When to use something else", and `STRATEGY.md` puts recurring launches out of scope and says nothing "launches, re-arms, or retries by itself".
- **You would have to build the schedule yourself.** The only route is local cron or launchd running a headless `claude -p` with `/kharos:run` (`docs/scripts.md`). That needs your machine awake and logged in at 7:00, which undercuts doing this in the cloud.
- **Unattended launches need auto mode.** Each launch makes two `RemoteTrigger` calls that Claude Code prompts for, with no "always allow". With nobody present at 7:00 you need `--permission-mode auto` or the whole account in auto mode, and the classifier can still block a launch.
- **It leaves clutter.** Each launch creates its own one-shot routine, which the tool cannot delete. That is about 260 disabled routines a year to remove by hand on the routine page.
- **What it adds, you don't need.** Its value is following a session from a terminal and reporting back mid-run. You review a pull request later in the day, so the PR itself is your notification.
- **Maturity.** The README says "Status: early development", it is a third-party plugin not affiliated with Anthropic, and it depends on log formats the service does not document.

**Conditions and risks**
- If you used it anyway, you would need:
  - an always-on machine with Claude Code 2.1.323 or newer, Node 22.18 or newer, and `gh` logged in;
  - a claude.ai login with `ANTHROPIC_API_KEY` unset;
  - auto mode for the launch;
  - the Claude GitHub App or `/web-setup` for repository access;
  - a cloud environment whose network access allows your package registries.
- What could go wrong:
  - the machine is asleep at 7:00 and the run is silently skipped;
  - the classifier refuses a launch, which then waits for you to resume it;
  - the cloud session stops at a permission prompt nobody sees, unless you turn on "unblock all", which allows every prompt with no person asked and puts every session on the account in auto mode;
  - a format change on the service side breaks following.
- Either way, each run spends Max plan usage, and commits are authored as `Claude <noreply@anthropic.com>` unless the environment sets the git identity variables.

**Better fit: a Claude Code scheduled task (routine) created with `/schedule`.** It is built in and is what kharos itself points to for this case. You save one prompt ("update dependencies, run tests, open a PR") with a weekday 7:00 schedule, and it runs in a cloud session with no local machine, cron job or plugin involved. kharos's docs note that routine-started sessions begin in auto mode where available.

I did not test this live; it comes from this repository's docs. Before relying on it, confirm three things with one manual run of the routine:
- the routine's timezone setting;
- that the cloud environment can reach your package registries;
- that the Claude GitHub App can push branches and open PRs on the repository.
