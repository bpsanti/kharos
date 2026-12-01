**Verdict:** Do not adopt.

**Reasons:**

1. **The project rules this out itself.** `STRATEGY.md:75` says: "It is not a team service: kharos follows only sessions launched from its own login, and a machine that serves several accounts keeps one kharos home per account." Line 83 also lists turning kharos into "a team service, or a dashboard" as a change to resist. You want both a team service and a dashboard.
2. **It only sees sessions from the login it runs under.** Launching uses the `RemoteTrigger` tool in the `claude` binary, under whichever claude.ai account is logged in (README:18–19, 85–86). For a shared server to launch "for anyone," you would have to choose between two bad options:
   - **One login for everyone.** All twelve people's work would spend one person's seat and run as that person. That defeats the point of twelve seats and is probably against the seat terms.
   - **Twelve logins on the build server.** Each would need its own kharos home. That means twelve personal claude.ai credentials sitting on a shared machine, and still no combined view.
3. **Nothing comes in from Slack.** The Slack support only posts outward to an incoming webhook (`docs/outputs.md:19`). Nothing receives a slash command. By default, even that outbound message is only sent from inside a running Claude Code session (README:67).
4. **There's no shared page.** `/kharos:list` is a terminal command that shows one account's sessions. The strategy says outright that it "is not a web dashboard" (`STRATEGY.md:73`).
5. **Launches assume one person at the keyboard.** Each launch needs two approvals unless the account starts every session in auto mode (README:39–43, 165). On a shared service, the only way around that is "unblock all." That puts the whole account in auto mode and approves permission prompts inside cloud sessions without asking anyone. That's a poor default for a service that runs on behalf of other people.
6. **It's young.** It's marked "Status: early development" (README:22). It relies on formats the service doesn't document, which it keeps isolated behind recorded test fixtures (`STRATEGY.md:17`).

**Conditions and risks:** If you built it anyway, you would have to write your own Slack slash-command receiver and your own dashboard, and run twelve separate kharos homes with twelve logged-in accounts on the build server. The risks:
- Personal credentials stored on shared infrastructure, where anyone with server access could launch work as a colleague.
- Plan usage charged to the wrong person.
- Unattended auto mode approving prompts with no one checking.
- Breakage when the undocumented formats change.

At that point kharos would be a small part of the system, and you'd be working against its stated design.

**Better fit:** Anthropic's official Claude app for Slack, which can hand coding tasks to Claude Code on the web. Each person launches from Slack under their own Team seat, so no shared server holds anyone's credentials, and every session's link shows up in the Slack thread. For a shared view of state, the simplest option is one team channel where those threads live, plus the branches and pull requests on GitHub. I haven't confirmed whether claude.ai offers an admin page listing every team member's cloud sessions. Check your Team admin console and Anthropic's current docs before you build a custom dashboard.

If someone on the team wants to launch and follow their own cloud sessions from a terminal or script, kharos does fit that single-person case.
