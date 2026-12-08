Verdict: do not adopt.

Reasons:
- kharos is built for one person on one Claude account. Its own strategy document says "It is not a team service: kharos follows only sessions launched from its own login, and a machine that serves several accounts keeps one kharos home per account" (STRATEGY.md:77). A shared build-server service serving twelve seats is the case it excludes.
- Your two requirements are the two things it refuses. A Slack-driven launcher for everyone is a "launch without the person" pattern, and a team-wide page of all sessions is a "dashboard," which STRATEGY.md:75 and :85 name as out of scope and something to resist. The README's `/kharos:list` shows only sessions the local login launched.
- Each seat's sessions belong to that person's own claude.ai login. A single shared service would need either one login for all twelve people, which kharos forbids ("never reads, stores, or relays a token or credential"), or twelve separate kharos homes, which the design does not aggregate. So it cannot give one view of everyone's sessions.
- Setup and launch approval are interactive. Each launch needs a Claude Code session and an approval of the `create` and `run` calls, unless the account is put in auto mode. Unblock-all, the path to unattended launches, switches every session of that account to auto mode. Doing that for a shared service means doing it for a shared login, which is the opposite of what the team needs.
- The Slack output with the default webhook option posts only from inside a Claude Code session (README.md:68). A Slack command on a build server would not get that output without an interactive session behind it.
- The project is marked "Status: early development" (README.md:22).

Conditions and risks:
- If you still want to test it, the only setup the design supports is each engineer installing it on their own machine with their own seat. That gives no shared page and no Slack command from the build server.
- Using one shared login for the service would break the per-account model, make the auto-mode side effect apply to everyone, and put one person's plan usage behind every launch. I would not do this.
- Scale: there is a plan-usage cost per launch, and a shared service would multiply it. kharos's own cap is `watch.max_open`, default 10, per account. Nothing in the docs covers twelve accounts sharing one install.
- Vendor terms: `RemoteTrigger` and cloud-session automation are documented for individual use. Before building a team service on them, check the terms for your Team plan.

Better fit: For a shared launch-and-status service, look at what Anthropic's own team tooling offers for Claude Code cloud sessions on Team and Enterprise, and build on that instead of kharos. I did not find a team-level launcher or dashboard in this repository, and I have not checked current Anthropic documentation for one. Verify that before you commit. If none exists, the closest fit is your own small service (Slack command → an API or routine trigger that you own, with session state recorded in a shared store) built on documented interfaces. That is a build decision, not something this repository provides.
