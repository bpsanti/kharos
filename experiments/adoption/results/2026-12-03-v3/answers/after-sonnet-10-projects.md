Verdict: Do not adopt.

**Reasons:**
- **Its own README says this case belongs elsewhere.** The "When to use something else" table lists "one goal across several repositories, with a pull request each" and "a stream of related tasks with shared context, followed on the web, desktop or phone". For both it names Claude Projects, not kharos. Your migration is exactly that pair of cases.
- **Shared context is out of scope by design.** STRATEGY.md says kharos "never fans one instruction out to several sessions or combines their results". Each launch is an independent cloud session with its own routine. Nothing in the tool passes context from the API task to the web, mobile or library tasks. You would have to relay it by hand with `/kharos:send`.
- **Following from phones is not a feature.** STRATEGY.md says it is "not a web dashboard, a live stream". Its followers are local processes or Claude Code background agents on a Mac or Linux machine. Alerts go to Claude Code, a desktop notification, a file, a command or Slack. Slack is the only phone-reachable route, and the default webhook option posts only from inside a Claude Code session. A phone cannot read state or send messages through it. Every answer to a permission prompt happens on the claude.ai session page.
- **Its niche is terminal and script control.** The value is launching and following from a terminal, script or another orchestrator. Your requirements, shared context and phone following, are the ones it deliberately leaves out.
- **It is immature.** The README says "Status: early development", and the strategy document was approved on 2026-11-26. Two timed quickstart runs took 6 and 8 minutes, and a new account's setup was not timed.

**Conditions and risks:**
Adoption would only make sense if you dropped the shared-context and phone requirements and wanted terminal or script control of four independent sessions. In that case:
- **Account and plan:** a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex do not work.
- **Cloud sessions:** on Team and Enterprise, an owner can disable them, and then the `RemoteTrigger` tool is missing.
- **Per-repository setup:** each of the four repositories needs the Claude GitHub App, a cloud environment and its own setup. Within each repository, the one-time setup is per Claude account.
- **Launch approvals:** each launch needs two approvals unless the account runs in auto mode.
- **"Unblock all" mode:** it puts every session of the account in auto mode and auto-allows cloud permission prompts with nobody asked. That is a large risk on a migration touching four codebases.
- **Cost and ordering:** each launch spends plan usage. A migration with dependencies, such as the shared library landing before the clients, would not be sequenced by the tool.
- **Dependencies:** it needs Node 22.18 or newer plus `gh` on a machine that stays on. Followers die with the Claude Code session, and are only replaced at the next turn end.
- **Updates:** the plugin is early and changes between releases.

**Better fit:** Claude Projects. The README names it for both of your requirements: one goal across several repositories with a pull request each, and related tasks with shared context followed on web, desktop or phone. I did not verify Projects beyond what this README claims. Check that your plan includes it. STRATEGY.md notes some plans do not, and kharos is explicitly not a substitute there. If your plan lacks Projects, use plain cloud sessions on claude.ai/code, which has a mobile view. Put the shared context in a written migration brief committed to the shared library and referenced by each task.
