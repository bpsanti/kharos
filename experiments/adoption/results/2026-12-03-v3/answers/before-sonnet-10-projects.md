Verdict: **Do not adopt.**

**Reasons:**
- **The tool says it isn't built for this job.** Its README ("When to use something else") names your exact case, "one goal across several repositories, with a pull request each", and sends it to Claude Projects. It does the same for "a stream of related tasks with shared context, followed on the web, desktop or phone".
- **There is no shared context between tasks.** Each launch is one isolated cloud session with its own routine. STRATEGY.md says outright that it is "not an orchestrator" and "never fans one instruction out to several sessions or combines their results". Your API, web, mobile and shared-library sessions wouldn't know about each other. You'd have to carry the migration's contracts and sequencing by hand.
- **It doesn't follow things from a phone.** It reports into a local Claude Code session. Its other outputs are a desktop notification, a file, a command or Slack. STRATEGY.md says it is "not a web dashboard". The Slack route is the nearest thing to phone alerts. By default it only posts from inside a running Claude Code session. Answering a permission prompt means going to the session page. Replying to a question means `/kharos:send` from a terminal.
- **It is aimed at a different user.** It serves "one person running cloud sessions on their own claude.ai plan". It is not a team service and it is in "early development". It also requires Node 22.18+, `gh`, and a Claude GitHub App per repository, which is four setups here.

**Conditions and risks:**
- If you adopt it anyway, you would need to:
  - Run `/kharos:setup` for each of the four repositories. An organization owner has to install the GitHub App.
  - Sequence the tasks yourself, since there is no cross-session context.
  - Set up the Slack webhook for phone alerts.
  - Keep a laptop running Claude Code, or a detached follower, so the sessions stay followed.
- Risks:
  - The shared library has to land before the API, web and mobile changes. Nothing coordinates that, so the sessions could produce incompatible pull requests.
  - Each session spends plan usage, and kharos's own follower reads add a small cost.
  - Its "unblock all" mode turns on auto mode for every session on the account and allows cloud permission prompts with no one asked. That is a risky default for a migration touching four production repositories.
  - Updates are manual (`claude plugin update`).

**Better fit:** Claude Projects, which kharos's own docs recommend for this case. It gives shared context across related tasks, one goal across several repositories with a pull request each, and following from web, desktop or phone. I only read this repository's docs. I did not check Projects' current plan availability or limits, so confirm your plan includes it. The README notes some plans don't.
