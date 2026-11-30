Verdict: **Do not adopt.**

**Reasons:**
- **Its own scope excludes your use case.** `STRATEGY.md` says kharos "is not a team service" and "not a web dashboard". It follows only sessions launched from its own login. You want a shared team service and a dashboard, so it fails both requirements by design.
- **It is a per-person Claude Code plugin, not a server.** State lives in the local files `~/.local/state/kharos/sessions.json` and `events.jsonl`. Launching and reading go through `claude` and the `RemoteTrigger` tool inside a Claude Code process. A single shared instance would only see its own launches, never the other eleven people's sessions.
- **It has no Slack command intake.** Slack is an output only, a webhook that posts events out. Nothing receives a slash command. You would build that part yourself.
- **One server login can't serve twelve seats.** Each session would be launched and billed under whoever's claude.ai login is on the build server. Sessions would not belong to the requester, and usage would hit one seat. The README says the tool never relays anyone's login, and the strategy says a machine serving several accounts keeps one home per account. You would need twelve separately logged-in accounts on the server, which is the credential handling it deliberately avoids.
- **Launches need a human approval step.** Every `RemoteTrigger` create and run asks for approval. Headless use needs `--permission-mode auto`, or "unblock all", which puts every session of that account into auto mode and adds a permission hook on a side branch. That is a poor default for an unattended shared service.
- **No cost visibility.** The run log has no token or cost data, so a shared service can't show who spent what.

**Conditions and risks:**
- Per-person use would work if each of you installs it and accepts the requirements. These are a Pro, Max, Team or Enterprise login, Claude Code 2.1.323 or newer, and Node 22.18 or newer. The Claude GitHub App must be installed, and an org owner must allow cloud sessions.
- The project is marked "early development", and the repository has no git history in this checkout to judge its maturity. It is also not affiliated with Anthropic.
- I did not read the source in `src/` line by line. The verdict rests on the README, the strategy and the setup docs, and the strategy states the team-service exclusion outright.
- Forking it into a team service would work against its design: a registry keyed per account, a local-file lock, and a follower model that depends on a local `claude -p`. You would also take on the login-handling risk.

**Better fit:** None of the options I found in this directory fits your case. Its own comparison table points elsewhere for related needs:
- **Claude Projects:** it is the strategy's answer for shared, web-followed work, and the README lists it for "followed on the web, desktop or phone". I did not check whether it covers Slack launching or a single team-wide session view.
- **claude.ai/code:** it already lists each person's own sessions.
- **A small service you build yourself:** it would need Slack slash-command intake and a per-user identity for each launch. For the single page, you could use claude.ai/code per person or add your own registry.

Before building, check Anthropic's current docs for a Team-level Slack integration and shared session visibility. I can't confirm from this directory whether one exists.
