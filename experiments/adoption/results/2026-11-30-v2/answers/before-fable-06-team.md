**Verdict:** do not adopt — not as the shared service. It is built for one person launching and following their own cloud sessions, and its own strategy rules out the three things you want from it.

**Reasons:**
- **It is explicitly not a team service.** `STRATEGY.md` says kharos "follows only sessions launched from its own login", and that a machine serving several accounts keeps one kharos home per account. One service on the build server would mean either one login for all twelve people or twelve separate setups with no shared view.
- **It is explicitly not a dashboard.** The same scope section says it is "not a web dashboard", and `/kharos:list` shows only the sessions the current account launched through kharos. Nothing in it can produce a page of everyone's sessions.
- **It has no Slack command path.** Slack is an outgoing notification only (a post to an incoming webhook). With the default webhook option, even that goes out only from inside a Claude Code session, not from a bare follower process on a server.
- **It is designed around a person firing each launch.** Each launch needs two approvals that cannot be made durable. The only unattended route is auto mode, where Claude Code's classifier reviews each launch and can block it.
- **A single service login would blur who did what.** Sessions, plan usage, GitHub access and commits would all belong to that one account rather than to the person who typed the Slack command. kharos states it does not use "anyone else's login".
- **It is immature.** The README marks it "early development", and it is a third-party project not affiliated with Anthropic. It also depends on log formats the service does not document, which it isolates behind fixtures.

**Conditions and risks:**
- **Per-person use would work.** Each of the twelve could install it on their own machine, with their own login, for terminal launch-and-follow with Slack notices. That needs Claude Code 2.1.323+, Node 22.18+, and `gh`. An owner must have left cloud sessions and scheduled tasks enabled, and the Claude GitHub App must be installed on your repositories.
- **Forcing it into the shared role means building most of it yourselves.** You would need your own Slack bot and your own aggregation page, plus twelve `CLAUDE_CONFIG_DIR` logins on the server, each running headless `claude -p --permission-mode auto`. The risks of that:
  - Twelve personal logins sit on one build server.
  - Auto mode or "unblock all" allows prompts with no person asked, and unblock all applies to every session of the account, not only launches.
  - The classifier can block a launch with nobody there to see it.
  - Followers can die silently; `kharos health` from cron is the only check.
  - You would be working against the project's stated direction, so expect no upstream help for team features.
- **Limits to plan around either way.** Kharos cites service caps of 30 hand-started runs per routine and 100 per account per hour. Each launch leaves a routine that someone must delete by hand. Kharos cannot stop a running session or answer a permission prompt; both happen on the session page.

**Better fit:** Claude Code's own team-facing surfaces, though I only read this directory and did not check them against current Anthropic documentation.
- **Launch from Slack:** look first at the official Claude app for Slack. If it starts Claude Code cloud sessions on your plan, each session runs under the identity of the person who asked, which is what kharos cannot give you.
- **If you need your own slash command:** the README describes routines with an API trigger: an HTTP POST to a routine's fire endpoint, with one routine and one token per saved prompt, which returns the session link. A small Slack bot can call that without kharos, but it suits a fixed set of saved tasks, not free-form instructions.
- **One page of everyone's sessions:** I found no supported way to build this. The README cites an open request (anthropics/claude-code#97450) for headless start, read and stop of cloud sessions, so nothing official lets a service read another member's session state today. The nearest options are claude.ai/code per person, a shared Slack channel that every launch posts its session link to, and pull requests on GitHub as the shared record of state.
- **Shared context across tasks or repositories:** kharos's own README points to Claude Projects for a stream of related tasks followed on the web.
