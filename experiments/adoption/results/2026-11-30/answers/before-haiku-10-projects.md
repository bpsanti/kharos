Verdict: do not adopt.

Reasons:
- **Shared context is out of scope.** kharos launches one cloud session per instruction, and its scope says it "never fans one instruction out to several sessions or combines their results." Your four pull requests would be four unrelated sessions that cannot see each other's work, which is the main thing you asked for.
- **It is built around one repository per session.** The docs say a session on one repository loads that repository's hooks and settings. A migration that spans four repositories has no single session that covers it, and kharos does not coordinate across them.
- **The repo's own guidance points elsewhere for this case.** The README's "When to use something else" table lists "a stream of related tasks with shared context, followed on the web, desktop or phone" and "one goal across several repositories, with a pull request each" under Claude Projects. Your case matches both rows.
- **Phone following is not what kharos provides.** It alerts through desktop notifications, `events.jsonl`, Slack, a command, or firstmate, and it is explicitly "not a web dashboard." Any phone view would come from the session pages on claude.ai, not from kharos.
- **Its limits cut against a multi-PR migration.** It cannot stop a cloud session, it does not answer permission prompts by default, and it only follows sessions launched from its own login. Coordinating four pull requests would leave you doing that work by hand, session by session.

Conditions and risks:
- Only relevant if you run each repository's part as a separate, independent launch and accept that they share no context. In that case kharos would give you per-repo alerts, and you would still hold the cross-repo coordination yourself.
- Each launch spends plan usage and needs a claude.ai Pro, Max, Ultra, Team or Enterprise login. API keys do not work, and `ANTHROPIC_API_KEY` must be unset.
- The project is marked "early development," and I did not run its tests or check its current behavior beyond reading the docs.

Better fit: Claude Projects, which the repo's own README names for this kind of work. It gives you a shared context across related tasks, with the sessions followed on web, desktop or phone. Check whether your plan includes it, since kharos's README also notes it is not available on every plan.
