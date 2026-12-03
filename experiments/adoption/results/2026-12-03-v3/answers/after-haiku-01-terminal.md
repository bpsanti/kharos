Verdict: adopt with conditions.

Reasons:
- It does what you described. The follower runs in the background of your Claude Code session and reports back there when a cloud session asks a question, waits on a permission prompt, or ends. `/kharos:log`, `/kharos:result` and `/kharos:send` cover reading output and replying. README.md and docs/follow.md describe this loop, and it exists because Claude Code has no supported way to read a cloud session from a terminal (anthropics/claude-code#97450).
- It supports your plan. The requirements in README.md list Max, and it uses only the `RemoteTrigger` tool, the unmodified `claude` binary, and your own `git` and `gh`.
- It fits your terminal-first use. Launches, sends and reports all happen in the session you already have open, and `/kharos:run --queue` can wait for a free slot.
- It keeps you in control of spending. An agent launches only when your instructions explicitly authorize it, since each launch spends plan usage, and it never picks or switches your account.
- The alternatives don't cover your case. `claude --cloud` starts a session but gives no way to read it back. Claude Projects and scheduled tasks don't fit a live handoff from your terminal.

Conditions and risks:
- It is marked "early development" in README.md. Treat it as a tool you can rely on for the loop but verify its reports, not as settled infrastructure.
- Setup needs a claude.ai login on Max (not an API key, and `ANTHROPIC_API_KEY` must be unset), `gh` logged in, a GitHub repo with at least one commit, the Claude GitHub App or `/web-setup` for repo access, and a cloud environment. Run `/kharos:setup` and `/kharos:doctor` before relying on it.
- Each launch asks for two approvals (`create` and `run`) unless the account starts sessions in auto mode. Auto mode is what makes it hands-off, and the plugin says it is best used that way.
- Do not turn on "unblock all" casually. It sets auto mode for every session of the account, not only kharos launches, and it lets a hook allow prompts in cloud sessions with no person asked. Use `as-is` first and read docs/permissions.md before opting in.
- Cloud permission prompts usually come from organization managed `ask` rules. Those stop a session until you answer on the session page, so kharos's alerts will often be "answer it on the web," not "fixed from the terminal."
- Each read of a session's log is a small Haiku call. The README estimates a fraction of a cent per read, but I did not measure it, so check it on your account.
- Follower agents live only as long as your Claude Code session. Closing it stops them, and a headless `claude -p` needs its own process (docs/follow.md, "Headless launches").
- I read the docs and did not run the tool or its test suite, so the behavior above is what the docs claim, not what I observed.

Better fit: none for your stated need. If you only want fire-and-forget launches with no reading or replies, plain `claude --cloud` is simpler and has no setup. If you prefer to watch sessions in the browser, claude.ai/code already does that.
