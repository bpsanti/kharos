**Verdict:** Do not adopt.

**Reasons**

1. **The project says it isn't a team service.** `STRATEGY.md:75`: "It is not a team service: kharos follows only sessions launched from its own login, and a machine that serves several accounts keeps one kharos home per account." Line 83 lists "turns kharos into … a team service, or a dashboard" as a change the project will resist. You'd be building against its stated direction, not just past a missing feature.

2. **One build server would need all twelve logins on it.** Everything is tied to one Claude account: profiles, environments, sessions and the follower (`docs/setup.md:70-77`). A session launched from one account shows as `invisible` to any other login (`docs/states.md:66,86`). Launching "for anyone on the team" would mean logging all twelve people's claude.ai accounts into the server, each in its own `CLAUDE_CONFIG_DIR`, and having the service pick which one to act as. kharos also refuses "anyone else's login" (`STRATEGY.md:78`). Putting everyone's personal seat credentials on a shared box is the main risk, whatever tool you use.

3. **No "one page" exists.** "kharos is not a web dashboard" (`STRATEGY.md:73`). `/kharos:list` shows only the current account's sessions in a terminal. Twelve separate state folders don't add up to a team view.

4. **Slack only goes out, not in.** The Slack output posts to an incoming webhook (`docs/outputs.md:19`). Nothing receives a slash command. With the default option it posts only from inside a running Claude Code session, not from a background process on a server (`docs/outputs.md:37-39`). You'd write the Slack command handler yourself.

5. **Running it unattended means loosening permissions.** Each launch needs two approvals (`create` and `run`) unless the account starts its sessions in auto mode (README lines 39-43, 165). A server with no one at the keyboard would need auto mode on all twelve accounts. That also changes those people's own interactive sessions. "Unblock all" goes further and allows prompts inside cloud sessions with no person asked.

6. **It's early-stage and built on undocumented formats.** The README says "Status: early development." Session state comes from log formats the service doesn't document, kept as recorded fixtures (`STRATEGY.md:17`).

**Conditions and risks**

There are no reasonable conditions under which the shared-server design works. It would take all of the following:
- All twelve logins kept on one server.
- Auto mode on for every account.
- A Slack command handler you build.
- A dashboard you build that combines twelve kharos state folders.
- A tool whose maintainer has said it won't support this.

What could go wrong:
- One compromised build server exposes every member's seat.
- Launches run under the wrong person's account.
- Your Team plan's terms on sharing seat credentials may forbid it. Check with your Anthropic admin before any shared-login design.
- Upstream changes could break your glue code.
- An owner can turn off cloud sessions for the org, and then the `RemoteTrigger` tool disappears (README line 87).

kharos is a reasonable choice for a different, smaller pattern: each engineer installs it on their own machine with their own login and points the Slack output at a shared team channel. That gives a rough shared feed of "needs you / done" events. It doesn't give you the Slack launch command or a real status page.

**Better fit**

Nothing I found here, or that I can confirm exists, does all of it: launch from Slack, under each person's own seat, from one server, with a team-wide session page. As of kharos's own notes (anthropics/claude-code#97450), Claude Code has no supported way to start, read and stop cloud sessions headlessly, and claude.ai/code lists only your own sessions.

- **Most realistic now:** each person launches their own sessions (claude.ai/code, `claude --cloud`, or kharos locally) and posts events to a shared Slack channel. Visibility comes from the channel, not from a dashboard.
- **If a central launcher is a hard requirement:** look at a CI-based setup such as Claude Code in GitHub Actions, where runs are visible to the team in the Actions tab. It's billed and authenticated differently from your Team seats (typically an API key), so confirm cost and terms first.
- **Ask Anthropic** whether a team-level session view or launch API is planned before building your own.
