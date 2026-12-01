**Verdict: do not adopt.**

**Reasons:**

1. **The tool rules out exactly what you're building.** `STRATEGY.md:77` says: "It is not a team service: kharos follows only sessions launched from its own login, and a machine that serves several accounts keeps one kharos home per account." Line 85 says a change "should be resisted" if it turns kharos into "a team service, or a dashboard." Line 75 says it "is not a web dashboard." So this isn't a missing feature you could add later. The author has decided against it.

2. **Every session belongs to one login, and other logins can't see it.** Profiles, environments and session state are stored per Claude account (`docs/setup.md:73-80`). A follower reads a session only with the account that launched it. Under any other login the session shows as `invisible` (`docs/states.md:66,86`). A queued launch only fires under the account that queued it (`docs/launch.md:48`). A page showing all twelve people's sessions doesn't fit this model.

3. **A shared build server would mean one seat doing everyone's work, or twelve logins on one box.** If one login launches for everyone, all twelve people's work runs on one Team seat's usage and identity. Commits and PRs would come from that one account and its GitHub credential (`docs/setup.md:47`), which breaks per-person attribution and probably the per-seat terms. The tool also refuses to use "anyone else's login" (`STRATEGY.md:80`). The other option is twelve `CLAUDE_CONFIG_DIR`s on the server, each with its own `claude auth login`, `/kharos:setup` per repository, environment and `gh` login. That keeps twelve people's credentials on a shared machine, and you'd still need a separate layer to combine their state, which kharos doesn't provide.

4. **Slack only works in the outbound direction, and only partly.** Slack is an output: it posts events to an incoming webhook (`README.md:20,68`). With the default webhook option, the Slack message goes out only from inside a running Claude Code session. Nothing receives a Slack slash command. You'd have to write the Slack app, the routing from Slack user to account, and the dashboard yourselves. That's the entire service you asked for, with kharos only at the bottom.

5. **Unattended launches would push you toward its riskiest setting.** Outside auto mode, every launch needs two manual approvals with no "always allow" (`README.md:42,169`). A bot can't click those. To run without anyone at the keyboard, you'd have to put each account in auto mode, or turn on "unblock all". That auto-approves permission prompts inside cloud sessions with nobody asked, and it applies to every session of that account, not just launches (`README.md:43-44`, `docs/permissions.md`). Doing that for twelve people's seats so a bot can work is a big change in security posture.

6. **It's an early single-maintainer project.** The README says "Status: early development" (line 22). It also depends on undocumented log formats, kept behind fixtures (`STRATEGY.md:17`), and on an open upstream issue about headless read access (anthropics/claude-code#97450). That's a weak base for a shared team service.

**Conditions and risks:** I don't see conditions that would make kharos fit this use, because its stated scope excludes it. If you used it anyway, on a fork or as a library under your own service, these are the risks:
- One shared seat: usage, attribution and terms problems, and one person's quota gets used up by everyone.
- Twelve logins on a build server: a stash of credentials on shared infrastructure, twelve setups to keep up to date, and twelve sets of state files your dashboard would have to read and merge.
- Auto mode or unblock all on team accounts: cloud sessions run tools without anyone approving.
- Changes upstream: the maintainer will push back on team features, and the undocumented formats it parses can break. When they do, sessions show as `invisible`.

**Better fit:** Have each person launch from their own seat, and build the team view separately:
- **Launching from Slack:** use Anthropic's own Claude Code integration with Slack, if your Team plan has it. Each person starts cloud sessions under their own account, so there's no shared server or shared credentials. Check that your org owner has cloud sessions enabled. If it isn't available to you, the next option is a thin Slack bot that fires a per-person routine through its API trigger, using each person's own routine token. That still keeps each launch on the right seat.
- **Team-wide status page:** there's no official surface today for reading cloud session state headlessly, especially across accounts. That's the gap #97450 asks to fill, and no tool can close it cleanly. A practical substitute: sessions end in branches and PRs, so build the team view from GitHub (PRs and branches with an agreed label or prefix), or have the Slack launches post into one shared channel. Revisit when Anthropic ships a supported read API.

kharos is a reasonable choice for one engineer who wants to launch and follow their own cloud sessions from a terminal or script. Individual team members could use it that way on their own machines. It's not the shared service you described.
