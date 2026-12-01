**Verdict:** Do not adopt.

**Reasons:**
- **It rules out being a team service.** `STRATEGY.md` (Scope) says "It is not a team service: kharos follows only sessions launched from its own login." A shared service on a build server would have to run under one account's login, so all twelve people's sessions would use one seat's plan usage and identity. Twelve seats would go unused.
- **It rules out being a dashboard.** The same section says "kharos is not a web dashboard." `/kharos:list` only shows the sessions that one login follows, in a terminal. You want a single page showing everyone's sessions.
- **Slack is output only.** The Slack support in `docs/outputs.md` is an outbound webhook for events. Nothing receives a Slack slash command, so there is no way to start a launch from Slack.
- **It is built around a person approving each launch.** The README says each launch needs two `RemoteTrigger` approvals (`create` and `run`), with no "always allow". Without a person at the keyboard, you must put the account in auto mode, and then every session on that account runs in auto mode. The `unblock-all` option also auto-allows permission prompts inside cloud sessions. Doing that on a shared build-server login is a poor trade.
- **Setup is interactive and per person.** It needs `/kharos:setup`, `gh`, a GitHub App or `/web-setup` token, and a Claude Code session on the machine. The README calls the project "early development" and says it is not affiliated with Anthropic.
- **The intended use is different.** It is for one person handing work off from their own terminal or scripts.

**Conditions and risks:** I'd only reconsider it for one case: each person runs it on their own machine for personal launch-and-follow, with the Slack webhook as a notification. That does not meet your requirements, so it is not a route to them. If you forced it onto a build server anyway:
- One shared login would hide who launched what.
- Auto mode and unblock-all would apply to all sessions on that login.
- A `claude auth login` on the server would be a single point of failure.
- The `watch.max_open` cap would apply to one account for everyone.
- You would have to write the Slack intake and the dashboard yourself, and the project's own scope says it resists those changes.

**Better fit:** Anthropic's Claude Code in Slack integration, where a person mentions Claude in Slack and it starts a Claude Code on the web session. It uses each person's own connected Claude account, so each of your twelve seats is used. It needs no server of yours. I have not verified its current Team-plan availability or whether it offers a team-wide session view, so check Anthropic's documentation before relying on it. For the shared page, I know of no official team-wide view of everyone's sessions. If the Slack integration lacks one, build a small service of your own. It would take the Slack command and ask each requester to authorize their own session. The alternative is to have each person's sessions post status to a shared Slack channel. Either way, avoid running everything under one shared login.
