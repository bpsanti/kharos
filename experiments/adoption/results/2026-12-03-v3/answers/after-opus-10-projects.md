**Verdict:** Do not adopt.

**Reasons:**
- **The tool's own docs send your case somewhere else.** The "When to use something else" table in `README.md:74-82` has two rows that describe you almost word for word: "A stream of related tasks with shared context, followed on the web, desktop or phone" and "One goal across several repositories, with a pull request each." For both it says to use Claude Projects, not kharos.
- **It doesn't share context between tasks.** `STRATEGY.md:77` says kharos "never fans one instruction out to several sessions or combines their results." Each launch is one cloud session on one repository. Your API, web, mobile and shared-library sessions would run separately, and nothing would pass what the shared-library session learns to the other three. You'd have to do that by hand with `/kharos:send`.
- **It isn't built for following from a phone.** It reports into a Claude Code session in a terminal, through desktop notifications, files or commands, or optionally Slack. `STRATEGY.md:76` says it is "not a web dashboard, a live stream." Even the Slack output with the default webhook only posts while a Claude Code session is open (`README.md:72`).
- **It's for one person, and you're a team.** `STRATEGY.md:78` says it is "not a team service": only the login that launched a session can follow it. If several of you want to watch the migration, each of you only sees the sessions you launched yourself.
- **It's early software.** The README says "Status: early development." It also depends on cloud-session log formats that Anthropic doesn't document. A cross-repo migration is a poor first project for that.

**Conditions and risks:**
If you used it anyway, here's what would have to hold:
- You run it from a terminal, with one person launching and following all four sessions on one account.
- You pass context between sessions yourself.
- You accept phone updates only as Slack posts, and only while a Claude Code session is open.
- Each of the four repositories goes through setup separately: Claude GitHub App or `/web-setup`, a cloud environment, and a commit identity.

What could go wrong:
- **Mismatched changes:** with no shared context, the API, clients and shared library can make changes that don't agree with each other.
- **Merge order:** kharos has no notion of which PR depends on which. The shared library probably has to merge first, and you'd have to manage that yourself.
- **Unblock all is risky:** the recommended "unblock-all" mode starts *every* session on the account in auto mode and approves permission prompts in cloud sessions with no person asked. That's a wide change for a multi-repo migration.
- **Cost:** every launch spends plan usage.

**Better fit:** Claude Projects. kharos's own README names it for exactly this setup: related tasks with shared context, one goal across several repositories with a PR in each, and following on the web, desktop or phone. I'm taking that from kharos's docs and haven't checked it separately, so confirm that Projects is available on your plan before you commit (`STRATEGY.md:77` suggests it isn't on every plan). kharos only fits if you later need to launch or follow single sessions from a terminal or script, or send their events to another system.
