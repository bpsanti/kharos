**Verdict:** do not adopt — not for this purpose.

**Reasons:**
- **It rules out team use by design.** `STRATEGY.md` says "It is not a team service: kharos follows only sessions launched from its own login", and lists "a team service, or a dashboard" among changes to resist. It describes its user as "one person running cloud sessions on their own claude.ai plan".
- **One shared service means one login.** Every launch goes through the Claude account logged in on that machine. On a build server, all twelve people's sessions would run under one seat: one person's plan usage, routines and GitHub credential, with no record of who asked. `STRATEGY.md` also excludes using "anyone else's login".
- **Twelve logins on one box is not a shared service either.** The supported multi-account shape is one kharos home per `CLAUDE_CONFIG_DIR`, each with its own profiles, sessions and setup. `src/account.ts` notes that "two people in the same organization see different routines", so nothing aggregates across them.
- **There is no all-team page.** kharos is "not a web dashboard"; `/kharos:list` shows only the sessions that one login launched and follows.
- **Slack is outbound only.** The Slack support is an output that posts events to an incoming webhook. There is no slash-command receiver; you would have to build that and have it shell out to `claude -p --permission-mode auto '/kharos:run …'`.
- **Unattended launches need auto mode.** A headless launch on a server needs auto mode for the account or the launch, with Claude Code's classifier approving each create and run. That conflicts with the tool's own "one fire, by a person" principle.
- **It is immature.** The README says "Status: early development", and it relies on log formats the service does not document.

**Conditions and risks:**
- **What would have to hold:** each of the twelve logs in to their own `CLAUDE_CONFIG_DIR` on the server and runs `/kharos:setup` per repository. You would then write the Slack command handler, the mapping from Slack user to account, and the dashboard yourselves, for instance from each account's JSON-lines `file` output. kharos would be only the launch-and-follow piece under that.
- **Credentials:** twelve personal claude.ai logins would sit on a shared build server, and anyone with access to the box could launch as anyone else.
- **Shared-seat alternative:** funnelling everything through one seat hits that seat's usage limits and the hand-started run caps `docs/setup.md` cites (30 per routine, 100 per account per hour), and loses attribution. Check whether it is even allowed under your Team plan terms; I did not.
- **Org switches:** a Team owner can turn off cloud sessions or scheduled tasks, or disable auto mode, and either one stops launches.
- **Permission prompts:** these can only be answered on the session page, not from Slack, unless you turn on "unblock all". That puts every session of the account in auto mode and allows cloud prompts with no person asked.
- **Slack notices from a server:** with the default webhook option, messages only go out from inside a Claude Code session, so a server-side follower would need a `command` output or `webhook_env` instead.
- **Upstream direction:** the project says it will resist exactly the features you need, so you would be maintaining a fork or a wrapper against its grain.

**Better fit:** no existing tool in this directory or its docs covers all of it, but two things fit better than kharos as the core.
- **For launching:** the README names the official route for scripted launches — an HTTP POST to a routine's API trigger, with one routine and token per saved prompt. A small Slack bot can call that per user and post back the session link it returns. The catch is that it gives no way to read session state, which is the open request in anthropics/claude-code#97450.
- **For the shared view:** the README points to Claude Projects for work "followed on the web, desktop or phone". Whether Projects or claude.ai/code gives a Team organization a view of every member's sessions, I could not confirm from this directory; check that, and Claude's own Slack integration, before building anything.

kharos remains a reasonable per-person tool for any team member who wants to launch and follow their own sessions from a terminal.
