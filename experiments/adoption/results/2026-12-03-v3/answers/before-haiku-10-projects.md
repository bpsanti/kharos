Verdict: do not adopt.

Reasons:
- **It does not share context between tasks.** Each launch is one cloud session with its own routine. The project says it "never fans one instruction out to several sessions or combines their results" (`STRATEGY.md`, Scope). Four sessions would not know what the others learned about the shared library's API.
- **It is built for one repository per setup.** `docs/permissions.md` says "kharos profiles have one repository each." You would run setup and keep a profile for each of the four repos, and nothing links them into one migration.
- **Phone following is not provided.** Notifications come from a desktop notification, a file, a command, firstmate, or Slack. The Slack option posts only from inside a Claude Code session (`README.md`, "What kharos adds"; `docs/outputs.md#slack`). Nothing in the tool sends to a phone app directly. A command output could forward to a push service, but you would build that yourself.
- **Your follower processes depend on your machine.** Followers run as local processes or agents, and a closed Claude Code session stops its agents (`docs/follow.md`, "When the local session closes"). A detached follower process can keep running, but it relies on the machine staying up and `kharos health` being checked.
- **Coordination is out of scope.** The shared library has to land before the API, web and mobile changes can rely on it. kharos has no ordering or dependency handling, so you would sequence the four pull requests by hand.
- **The project is early.** The README says "Status: early development."

Conditions and risks:
- If you adopted it anyway, you would need Claude Code 2.1.323 or newer, a claude.ai Pro/Max/Team/Enterprise login, `gh` logged in, and a setup for each of the four repos.
- Each launch spends plan usage, and each follower polls with small Haiku calls, so four repos running in parallel cost more than one.
- Permission prompts in cloud sessions stop each session until someone answers on the session page. Unblock all turns auto mode on for the whole account, which the README flags as a trade-off.
- Kharos would not prevent a cloud session from merging something out of order. It never merges, but it also never checks that the four pull requests fit together.

Better fit: Claude Projects. The kharos README names this exact case in its "When to use something else" table: "A stream of related tasks with shared context, followed on the web, desktop or phone" and "One goal across several repositories, with a pull request each." I did not verify Claude Projects' current features, so confirm its limits (repository count, phone app support, plan availability) before committing. If Claude Projects does not fit, plan the four pull requests in order by hand and track their state in one shared document.
