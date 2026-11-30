**Verdict:** Do not adopt.

**Reasons:**
- **It doesn't schedule anything, on purpose.** `STRATEGY.md` says kharos is "not a scheduler" and lists recurring launches as out of scope. Its own README table (`README.md:29`) says that for "A task that repeats on a schedule", you should use `/schedule`.
- **Every launch needs a person.** Its rule is "One fire, by a person": the person types each launch, and each one asks for your approval before it runs (`README.md:57`). You want a run at 7:00 while nobody is there. You could get around this with cron plus `claude -p --permission-mode auto` and the opt-in "unblock all" mode, but that works against the tool's design.
- **It solves a problem you don't have.** kharos is built to launch a cloud session from your terminal and follow it live: background followers, alerts, and sending messages mid-run. You only want to review a pull request later in the day, so all of that is extra machinery, extra state in `~/.local/state/kharos`, and some extra plan usage (each follower check runs a small Haiku session).
- **It leaves clutter.** Each launch creates its own disabled routine that kharos can't delete (`README.md:310`). A weekday job would leave about 250 of them a year for you to delete by hand.
- **It's early.** The README says "Status: early development." It's a third-party plugin and isn't affiliated with Anthropic.

**Conditions and risks** (these apply to any cloud-based setup, including the better fit below):
- **GitHub access:** the Claude GitHub App needs access to the repo, or you run `/web-setup`. In a GitHub organization, only an owner can install the app.
- **Cloud environment:** it must be able to reach your package registries and run your install and test commands. Otherwise the update fails or opens a PR that was never tested.
- **Permission prompts:** scheduled sessions run in auto mode, but they still stop at `ask` rules (from your organization or the repo's `.claude/settings.json`). They also stop after the safety check blocks 3 actions in a row. If that happens, the run sits waiting and no PR appears. Check those rules first.
- **The prompt itself:** spell out the whole job in the task prompt, since nobody will be there to answer questions. For example: create a branch, update dependencies, run the tests, open a PR whose description lists the version changes and any test failures, and don't merge.
- **Plan usage:** each run uses your Max plan's usage, the same as any other session. A large lockfile rebuild every weekday adds up.
- **Time zone:** set the schedule to weekdays at 07:00 and confirm the time zone it uses.

**Better fit:** Claude Code's built-in scheduled tasks (`/schedule`). They're made for exactly this: a recurring cloud session on your Max plan that runs unattended and opens a PR. There's nothing extra to install and nothing local to keep running, and kharos's own docs recommend them for this case. If you mostly need plain version bumps and not Claude's judgment, Dependabot or Renovate are cheaper still and don't use plan usage.
