**Verdict:** Do not adopt.

**Reasons:**
- **The tool's own docs point you elsewhere.** In the README's "When to use something else" table (`README.md:74-75`), your two needs are listed separately: "a stream of related tasks with shared context, followed on the web, desktop or phone" and "one goal across several repositories, with a pull request each." Both rows say to use **Claude Projects**. Even if you go ahead, its `/kharos:run` skill prints a one-line note that Claude Projects fits better (`skills/run/SKILL.md:23`).
- **It doesn't share context between tasks.** Each launch is a separate cloud session on one repository, with its own routine. Nothing passes context from the shared-library session to the API, web or mobile sessions. You would have to repeat the migration plan in each instruction and pass decisions along yourself with `/kharos:send`.
- **It won't coordinate four PRs.** `STRATEGY.md:76` says it "is not an orchestrator: it never fans one instruction out to several sessions or combines their results." Your migration needs the shared-library change to land before the three repos that use it. Kharos would leave that ordering and merging to you.
- **Following it from a phone isn't what it's built for.** Updates arrive in a terminal Claude Code session, a desktop notification, a file, a command or Slack. It says it "is not a web dashboard." By default, Slack messages only go out while a Claude Code session is open (`README.md:68`). The phone view you'd actually use is the claude.ai session page, which you get without kharos.
- **It's built for one person, not a team.** "We" suggests several people. Kharos follows only sessions launched from its own login, and `STRATEGY.md:77` says it "is not a team service." Teammates couldn't see sessions that someone else launched.
- **It's early software.** The README says "Status: early development," and it works by reading log formats the service doesn't document.

**Conditions and risks:** If you used it anyway, all of these would have to hold:
- One person launches and follows all four sessions from a single login.
- Setup is done in each of the four repos, including installing the Claude GitHub App. In an organization, only an owner can install it.
- You pass context between sessions by hand.
- You decide the merge order yourself.
- You accept notifications in the terminal or Slack instead of a phone view.

Risks:
- The four PRs could drift apart, for example if the API session doesn't know what the shared-library session changed.
- Each launch spends plan usage, and outside auto mode each one needs two manual approvals.
- To avoid those approvals, the docs suggest "unblock all." That puts every session on the account into auto mode and approves permission prompts in cloud sessions with no one asked. That's a lot of risk for a migration across four repos.
- Breakage from changes to the undocumented log formats shows up as an "invisible" session state.

**Better fit:** Claude Projects, as kharos's own README recommends. It's designed for related tasks that share context, for one goal across several repositories with a PR in each, and for following progress on web, desktop or phone. That matches what you asked for. Kharos only makes sense when one person needs to launch and track cloud sessions from a terminal or script, or send alerts to another system.
