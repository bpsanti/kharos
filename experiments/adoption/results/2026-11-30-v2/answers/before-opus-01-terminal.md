**Verdict: adopt with conditions.**

**Reasons**
- **It does what you asked for.** kharos is a Claude Code plugin. `/kharos:run` launches a cloud session, then starts a background follower agent (Haiku, Bash only) in the same session. The follower reports back like a local subagent when the cloud session asks a question, waits on a permission prompt, or ends (`docs/follow.md:3-18`). `/kharos:result <id>` shows the final report, branch and PR there too, and `/kharos:send` answers questions mid-run.
- **Your plan works with it.** It needs a claude.ai login on Pro/Max/Team/Enterprise and refuses API keys (`README.md:85-86`). Max is fine.
- **The gap seems real.** The README says Claude Code can start a cloud session (`claude --cloud`) but can't read its state or replies from a terminal (`README.md:16, 56-64`). I couldn't verify that from here, so check it against your Claude Code version before you depend on it.
- **It's built carefully.** It uses only `RemoteTrigger` and the unmodified `claude` binary, and reads no tokens. A launch fires exactly once and never retries by itself. Text from cloud sessions is treated as data and never reaches your model. Session state is decided by tested code, and a log it can't read shows as `invisible`, never as finished (`STRATEGY.md:11-49`).

**Conditions and risks**
- **Maturity:** version 0.4.0, "early development" (`README.md:22`), and the author is a single person. I read the docs and some structure but didn't run the tests or audit the code, especially the hooks in `hooks/hooks.json` and `cloud/kharos-permission.mjs`. Review those before installing, because the plugin's hooks run at the end of every turn of every Claude Code session.
- **Permission prompts:** you're told about them (tool name plus link), but you have to answer them on the claude.ai session page, not in your terminal (`docs/follow.md:25, 142`).
- **Approvals per launch:** unless your account is in auto mode, every launch asks you for two approvals, `create` and `run`, with no "always allow". The first `kharos wait` may also ask (`README.md:41, 165-166`).
- **Avoid "unblock all"** unless you accept that every session on your account starts in auto mode and cloud prompts are allowed without asking anyone. Keep the `as-is` default.
- **Delay:** reports arrive up to about a minute late, and only when your session takes its next turn (`docs/follow.md:139`).
- **Closing your terminal:** followers die with your Claude Code session. They're restarted at your next turn end, or with `kharos follow <id> --detach`.
- **Format dependency:** reading a session relies on a run-log format that isn't documented. If the service changes it, sessions show as `invisible` until kharos is updated.
- **Cleanup and cost:** every launch leaves a disabled routine you must delete by hand on its page, and the tool can't stop a session. Each session uses plan usage, and kharos can't show its cost. Followers add small Haiku reads, and the routine run caps are 30 per hour per routine and 100 per hour per account (`docs/commands.md:83-93`).
- **Setup needs:** Node ≥ 22.18, `gh` logged in, the Claude GitHub App or `/web-setup`, a cloud environment, and `ANTHROPIC_API_KEY` unset. Results come back as branches or PRs, not files in your checkout.

**Better fit:** none for this exact workflow. The README points to Claude Projects for streams of related tasks followed on web, desktop or phone, and to `claude --cloud` for one-off tasks. Neither reports back into your terminal session, which is what you asked for.
