Verdict: do not adopt.

**Reasons:**
- **The README says it is the wrong tool for this case.** Its "When to use something else" table lists "A stream of related tasks with shared context, followed on the web, desktop or phone" and "One goal across several repositories, with a pull request each". Both point to Claude Projects, not kharos. Those are the two things you asked for.
- **It does not share context between tasks.** Each launch is one isolated cloud session on one repository, with its own routine. Nothing carries information from the API session to the web, mobile or library session.
- **It explicitly refuses to coordinate several sessions.** STRATEGY.md says kharos "never fans one instruction out to several sessions or combines their results", and it names Claude Projects as the alternative. You would be running four unrelated launches and doing the coordination yourself.
- **It is not built for phones.** It runs inside a terminal Claude Code session. STRATEGY.md says it is not a dashboard or a live stream. Its outputs are Slack, a file, a command or a desktop notification. The Slack output posts only from inside a Claude Code session, and you answer permission prompts on the session page. That page is claude.ai/code, which you can already open on a phone without kharos.
- **It targets one person.** STRATEGY.md says it "serves one person running cloud sessions on their own claude.ai plan". It follows only sessions launched from its own login, and it is "not a team service".
- **It is early development.** The README says "Status: early development." Some of its behaviors are described as "accepted direction, not built yet".

**Conditions and risks:** I recommend against adopting it, so these apply only if you adopt it anyway, for example to script launches from a terminal.
- **Setup needs for each repo:** Claude Code 2.1.323 or newer, a claude.ai plan login with no `ANTHROPIC_API_KEY` set, Node 22.18 or newer, and `gh`. Each repository needs the Claude GitHub App (an org owner must install it) or `/web-setup`. In Team or Enterprise orgs, an owner can disable cloud sessions, and then the tool does not appear.
- **Setup is per account and per repository.** You would repeat it across four repos.
- **Plan usage:** each launch spends it, and a `watch.max_open` cap of 10 applies by default.
- **Shared context would be manual.** You would have to put the migration's shared details into each of four instructions. If you later message a session to change a rule of its launch, the auto-mode classifier often refuses it.
- **Cross-repo ordering is not handled.** The shared library's PR would have to land before the API, web and mobile PRs depend on it. Nothing here sequences that.
- **"Unblock all" is a security trade-off.** It puts every session on the account into auto mode and allows cloud permission prompts with no person asked. Without it, you must answer each prompt on the session page. Without auto mode, each launch needs two manual approvals, a `create` and a `run`.
- **Mobile follow-up would be partial.** Slack alerts are the nearest thing to phone notification. Answering questions or prompts still means going to the session page.

**Better fit:** Claude Projects. Per the README, it handles related tasks with shared context, followed on web, desktop or phone, and one goal across several repositories with a pull request each. That is your migration. I did not verify Claude Projects itself, only what this README says about it. Check that your plan includes it. The README notes some plans lack it. If it is unavailable, the fallback is plain claude.ai/code sessions, one per repository, with a shared written migration brief pasted into each. kharos would add terminal-side launching and alerts on top of that, not shared context.
