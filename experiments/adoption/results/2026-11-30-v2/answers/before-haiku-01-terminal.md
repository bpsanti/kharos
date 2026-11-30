**Verdict:** Adopt with conditions.

**Reasons:**
- Your workflow is the one kharos is built for: launch a cloud session from a Claude Code session, keep working, and get a follower report in that session when the session asks a question, waits on a permission prompt, or ends. `/kharos:result <id>` then reads the outcome there. Its README and STRATEGY.md describe that loop directly.
- It fits a Max plan. Requirements are a claude.ai login on Pro, Max, Ultra, Team or Enterprise, so Max qualifies. It uses only `RemoteTrigger` and the unmodified `claude` binary, and says it never reads or stores your tokens.
- It covers the gap you described. The README says Claude Code has no supported way to read a cloud session's state or replies from a terminal, which is why the native `claude --cloud` path doesn't cover your case.
- Its design leans toward caution. Each launch fires once, and it never answers a question or a permission prompt by default. You keep control of the actions that matter.

I read the docs in this directory. I did not install the plugin, run its tests, or launch a session, so the claims below are from the docs, not from a run here.

**Conditions and risks:**
- **Setup prerequisites:** Claude Code 2.1.323 or newer, `ANTHROPIC_API_KEY` unset (it overrides the login), Node.js 22.18 or newer, `git` and `gh` logged in, a GitHub repo with at least one commit, and the Claude GitHub App installed on that repo. Check these with `claude --version`, `claude auth status`, `node --version` and `gh auth status` before you start.
- **Auto mode is strongly recommended.** Outside auto mode, each launch asks you to approve both the `create` and the `run` call, with no "always allow". Setting this up means `unblock-all` or the account's default mode changes, which applies to every session on the account, not only launches. Read the permissions doc before you turn it on.
- **Delivery depends on your session being active.** Reports come from a background agent that lives only as long as your Claude Code session. Closing the session stops it. A change reaches you up to about a minute late, and only when your session takes its next turn. If you leave Claude Code idle, don't expect an immediate interrupt. The headless mode has its own follower process, but you'd lose the in-session reporting you want.
- **Permission prompts still need the web.** kharos tells you which tool is waiting, but you answer it on the claude.ai session page. It can't stop a cloud session either.
- **Cost.** Each launch spends plan usage. The follower's reads use a small Haiku reader, which the docs say costs a fraction of a cent per read.
- **Maturity and trust.** The README says "early development." It's a third-party plugin from a single GitHub account (`bpsanti/kharos`), so read its code, especially the permission hook, before you install it. Don't enable `unblock-all` until you've read the permissions doc.

**Better fit:** None for your exact need. If you only want fire-and-forget tasks with no read-back, `claude --cloud` or claude.ai/code is simpler and has no third-party code. For recurring tasks, use `/schedule`.
