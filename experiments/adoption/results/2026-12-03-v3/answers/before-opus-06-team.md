**Verdict: do not adopt.**

**Reasons**

1. **The tool rules out this exact use.** `STRATEGY.md:77` says: "It is not a team service: kharos follows only sessions launched from its own login, and a machine that serves several accounts keeps one kharos home per account." Line 85 also lists turning it into "a team service, or a dashboard" as a change to resist. You want a shared service for twelve people, so you would be working against its design and its roadmap.
2. **There is no shared page.** `STRATEGY.md:75` says "kharos is not a web dashboard." Its only view is `/kharos:list`, which runs inside a Claude Code session and shows the sessions launched from one login. A team-wide page with everyone's sessions doesn't exist and isn't planned.
3. **The account model doesn't fit twelve Team seats.** Each launch runs under the claude.ai login on the machine and uses that seat's plan usage (README:86-87; API keys don't work). The build server could work in one of two ways, and both are bad:
   - **One shared login:** everyone's work runs on one person's seat. That person's usage pays for all twelve people's sessions, and you can no longer tell who launched what.
   - **Twelve logins:** you would need twelve `CLAUDE_CONFIG_DIR` homes holding twelve people's claude.ai credentials on one server. Each person's sessions would only be visible in their own home, so you still wouldn't get one combined view.
4. **Slack only works in one direction.** The Slack output posts events to an incoming webhook (`docs/outputs.md:19`). Nothing receives a Slack command. With the default setup, a Slack post only goes out from inside a running Claude Code session with kharos loaded, not from a background follower process (`docs/outputs.md:38-39`). You would have to build the slash-command receiver, the user-to-account mapping and the dashboard yourselves. That's most of what you asked for.
5. **Running it unattended has a security cost.** Without auto mode, each launch needs two manual approvals, and Claude Code offers no "always allow" for them (README:42, 169). To launch from Slack with nobody at the keyboard, you'd have to turn on auto mode for the whole account. "Unblock all" goes further and approves the permission prompts inside cloud sessions without asking anyone. On a shared server taking commands from Slack, that means anyone who can type the command gets sessions that run without oversight.
6. **It's early and maintained by one person.** The README says "Status: early development," and it depends on undocumented log formats that it isolates behind fixtures. That's a weak base for a service twelve people rely on.

**Conditions and risks** (in case you build around it anyway)

- **Accounts:** every member's login would have to live on the build server in its own kharos home. That puts twelve people's credentials in one place, and a breach of that server exposes all of them. Your Team owner and Anthropic's terms would have to allow it. Sharing one seat is likely a terms and attribution problem as well as an operational one.
- **Glue code:** you'd have to write and run the Slack slash-command handler, the code that maps a Slack user to the right kharos home, and a page that combines twelve sets of state files. That custom layer is fragile.
- **Auto mode:** it would have to be on for every account, and that affects all of those people's sessions, not just Slack launches. Unblock all would turn Slack access into approval-free execution.
- **Limits and cost:** `watch.max_open` is a per-account cap, so there's no team-wide limit. Each follower read is a small headless Haiku call, which adds a little usage per session.
- **Reliability:** Team owners can turn off cloud sessions or scheduled tasks, and then the `RemoteTrigger` tool disappears and launches stop working. A change in an undocumented format would make sessions show as `invisible` across the whole team at once.

**Better fit**

- **For launching from Slack:** Anthropic's own Claude integration for Slack, if your Team plan has it. It starts Claude Code cloud sessions from Slack under each person's own seat, so usage is billed to the right seat, you know who launched what, and no shared credentials sit on a server. Check it's enabled in your Team admin settings.
- **For the shared page:** claude.ai/code already lists each person's own cloud sessions. I can't confirm an official view of the whole team's sessions. If you need one, the cleanest source is GitHub: each session ends as a branch or pull request, so a GitHub project board or a saved PR filter can show everyone's work without holding anyone's Claude credentials.

kharos itself is still fine for one engineer who wants to launch and follow their own cloud sessions from a terminal or script. That's what it was built for, but it isn't what you're asking for.
