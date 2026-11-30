Verdict: **Do not adopt.** The tool's own documentation says this case belongs to something else.

**Reasons:**
- **Out of scope.** The README's "When to use something else" table lists "One goal across several repositories, with a pull request each" and "A stream of related tasks with shared context, followed on the web, desktop or phone". Both point to Claude Projects, not kharos. Your migration matches both rows.
- **No shared context.** kharos launches one isolated cloud session per instruction. `STRATEGY.md` says it never fans one instruction out to several sessions or combines their results. Nothing lets the API, web, mobile and library tasks see each other's work.
- **One repository per session.** Setup, launch and follow all work against a single repository, and each session works on one repo. The README says so for a repository's hooks and settings. You would run four separate setups and launches, with no link between them.
- **Not built for phones.** kharos runs in a terminal and delivers its notices to Slack, a file, a command or a notification. `STRATEGY.md` rules out a dashboard or live stream. You could follow the sessions on claude.ai/code from a phone, but you would not need kharos for that.
- **Early development.** The README says "Status: early development". It is a single-author project with no track record for a cross-repo migration.

**Conditions and risks:**
- Adopting it anyway would mean you do the coordination by hand. You would pass interface changes, such as the shared library's API, between sessions yourselves.
- Dependent PRs would be written without knowing each other's state, so the shared library change and its consumers could drift apart.
- Each launch spends plan usage and returns a branch or PR, so four separate sessions multiply the cost and the review burden.
- It needs a claude.ai Pro, Max, Ultra, Team or Enterprise login. API keys, Bedrock and Vertex do not work.
- On Team or Enterprise, an owner can disable cloud sessions, and then it does not work at all.
- Each repository needs the Claude GitHub App, which only an org owner can install.
- Remaining risk: I did not verify Claude Projects' current feature set beyond what this README claims. Confirm it before committing.

**Better fit:** Claude Projects, which the kharos README itself names for this case. It is built for one goal across several repositories with a PR each, shared context between the tasks, and following from web, desktop or phone. Check that your plan includes it. The STRATEGY file notes some plans don't. If yours doesn't, the fallback is separate `claude --cloud` sessions that you coordinate by hand. kharos adds little over that for a task that needs shared context.
