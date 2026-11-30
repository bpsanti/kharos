**Verdict:** do not adopt, for this migration.

**Reasons:**
- **The tool rules itself out for this case.** The README's "When to use something else" table sends "one goal across several repositories, with a pull request each" and "a stream of related tasks with shared context, followed on the web, desktop or phone" to Claude Projects. Its launch skill is told to say the same when given such an instruction.
- **No shared context between tasks.** Each launch is one isolated cloud session on one repository. `STRATEGY.md` says kharos "never fans one instruction out to several sessions or combines their results". You would get four unrelated sessions and have to carry API and shared-library changes between them by hand with `/kharos:send`.
- **No phone following.** Reports arrive in the Claude Code terminal session that launched the work, or via desktop notification, a file, a command or a Slack webhook. The strategy says it is "not a web dashboard". Permission prompts must be answered on the claude.ai session page anyway.
- **Not built for a team.** It follows only sessions launched from its own login, and the strategy says it is "not a team service". "We" following the same migration would mean each person seeing only their own launches.
- **Maturity.** It is version 0.4.0, the README says "Status: early development", and it is a third-party plugin not affiliated with Anthropic.

**Conditions and risks:** if you used it anyway, these would have to hold:
- **One driver.** One person launches all four sessions from one claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan; API keys, Bedrock and Vertex do not work.
- **Setup four times.** Setup is per repository, and each needs the Claude GitHub App or `/web-setup`. On Team or Enterprise, an owner must not have disabled cloud sessions.
- **A machine left on.** Following depends on a Claude Code session or detached follower process running on a laptop. If it stops, the cloud sessions continue with nobody reading them until a follower restarts.
- **Slack as the phone channel.** That is the only route to a phone, and with the default webhook option messages go out only from inside a Claude Code session.
- **Approvals or auto mode.** Each launch needs two manual approvals unless the account runs in auto mode. The "unblock all" option puts every session of the account in auto mode and allows cloud permission prompts with no person asked.
- **Ordering is yours to manage.** Nothing coordinates the shared library landing before the API, web and mobile changes, so the four pull requests can drift apart. Each session also spends plan usage separately.

**Better fit:** Claude Projects. It is what the tool's own documentation names for both of your requirements: one goal across several repositories with a pull request each, and related tasks with shared context followed on web, desktop or phone. I have only kharos's description of Claude Projects to go on, so confirm it is available on your plan; the strategy notes it is not on all of them.

kharos would become relevant only if you later need to launch or follow cloud sessions from a terminal or script, or push events into another system.
