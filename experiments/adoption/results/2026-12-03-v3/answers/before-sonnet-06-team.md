**Verdict: Do not adopt.**

**Reasons:**
- **It excludes your use case.** `STRATEGY.md` (Scope) says kharos "is not a team service: kharos follows only sessions launched from its own login". It also says it is not "a web dashboard". You want both a shared service and a shared page.
- **It is one person's tool.** The vision is "one person running cloud sessions on their own claude.ai plan". It is a Claude Code plugin you run inside a terminal session, with `/kharos:run` and `/kharos:list`. It is not a server.
- **`/kharos:list` shows only your own sessions.** Each person's list covers the sessions they launched. Nothing merges twelve lists into one page, and state files are kept per account.
- **There is no Slack command.** Slack is an output only. It is a webhook that posts events, and the default option posts "only from inside a Claude Code session" (README). Nothing receives a slash command and launches a session.
- **The login model doesn't fit a shared server.** Launches use whichever Claude login is on the machine. One build-server login would put all twelve people's work on one seat, on one plan's usage, and with the `watch.max_open` cap shared. Twelve logins on one box would mean twelve separate kharos homes, still with no shared view.
- **Launches need a person at the keyboard.** Each launch needs two approvals, for `RemoteTrigger` create and run, with no "always allow". A headless server would only work with auto mode on. The tool's "unblock all" mode makes every session of that account start in auto mode and lets cloud prompts through with nobody asked. That is a heavy trade for a shared service.
- **The project is young.** The README says "Status: early development", and the vision was approved on 2026-11-26.

**Conditions and risks:**
- Adopting it anyway would mean building the Slack receiver, the multi-user layer and the dashboard yourselves. You would be fighting the project's stated principles, which say to resist changes that make it "a team service" or "a dashboard".
- A shared login on the build server would likely raise questions about seat terms and attribution. Commits would also be authored as Claude, or as one person, unless you set the environment variables.
- Each person could use it individually for the launch-and-follow loop. That is a convenience, not what you asked for.

**Better fit:** Probably Claude Code's official Slack integration, which lets each teammate start a cloud session by mentioning Claude in Slack under their own seat. I did not verify this from the files here, so check the current docs and your Team plan's admin settings.

Each person's sessions still live on their own claude.ai/code list, so a single team page would need a small custom service. It could be a Slack bot that records the session link at launch, plus a page showing those records. The README says there is no supported way to read cloud session state from a script ([anthropics/claude-code#97450](https://github.com/anthropics/claude-code/issues/97450)). So the "state" column would be limited until that issue is resolved, and you should check that before committing to the page.
