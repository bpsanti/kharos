**Verdict:** do not adopt, for this migration.

**Reasons:**
- **The tool's own README sends your case elsewhere.** Its "When to use something else" table lists both "one goal across several repositories, with a pull request each" and "related tasks with shared context, followed on the web, desktop or phone", and points both to Claude Projects (`README.md:35-36`).
- **Its sessions share no context.** Each profile and each session covers one repository, and `STRATEGY.md:74` says it "never fans one instruction out to several sessions or combines their results". You would run four separate sessions and carry the context between them by hand.
- **Following is built around the terminal, not the phone.** Reports arrive in the Claude Code session that launched the task. Other outputs are desktop notification, file, Slack webhook or a custom command, and `STRATEGY.md:73` says it is "not a web dashboard".
- **It is single-user by design.** `STRATEGY.md:75` says it is "not a team service" and follows only sessions launched from its own login. "We" following one migration together is outside that.
- **It is early.** The README says "Status: early development" and the version is 0.4.0.

**Conditions and risks:** if you used it anyway, these would have to hold:
- One person owns all four launches from one claude.ai login, on a Pro, Max, Ultra, Team or Enterprise plan; API keys, Bedrock and Vertex do not work.
- Setup is run once per repository, and the Claude GitHub App (or `/web-setup`) has access to all four.
- Each launch instruction carries the full migration context and the pull request step, because messages sent mid-run that change the launch's rules are often refused (`docs/launch.md:35-36`).
- Phone following goes through Slack notifications plus the claude.ai session pages; permission prompts are answered on the session page anyway.

What could go wrong:
- The four pull requests drift apart, for example the shared library change landing in a shape the API or clients did not expect, because nothing coordinates them.
- Followers stop when the launching Claude Code session closes, and by default the Slack message only goes out from a hook, so alerts can lag until the next turn on that machine.
- Each session spends plan usage, and the tool cannot stop a running cloud session.

**Better fit:** Claude Projects. It is what this tool's README and its run skill (`skills/run/SKILL.md:23`) recommend for exactly this shape: one goal across several repositories with a pull request each, shared context between tasks, and following on web, desktop or phone. I only read this directory, so I have not checked Claude Projects itself or whether your plan includes it; `STRATEGY.md:74` implies it is not available on every plan.

kharos would become the right choice only if a single repository needs its own hooks and `.claude/settings.json` loaded in the session, or you want to launch from the terminal and notify another system.
