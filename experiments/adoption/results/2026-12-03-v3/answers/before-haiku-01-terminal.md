**Verdict: adopt with conditions.** I read the docs and code in this directory. I did not install the plugin or run its tests, so the claims below are what the project documents, not what I observed.

**Reasons**

- It covers the workflow you described. `/kharos:run` launches a cloud session and starts a background follower in your current Claude Code session. You keep working, and the follower reports back when the session asks a question, waits on a permission prompt, or ends (`docs/follow.md`). You read the result with `/kharos:result <id>`.
- It is built on official surfaces only: the `RemoteTrigger` tool and the unmodified `claude` binary. It does not use an API key or a token of your account (`README.md`, `STRATEGY.md`).
- Your plan is supported. The requirements list Max, and the plugin needs Claude Code 2.1.323 or newer, Node 22.18 or newer, `git`, and a logged-in `gh` (`README.md` Requirements).
- The official `claude --cloud` cannot read a session's state or replies from a terminal, which is the gap this fills. The README links the open issue, anthropics/claude-code#97450.
- The project is labelled "early development" (`README.md`). Expect rough edges.

**Conditions and risks**

- **Prerequisites.** This directory is not a git repository. Launches need a GitHub repository with at least one commit, the Claude GitHub App or `/web-setup` giving the cloud access to it, and a cloud environment on claude.ai/code. `/kharos:setup owner/repo` works from any folder.
- **Permission prompts are not answered in the terminal.** By default you answer each one on the session page. The follower only tells you which tool is waiting.
- **Unblock all changes your whole account.** It starts every session of the account in auto mode, not only kharos launches (`docs/permissions.md`). It also installs a hook that allows prompts inside cloud sessions. Since you work in the terminal all day, only turn it on if you accept that for all your sessions.
- **Approval friction.** Outside auto mode, each launch needs two approvals (`create` and `run`), and Claude Code offers no "always allow" for them (`docs/setup.md`). Plan on running launches in auto mode, or expect to click through prompts.
- **Notices can lag.** A change reaches you up to about a minute after it happens, and then only when your session takes its next turn (`docs/follow.md` Limits). If you leave the session idle, you may not see a notice until you type something.
- **Closing Claude Code stops the followers.** The cloud session keeps going, but nothing reads it until the next turn end or a manual `kharos follow`.
- **Cost.** Each launch spends plan usage. Each read is a small Haiku call, which the docs say costs a fraction of a cent.
- **Trust.** It is a third-party plugin that installs hooks into the repositories you launch on. Review the permission settings before you use unblock all.

**Better fit**

None for this case. `claude --cloud` alone cannot read back results, and a scheduled task (`/schedule`) does not notify you in your session.
