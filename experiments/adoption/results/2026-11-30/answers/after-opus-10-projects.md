**Verdict:** Do not adopt.

**Reasons:**
- **Your two main needs are the ones it rules out.** Its README has a "When to use something else" table (`README.md:69-78`). It sends both "a stream of related tasks with shared context, followed on the web, desktop or phone" and "one goal across several repositories, with a pull request each" to Claude Projects. That describes your migration almost word for word.
- **The tasks wouldn't share context.** Each launch is its own cloud session with its own routine, and each profile covers one repository (`docs/permissions.md:15`, `docs/setup.md:3`). The API, web, mobile and shared-library sessions would know nothing about each other. You would have to copy context between them yourself with `/kharos:send`.
- **It won't coordinate the migration.** `STRATEGY.md:74` says it is "not an orchestrator: it never fans one instruction out to several sessions or combines their results." A migration across four repositories needs exactly that kind of coordination. For example, the shared library usually has to land before the clients that use it.
- **It isn't built for following from a phone.** It reports into a Claude Code terminal session, or to Slack, a file, a command or a desktop notification. It says it is "not a web dashboard" (`STRATEGY.md:73`). On a phone you'd mostly get Slack pings and then still need the session pages to act. It also doesn't answer permission prompts by default; you answer those on the session page.
- **It's built for one person, and you're a team.** It follows only sessions launched from its own login and is "not a team service" (`STRATEGY.md:75`). If several of you want to watch the four pull requests, that doesn't fit.
- **It's early and unofficial.** The README says "Status: early development" and that it's not affiliated with Anthropic. That's a poor base for a migration across four repositories.

**Conditions and risks:** It would only make sense if you dropped shared context and phone tracking. In that case you'd run four separate sessions from a terminal or script and want Slack alerts when each one needs you or finishes. Even then:
- **Setup is per account and per repository,** so four setups, plus the Claude GitHub App on all four repos.
- **Each launch needs two approvals** unless the account is in auto mode.
- **"Unblock all" is a real risk.** It puts every session on the account into auto mode and approves cloud permission prompts with nobody asked.
- **Usage adds up.** Every launch spends plan usage.
- **Ordering between repos would be manual.** Nothing in the tool would sequence the library change before the API and client changes, or keep them consistent.

**Better fit:** Claude Projects. The tool's own README recommends it for this case: shared context across related tasks, one goal across several repositories with a pull request each, and following on web, desktop or phone. I'm going by the tool's docs here; check that your plan includes Projects and that it covers all four repositories. One caveat from the same table: if any repo's own hooks or `.claude/settings.json` must load in the session, a single-repository session (kharos or plain `claude --cloud`) does load them, so check whether that matters for any of the four.
