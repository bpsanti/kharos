Verdict: **Do not adopt.**

**Reasons:**
- **The tool excludes this use.** `STRATEGY.md` (Scope) says kharos "is not a team service: kharos follows only sessions launched from its own login." It also says it is not "a web dashboard." You want both a shared service and a shared page, so the author has ruled out each requirement.
- **It is built around one person's login.** kharos is a Claude Code plugin that runs in a terminal. It launches through the `RemoteTrigger` tool, using the `claude` binary's login. Profiles, environments and sessions belong to one Claude account. Its docs say a machine serving several accounts keeps a separate kharos home for each. A build server would need twelve homes and twelve logins.
- **A shared login would have to hold twelve people's sessions.** If you ran everything under one seat, you would funnel twelve people's usage through one plan. Sessions would also be attributed to that one account, and kharos's `watch.max_open` cap (default 10) would be shared. The alternative, twelve people's credentials on a server, conflicts with kharos's design. Its stated rule is that it "never reads, stores, or relays a token," and it uses no one else's login.
- **Launches need a human approval.** `RemoteTrigger` asks for approval on every create and run, and an allow rule cannot make that durable (`docs/setup.md`, Launch approval). A Slack-triggered, unattended launch only works if the server account runs in auto mode. That is unblock-all, which sets `permissions.defaultMode: auto` for every session of that account. `STRATEGY.md` also says commands that spend usage are "typed by the person, never started by the model."
- **There is no Slack command interface.** Slack is an outbound notification output only (`docs/outputs.md`). Nothing receives a Slack slash command.
- **It is early development.** The README status says so, and some features in `STRATEGY.md` are marked "not built yet."

**Conditions and risks:**
Adoption would only make sense if you gave up the shared service and used kharos as a per-person tool. Each person would install the plugin on their own machine and run `/kharos:setup`. They could point the Slack output at a shared channel for notifications. That gives you notifications, not a launcher or a single page of all sessions.

If you built the service anyway by wrapping kharos, these are the risks:
- Sessions would run on one account's usage and be attributed to it.
- Account-wide auto mode would apply to that account.
- The tool's own design would be working against you.
- Org policy could turn off cloud sessions, or disable bypass or auto mode, and `RemoteTrigger` would not appear.
- It does not follow sessions launched from other logins, so the page would miss anything people start themselves.

I did not read the `src/` code or run the tests. The verdict rests on the README, `STRATEGY.md` and `docs/setup.md`, which are explicit about scope.

**Better fit:**
Nothing I read in this directory fits your case. The README itself points to Claude Projects for shared work followed on the web, desktop or phone. I did not verify what Projects offers for your needs, and it does not give you a Slack-launched service. If you need the Slack-to-session service, you would have to build a small service of your own. I haven't checked whether Anthropic offers an official surface that supports it, so that is the first thing to confirm. Check it against your Team plan's admin docs before you start building.
