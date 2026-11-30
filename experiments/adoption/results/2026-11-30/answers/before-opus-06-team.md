**Verdict:** Do not adopt.

**Reasons:**

1. **It is built for one person, not a team.** `STRATEGY.md:75` says: "It is not a team service: kharos follows only sessions launched from its own login, and a machine that serves several accounts keeps one kharos home per account." `STRATEGY.md:78` adds that it does not use "anyone else's login". Your plan is one service on a build server launching for twelve seat holders, which is the case the tool rules out.
2. **It has no Slack command.** Its Slack support only sends messages out, through an incoming webhook (`docs/outputs.md:19`, `:34-38`). There is no slash command or bot. Launches are meant to be typed by a person in Claude Code (`STRATEGY.md:25`, `README.md:181`), so a Slack front end would have to be built from scratch.
3. **It has no shared page.** `STRATEGY.md:73` says "kharos is not a web dashboard", and `:83` treats becoming "a team service, or a dashboard" as a change to resist. `/kharos:list` only shows the sessions of the account that is logged in.
4. **Twelve logins on one server would be fragile and risky.** Each session can only be followed by the account that launched it. Under any other login it shows as `invisible` (`docs/states.md:66`, `:86`), and a queued launch won't fire under another login (`docs/launch.md:48`). To make it work you would need all twelve claude.ai logins on the build server, one `CLAUDE_CONFIG_DIR` each, plus logic to switch between them. That puts personal Team seat credentials on shared infrastructure, which the tool avoids on purpose.
5. **Unattended launches need auto mode for the whole account.** A launch without a person approving it needs the account's sessions to start in auto mode (`docs/setup.md:61-62`, `docs/follow.md:130`). That changes how every session of each person's account behaves, not just the launches from Slack.
6. **It is early-stage software.** The README says "Status: early development." It relies on log formats the service doesn't document, which it handles with recorded test logs (`STRATEGY.md:17`).

**Conditions and risks:** No setup makes it fit the shared design. Forcing it would mean:
- storing twelve people's claude.ai logins on the build server
- switching auto mode on for every account
- building the Slack command and the shared page yourselves
- working against the author's stated scope, so upstream changes would likely keep breaking your additions

Sharing seat logins on a service may also conflict with your Team plan's terms, so check that before trying anything like this. The one use that does fit: each engineer runs kharos on their own machine, and everyone's `slack` output points at one shared channel (one webhook, `docs/outputs.md:10`). That gives a channel-wide feed of events like "needs you" and "finished". It is per person, not a service, and still has no Slack launch command or dashboard.

**Better fit:**
- **For launching from Slack:** Claude's own Slack integration (Claude Code in Slack). Each person mentions Claude in a channel, and the session runs on Claude Code on the web under their own seat. That gives you the Slack launch with no shared server and no shared logins. Confirm your Team admin has enabled it.
- **For one page with everyone's sessions:** Nothing in this directory provides it, and I'm not aware of a built-in team-wide session view on a Team plan. The admin analytics show usage, not live session state. Confirm with Anthropic or in your admin console.
- **If one central service with a shared dashboard is a hard requirement:** build it on the Claude Agent SDK with an organization API key. A central service and API billing are what that is designed for. Keep it separate from the personal Team seats, and accept that it bills through the API instead of using seat usage.
