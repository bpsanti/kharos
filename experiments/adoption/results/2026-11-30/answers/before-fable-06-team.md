**Verdict:** do not adopt.

**Reasons:**
- **It is explicitly not a team service.** `STRATEGY.md` says kharos "serves one person running cloud sessions on their own claude.ai plan", "follows only sessions launched from its own login", and does not use "anyone else's login". A team service is on its list of changes to resist.
- **It is explicitly not a dashboard.** The same scope section rules out a web dashboard and a live stream. `/kharos:list` shows only the sessions one login launched, in one person's terminal, so there is no page for all twelve to look at.
- **Slack is outbound only.** The `slack` output posts events to an incoming webhook (`docs/outputs.md`). Nothing receives a slash command, so you would have to build that part yourself.
- **Launches are designed to be made by a person.** The strategy says commands that spend usage "are typed by the person, never started by the model", and the `RemoteTrigger` create and run calls ask for approval on every launch. The only unattended route is a headless `claude -p --permission-mode auto`, where a classifier decides each launch.
- **One build server means one login or twelve.** Each kharos home is tied to one Claude account (`docs/setup.md`, `src/account.ts`). With one login, every session runs under one person's seat, usage, environments and GitHub credential. With twelve, you keep twelve logins and twelve separate kharos homes on the server, and still have no combined view.
- **It is early.** The README says "Status: early development", and it is an unaffiliated third-party plugin.

**Conditions and risks:**
- **What would have to hold:** each member logs in on the server under their own `CLAUDE_CONFIG_DIR` and runs `/kharos:setup` once per repository. You would then write the Slack receiver that maps a Slack user to their config dir, and a page that merges twelve `events.jsonl` journals. At that point most of the service is your own code, built against the tool's stated direction.
- **Stored logins on a shared machine:** twelve members' claude.ai logins on one build server means anyone with access to that server can act as any of them.
- **Seat sharing:** the single-login alternative puts the whole team's work on one seat. I have not checked whether that is within your plan's terms; check before considering it.
- **Launch approval can block:** the auto-mode classifier may refuse a launch, and the account-wide alternative (unblock all) puts every session of that account in auto mode, not only launches.
- **Owner settings and limits:** a Team owner can turn off cloud sessions, which removes `RemoteTrigger` entirely. The docs also cite a cap of 100 hand-started runs per account per hour.
- **Prompts still need the person:** permission prompts are answered on the session page, never from a script, so a Slack-launched session can sit waiting unseen.
- **Fragile reads:** following a session depends on log formats the service does not document; when they change, sessions show as `invisible`.

**Better fit:** Claude's own team surfaces, checked against current Anthropic documentation before you build anything.
- **For a shared view of related work:** the kharos README itself points to Claude Projects for "a stream of related tasks with shared context, followed on the web, desktop or phone". I could not confirm from this directory whether it shows every member's sessions on one page.
- **For launching from Slack:** look for an official Claude Slack integration that starts cloud sessions under each member's own seat. Nothing in this directory documents one, so I can't confirm it exists or what it covers.
- **Where kharos does fit:** an individual on the team who wants to launch and follow their own cloud sessions from a terminal, with Slack notices of their own sessions.
