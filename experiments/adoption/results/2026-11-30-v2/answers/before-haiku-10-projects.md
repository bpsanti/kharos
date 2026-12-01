Verdict: do not adopt.

Reasons:
- **Shared context is the core need, and kharos doesn't provide it.** Each kharos launch is one cloud session on one repository. Its own docs say it "never fans one instruction out to several sessions or combines their results." Four repositories would mean four isolated sessions with nothing passing between them.
- **Your work is explicitly outside its scope.** The docs name your case as the wrong fit: "One goal across several repositories, with a pull request each" and "A stream of related tasks with shared context, followed on the web, desktop or phone" both point to Claude Projects (README.md:73-74, skills/kharos-guide/SKILL.md:13).
- **One profile per repository.** `src/config.ts:10` and `docs/permissions.md:15` say each profile covers one repository, so you would set up and manage four profiles.
- **Phone following isn't supported.** kharos alerts through a desktop notification, a file, a command, or Slack. Its Slack output with the default webhook option posts only from inside a Claude Code session. Nothing in the docs covers a mobile app. Its follower also runs as a process on your own machine, so the notices depend on that machine staying awake and online.
- **It is early development.** The README says "Status: early development."

Conditions and risks: none would make this a good fit. If you adopted it anyway, you would have four separate follow loops, each relying on a local Claude Code session or a detached process, with cross-repository coordination done by you, and each launch spends plan usage.

Better fit: Claude Projects. The kharos docs themselves name it for both "shared context" and "one goal across several repositories, with a pull request each," and say it is followable on the web, desktop, or phone. I haven't verified Projects' current feature set or plan availability from this directory, so confirm that against Anthropic's docs before committing.
