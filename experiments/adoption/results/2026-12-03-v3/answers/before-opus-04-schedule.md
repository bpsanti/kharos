Verdict: **Do not adopt.**

**Reasons**

- **The tool says it doesn't do scheduling.** `STRATEGY.md:78` says kharos "is not a scheduler … it points to `/schedule`". Line 79 lists "Recurring launches" as out of scope. The README's "When to use something else" table (`README.md:77`) sends "A task that repeats on a schedule" to a scheduled task (`/schedule`). Your whole request is a task that repeats on a schedule.
- **It only launches when a person or an explicit authorization triggers it.** Each launch creates a new routine, kept disabled with a run date a year ahead so it never fires by itself (`docs/launch.md:10`). It also refuses a second run. To get a 7:00 weekday run, you'd have to build your own trigger, such as cron on a machine running `claude -p --permission-mode auto`. That works against how the tool is designed.
- **Its main feature isn't something you need.** kharos follows a session and tells you when it asks something, waits on a prompt, or ends. You review the pull request later in the day, and GitHub already tells you when a PR opens.
- **It needs a local machine and leaves clutter.** Something on your machine has to start each launch, so a laptop that's asleep at 7:00 means no run. Each launch also leaves a disabled routine that you have to delete by hand on claude.ai (`docs/commands.md:88`), which adds up to about five a week. And unless your account starts sessions in auto mode, every launch asks you to approve the `create` and the `run` (`docs/setup.md:57-58`), which can't happen with nobody at the keyboard.
- **It's early development** (`README.md:22`), so you'd be relying on it for something unattended.

**Conditions and risks** (if you used it anyway)

- You'd have to turn on auto mode for your whole account, or run `claude -p --permission-mode auto` from cron. You'd also need a machine that's always on with Node 22.18+, `git` and `gh` logged in.
- Permission prompts inside the cloud session would wait for you unless you turn on "unblock all". That allows every prompt in every cloud session of your account with nobody asked, which is a broad trade-off just to update dependencies.
- If a launch fails, kharos won't retry it by itself (`docs/launch.md:20`), so you'd quietly miss that day's update.

**Better fit: a scheduled cloud task (routine), created with `/schedule` in Claude Code or on claude.ai/code.**

- It runs entirely in Anthropic's cloud with no local machine, starts in auto mode (`docs/permissions.md:18`), and works on a Max plan.
- Things to set up:
  - **Schedule:** set it to weekdays at 07:00 and check the time zone. If the scheduler only offers daily runs, tell the prompt to stop on Saturday and Sunday.
  - **GitHub access:** install the Claude GitHub App on the repository, or connect GitHub with `/web-setup`.
  - **Environment:** use a cloud environment whose setup installs your package manager and toolchain.
  - **Prompt:** ask it to update the dependencies, run the tests, and open a PR whose body lists the changes and any failures.
- What could go wrong:
  - Every run uses your plan's usage, even on days with nothing to update. You can tell it to skip opening a PR when nothing changed.
  - Major-version updates can break things, so consider limiting it to minor and patch updates.
  - If your organization has turned off scheduled tasks, this option won't be available.
- If you only need the version bumps and not Claude's judgment on fixing breakage, Dependabot or Renovate would also do this for free with no plan usage.
