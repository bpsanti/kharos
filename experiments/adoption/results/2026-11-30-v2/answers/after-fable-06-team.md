**Verdict:** do not adopt, at least not as the shared service and team page you describe.

**Reasons:**
- **It is explicitly not a team service.** `STRATEGY.md` says kharos "serves one person running cloud sessions on their own claude.ai plan", "follows only sessions launched from its own login", and does not use "anyone else's login". A machine serving several accounts needs one kharos home per account.
- **It is explicitly not a dashboard.** The same scope section says kharos "is not a web dashboard", and lists turning it into "a team service, or a dashboard" as a change to resist. The only list view is `/kharos:list`, which shows the sessions followed by one login.
- **State is keyed per account.** `src/account.ts` hashes organisation plus email, with the comment "two people in the same organization see different routines". Profiles, environments and sessions all belong to one Claude account, so twelve seats mean twelve separate setups with no merged view.
- **Slack is outbound only.** The Slack output posts events to an incoming webhook; nothing receives a slash command. With the default webhook option, a message only goes out from inside a Claude Code session, not from a bare follower process.
- **Launches are meant to be made by a person.** The design is "one fire, by a person". An unattended launch needs a headless `claude -p --permission-mode auto`, where Claude Code's classifier approves each create and run and can block one.
- **It is early.** The README states "Status: early development", and it reads session state through formats the service does not document.

**Conditions and risks:**
- **One shared login:** every session would spend one seat's usage and belong to one person, with no per-person attribution. Sharing a seat this way is probably against your plan terms; check before considering it.
- **Twelve logins on the server:** you would need twelve `CLAUDE_CONFIG_DIR`s and twelve interactive setups per repository, with each person's claude.ai login held on a shared machine. You would also have to build the Slack command receiver, the user-to-account routing, and the page that aggregates twelve `kharos list` outputs yourselves.
- **Auto mode side effect:** making launches promptless for the whole account (unblock all) puts every session of that account in auto mode, and allows prompts in cloud sessions with no person asked.
- **Owner settings:** on a Team plan an owner can turn off cloud sessions or scheduled tasks, and then the `RemoteTrigger` tool kharos depends on does not appear.
- **Usage limits:** the docs cite caps of 30 hand-started runs per routine and 100 per account per hour, and each state read costs a small headless Haiku call.
- **Fragility:** a change in the undocumented log formats makes sessions show as `invisible` until the tool is updated.

**Better fit:** nothing in this directory covers the whole case, and I did not check anything outside it.
- **For the launch half:** the README describes Claude Code routines with an API trigger, where an HTTP POST starts a session and returns its link. A small Slack slash-command handler could call that, though it needs one routine and token per saved prompt and gives no way to read session state.
- **For the shared view:** the README points to Claude Projects for work followed on the web, and to claude.ai/code for the session list. Whether either shows all twelve members' sessions on one page on a Team plan needs confirming with Anthropic's documentation.
- **Where kharos does fit:** individual team members who want to launch and follow their own cloud sessions from their own terminal, with Slack notices to a channel.
