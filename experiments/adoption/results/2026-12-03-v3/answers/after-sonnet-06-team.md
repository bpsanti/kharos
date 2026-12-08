Verdict: **Do not adopt.**

**Reasons**
- **It rules out a team service.** `STRATEGY.md` says kharos "is not a team service". It follows a session only with the login that launched it. It also says it is not a web dashboard, and it says changes that turn it into one "should be resisted". You want both a shared service and a single page.
- **It runs as one person's plugin.** It's a Claude Code plugin that runs on one person's machine and uses that person's `claude auth status` login. It keeps its own state per account and does not pool anything. A shared build-server service that acts for twelve people doesn't fit this model. It would either run everything under one seat or need twelve separate profiles on the server.
- **There is no Slack command trigger.** The only Slack feature is an outbound webhook that posts events. The README says that with the default webhook option, a Slack message goes out only from inside a Claude Code session. Nothing receives a Slack slash command and launches a session.
- **Launches are designed around a person at the keyboard.** The strategy and README require that a person types the launch, or that their instructions explicitly authorize an agent to launch. Without auto mode, each launch needs two approvals (`create` and `run`), and Claude Code offers no "always allow" for them. A Slack-triggered launch with nobody present would only work if the account runs in auto mode.
- **Its main workaround is risky for a shared server.** To run unattended, the README recommends "unblock all". That turns on auto mode for every session of the account and allows prompts inside cloud sessions with no person asked.
- **It is early development.** The README says "Status: early development", and parts of the strategy are marked "not built yet".

**Conditions and risks**
I'd only revisit this if the team dropped the shared-service requirement and each member ran it on their own machine. In that case you'd get per-person launch and follow, with Slack notifications as the only shared part.

If you tried to force it into your design anyway:
- All sessions would run under one seat and one person's plan usage, which defeats your twelve seats.
- You'd have to build your own Slack receiver and dashboard on top, and the dashboard would be unsupported by this tool.
- Unattended launches would need auto mode or "unblock all", which is the permissive setup described above.
- The Slack webhook URL is the one secret the tool reads, and it would sit on the server.

**Better fit**
- **Build it directly on the official surfaces.** The README says a routine's HTTP API trigger starts a session and returns the session link. It also says there is no supported way to read a session's state from a script (anthropics/claude-code#97450). You'd write a small Slack slash-command handler that fires the routine. The routine would be one per saved prompt, each with its own token. The shared page could list the session links and who launched them, but not live state, until that issue is resolved.
- **Check the Claude Code Slack integration first.** I'm going from my own knowledge here, not from anything in this directory. As I understand it, Claude Code on the web can be driven from Slack by mentioning Claude. If that works with your Team plan, it would cover the Slack launch and show sessions on claude.ai/code without any custom service. Verify this against the current docs.
- **The README names Claude Projects** for streams of related tasks followed on the web, desktop or phone. It doesn't claim Projects is a shared team dashboard, so check that separately.
