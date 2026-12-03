**Verdict:** do not adopt, for this job.

**Reasons:**
- **kharos is not a scheduler, and says so.** Its README routes "a task that repeats on a schedule" to `/schedule`, and `STRATEGY.md` lists recurring launches as out of scope and something to resist.
- **Its design works against a recurring job.** Each launch gets its own routine, created disabled, fired exactly once and never reused. Daily use would leave about 260 dead routines a year, which the tool cannot delete; you would remove each by hand on its routine page.
- **The 7:00 trigger would have to come from your own machine.** You would need cron or launchd running `claude -p --permission-mode auto '/kharos:run "..."'` on a machine that is awake, online and logged in to claude.ai. That defeats the point of "in the cloud".
- **Unattended firing depends on a classifier.** Launches need two approvals with no "always allow", so nobody-at-the-keyboard runs rely on auto mode approving the create and the run each morning. A refusal means no pull request that day.
- **What it adds, you don't need.** Its value is following a session live from a terminal, messaging it mid-run and getting notified. You review a pull request hours later, and the pull request is already your notification.
- **It is immature.** It is version 0.4.0, marked "early development", from a single author, and it parses undocumented log formats.

**Conditions and risks:** if you used it anyway, all of the following would have to hold:
- An always-on machine with Node 22.18 or newer, `gh`, a valid claude.ai login and no `ANTHROPIC_API_KEY` set.
- Auto mode available, with the classifier approving every launch.
- Routines cleaned up by hand periodically.
- `kharos health` monitored so a dead follower is noticed.

What could go wrong:
- **Silent misses:** a sleeping laptop, an expired login or a classifier refusal means no pull request that morning.
- **Stalled sessions:** a cloud permission prompt stops the session until you answer it on the session page. The workaround, `unblock-all`, puts every session on your account in auto mode and allows cloud prompts with no person asked.
- **Breakage:** a change to Claude Code or the log format can break an early-stage plugin.

**Better fit:** a Claude Code scheduled task (routine), created with `/schedule`, which is on your Max plan and is what kharos itself recommends.
- **What it does:** one saved prompt (update dependencies, run the tests, open a pull request) on a weekday 7:00 schedule, running entirely in Anthropic's cloud against your GitHub repository.
- **Why it fits:** it needs no local machine, no per-launch approval and no extra plugin, and it reuses one routine instead of creating a new one each day.
- **What to check when setting it up:**
  - GitHub access for Claude is connected (the Claude GitHub App or `/web-setup`).
  - The cloud environment can install your dependencies and run your tests.
  - The schedule's timezone is the one you mean.
  - The prompt says what to do when there is nothing to update or the tests fail.

I did not test `/schedule` here; that recommendation rests on kharos's own docs and the routines docs they cite.
