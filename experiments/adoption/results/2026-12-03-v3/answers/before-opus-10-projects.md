**Verdict:** Do not adopt.

**Reasons:**
- **The tool says this case isn't for it.** The README's "When to use something else" table (`README.md:74-75`) lists your two needs almost word for word: "A stream of related tasks with shared context, followed on the web, desktop or phone" and "One goal across several repositories, with a pull request each". For both it points to Claude Projects. The built-in guide says the same (`skills/kharos-guide/SKILL.md:13`), and `/kharos:run` is written to warn you when you try it (`skills/run/SKILL.md:23`).
- **It works on one repository at a time.** Each kharos profile covers one repository, and setup is done once per account and repository (`docs/permissions.md:15`, `docs/setup.md:3`). You would set it up four times and get four separate sessions.
- **The four tasks would not share context.** `STRATEGY.md:76` says kharos "never fans one instruction out to several sessions or combines their results." Each launch is isolated. Keeping the API, web, mobile and shared-library changes consistent would be up to you, by relaying messages with `/kharos:send`.
- **Following from phones isn't what it was built for.** It reports back in the Claude Code terminal session that launched the task. Its other outputs are a desktop notification, a file, a command, or Slack, and by default Slack only sends while a Claude Code session is open (`README.md:68`). It states it "is not a web dashboard" (`STRATEGY.md:75`).
- **It's for one person, and you're a team.** It "follows only sessions launched from its own login" and "is not a team service" (`STRATEGY.md:77`). Only the person who launched a session sees its progress through kharos.
- **It's early.** The README says "Status: early development" and that it isn't affiliated with Anthropic.

**Conditions and risks:** If you used it anyway, you would need:
- Four profiles, one per repository.
- The Claude GitHub App or `/web-setup` access on all four repositories. In an organization, only an owner can install the app.
- Someone to coordinate between the sessions by hand.
- A Slack webhook, or a `command` output that sends to a phone push service, if you want alerts on phones.

What could go wrong:
- The four PRs drift apart, for example the shared-library API changes but the client sessions never hear about it.
- Only the person who launched the sessions sees their status.
- Without auto mode, every launch needs two manual approvals. "Unblock all" removes those, but it puts every session on the account into auto mode and lets cloud permission prompts through with nobody asked.
- Each session spends plan usage.

**Better fit:** Claude Projects. Both kharos's own docs and its strategy point there for related tasks with shared context, for one goal across several repositories with a PR each, and for following on web, desktop or phone. I took that from the kharos docs and haven't checked Claude Projects' features or plan availability separately. Confirm on your plan that it covers four repositories and team access before you commit. Keep kharos in mind for a different need: launching cloud sessions from a terminal or script and sending their alerts to another system.
