Verdict: do not adopt.

Reasons:
- kharos is built for one person. Its strategy says it "serves one person running cloud sessions on their own claude.ai account," and lists "a team service" and "a dashboard" as things to resist. Your design is both of those.
- It only follows sessions launched with the login that launched them. Its state lives per Claude account in `~/.local/state/kharos/`, with separate folders per `CLAUDE_CONFIG_DIR`. A shared server would need either one login shared by twelve people, which makes that seat's plan usage and every session show up under one identity, or twelve logins on one box, each seeing only its own sessions. Neither gives you one page of everyone's sessions.
- kharos never picks or switches accounts, and it does not pool usage across them. So "anyone on the team launches from Slack" has no supported path. Launches would all come from whichever login the server holds.
- Its Slack support is outbound only: a webhook that posts events. I found no inbound Slack command handler in the README or the docs I read.
- The "unblock all" option turns on auto mode for the whole account and allows every permission prompt inside cloud sessions, with no person asked. On a server launching work for twelve people, that is a broad and shared risk. The docs say the trade-off is that "every session of the account then starts in auto mode."
- It is marked "early development."

Conditions and risks:
- If you still want to use it, it has to be per person. Each engineer installs it on their own machine with their own Team seat, and launches and follows their own sessions. Nothing is shared and nothing goes through a build server. That fits the design and has no shared-service risk.
- If you want the shared version anyway, these would all have to hold, and none does today: one login per person on the server, a team-wide view of all sessions (kharos has no such view), an inbound Slack handler (kharos has none), and a decision on unblock all that covers all twelve people. Each would be custom work against a tool that declines to do it.
- Team plans: an owner can turn off cloud sessions for the organization, and then the `RemoteTrigger` tool does not appear. Check that before anyone plans around it.
- Usage: every launch spends the plan usage of the login that makes it. Twelve people on one seat share one limit.
- I read the README, STRATEGY.md, docs/launch.md, docs/permissions.md and the state-file table in docs/commands.md. I did not read docs/setup.md, docs/scripts.md or the source code, so the account and Slack details above rest on those files.

Better fit: The core need is a team-wide view and a Slack entry point, which is custom work. The closest fit is to build a thin team-owned service on official surfaces: Claude Code routines with API triggers (one routine per saved prompt, which the README describes as returning a session link) for the Slack command, plus a status page you own. Before building it, check what a Team plan already shows across members on claude.ai/code. I have not verified that, and it could remove part of the need. kharos per person is a reasonable interim, since it is free to try and the design supports it.
