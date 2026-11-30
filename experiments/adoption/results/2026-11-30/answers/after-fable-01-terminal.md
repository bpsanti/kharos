**Verdict:** adopt with conditions.

I read the README, strategy, changelog, the setup, permissions and follow docs, the hook config and the follower agent. I did not audit all of `src/` or run the tests, so the behavior below is what the docs describe.

**Reasons:**
- **It matches your workflow.** `/kharos:run` launches a cloud session from your Claude Code session and starts a background follower. The follower reports in that same conversation when the session asks a question, waits on a permission prompt, or ends. `/kharos:result <id>` shows the final report, branch and PR there.
- **Your plan qualifies.** It needs a claude.ai login on Pro, Max or above, and does not work with API keys.
- **It fills a gap the README says Claude Code leaves open.** `claude --cloud` launches a session, but there is no supported way to read its state or replies from a terminal (it cites anthropics/claude-code#97450). I could not check that claim from here.
- **The design is conservative.** It uses only the `RemoteTrigger` tool, the `claude` binary and your `gh`, with no tokens and no runtime dependencies. I found no undocumented endpoints in a URL search of `src/`. Each launch fires once, and session text is treated as data, never instructions.
- **It is early.** It is version 0.4.0, marked "early development", with one author. Every release so far has removed commands or config keys.

**Conditions and risks:**
- **Your work must be in GitHub repos Claude can reach.** Results come back as a branch or PR, not as files in your checkout. You also need Node 22.18 or newer, `gh`, and `ANTHROPIC_API_KEY` unset.
- **Launches need approval unless you use auto mode.** Outside auto mode each launch asks for two approvals, with no "always allow", plus one for `kharos wait`. Use `claude --permission-mode auto` for the launching session rather than changing the whole account.
- **Choose `as-is` at setup, not `unblock-all`.** `unblock-all` puts every session on your account in auto mode and auto-allows every prompt in cloud sessions through a hook on a side branch.
- **You are told about permission prompts but cannot answer them in the terminal.** You answer on the session page in a browser. Questions you can answer in the terminal with `/kharos:send`.
- **Notification is not instant.** A change arrives up to about a minute late, and only when your session takes its next turn. Add the desktop-notification output if you may sit idle.
- **Following depends on your session staying open.** If you close Claude Code, the follower agents stop. A replacement starts at the next turn end of any session with kharos loaded, or with `kharos follow <id> --detach`.
- **It spends plan usage.** Each cloud session spends usage like any other. The follower also polls with a Haiku `claude -p` read every 15–60 seconds per open session; the docs put a read at a fraction of a cent.
- **It depends on a log format the service does not document.** If that changes, sessions show as `invisible` rather than a wrong state, but following stops until the tool is fixed.
- **It cannot stop a cloud session or delete its routine.** Both are done on the web, so routines pile up, one per launch.
- **It hooks every Claude Code session.** It adds a Stop hook, a SessionStart hook and `RemoteTrigger` hooks. Pin a version and read the changelog before updating.

**Better fit:** none that I can confirm. Before installing, check whether issue #97450 has been closed or your current Claude Code now reads cloud session state natively. If it does, use the built-in feature instead. If the browser or phone is acceptable for following sessions, plain `claude --cloud` with claude.ai/code is simpler, but it does not report back in your terminal session.
