**Verdict: do not adopt.**

**Reasons**

1. **The tool says it is not a team service.** `STRATEGY.md:78` says: "It is not a team service: kharos follows a session only with the login that launched it." `STRATEGY.md:86` lists "a team service" as a change the project will resist. You want the opposite: one service that launches sessions for twelve people.
2. **A shared build server would have to hold all twelve logins, and kharos won't work that way.** It only uses the claude.ai login of whoever runs Claude Code, and it says it "does not use … anyone else's login" (`STRATEGY.md:81`). Its multi-account feature (`README.md:271-283`) is meant for one person with several accounts on their own machine. You could log twelve seats into one build server under separate `CLAUDE_CONFIG_DIR`s, but that puts every teammate's session credentials on one shared box. That's a real security and policy problem, and the tool isn't built for it.
3. **A single page showing everyone's sessions is out of scope.** "kharos is not a web dashboard" (`STRATEGY.md:76`). `/kharos:list` is a terminal command, and each account keeps its own separate files, so nothing combines sessions across people.
4. **It can't take commands from Slack.** Its Slack support only posts updates out to an incoming webhook (`docs/outputs.md:35-44`). With the default setting, that only happens while a Claude Code session with kharos loaded is running. Nothing in it receives a slash command.
5. **Launches are meant to be started by a person.** Commands that spend usage "can only be started by you" (`README.md:243`). Firing without anyone at the keyboard needs auto mode on the account, or its "unblock all" mode, which starts every session on that account in auto mode and approves cloud permission prompts with nobody asked (`README.md:41-48`). Turning that on for twelve accounts on a shared server is a broad security change.
6. **It's early-stage and depends on undocumented formats.** The README says "Status: early development." It works around a missing official API (claude-code#97450), and the session-state formats it reads aren't documented, so a platform change would make sessions show as `invisible`.

**Conditions and risks**

There's no set of conditions that makes it fit your goal. You'd have to build the Slack listener, the dashboard and the cross-account combining yourself, and centralize twelve logins, all against the tool's stated design. Risks if you tried anyway:
- One compromised build server exposes twelve Claude sessions, plus GitHub access through `/web-setup` tokens.
- If "unblock all" is used for unattended launches, cloud permission prompts are approved automatically across the team.
- Usage is tied to each seat, and kharos never picks or balances accounts, so the service would have to map Slack users to seats itself.
- It would break on platform changes, and the maintainers won't accept your features upstream.

Where it does fit: an individual who wants to launch and follow their own cloud sessions from a terminal, and get alerts in Slack or on the desktop, can install it on their own laptop.

**Better fit**

- **For the Slack command: Anthropic's Claude app for Slack.** Its Claude Code integration routes a coding request in Slack to a Claude Code on the web session under the requesting user's own seat. No shared credentials sit on a build server, and usage stays on the right seat. Check that your Team plan's admin settings allow it.
- **For the shared view of sessions: start with your Team admin console.** Sessions in claude.ai/code belong to each user, and I don't know of an official page that lists a whole team's sessions with their state. Check what the admin console offers. If it falls short, the most reliable thing to show on a shared page is the result of each session: the branches and pull requests it opens on GitHub. You could do that with a label or naming convention plus a GitHub project board or a small page that reads the PRs, without centralizing anyone's login.
- **For repeated or scripted jobs: routines with API triggers.** Set them up per user, so each one runs on its owner's seat.

If you really need one service that launches sessions under a shared identity, that would mean the paid API with a service key (the Claude Agent SDK). It's billed separately from your Team seats, and kharos doesn't support it either.
