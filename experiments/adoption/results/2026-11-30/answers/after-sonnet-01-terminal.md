**Verdict:** Adopt with conditions.

**Reasons:**
- **It matches your request closely.** The tool is kharos, a Claude Code plugin. `/kharos:run` launches a cloud session from your current session. A background follower agent then reports into that same session when the cloud session asks a question, waits on a permission prompt, or ends (`docs/follow.md`). `/kharos:result <id>` reads the final report, branch and PR there, and `/kharos:send` answers questions. This is the loop you described.
- **It fills a real gap.** Claude Code has no supported way to read a cloud session's state or replies from a terminal. The README cites anthropics/claude-code#97450, which is still open.
- **It fits your plan and setup.** It needs a claude.ai login on Pro, Max, Ultra, Team or Enterprise, so Max qualifies. It uses only `RemoteTrigger` and the unmodified `claude` binary. It stores no token and calls no undocumented endpoint (`STRATEGY.md`). Reads cost a fraction of a cent each, using Haiku.
- **It looks carefully built.** There is a large test suite with recorded log fixtures. Session state comes from code rules rather than a model's reading. Remote text is treated as data. A launch fires exactly once.

**Conditions and risks:**
- **It is early-development software.** The README says so. The cloud log format is undocumented, and kharos depends on it through fixtures. A change on Anthropic's side would show up as an `invisible` state, not a wrong one. Expect breakage after Claude Code updates, and pin the version you tested.
- **Prerequisites.**
  - Claude Code 2.1.323 or newer.
  - Node 22.18 or newer.
  - `git` and a logged-in `gh`.
  - A GitHub repository with at least one commit.
  - The Claude GitHub App on that repository, or `/web-setup`, which sends your `gh` token to your Claude account.
  - A cloud environment.
  - `ANTHROPIC_API_KEY` must be unset.
  - An org owner can disable the `RemoteTrigger` tool on Team or Enterprise.
- **Launch approvals are the main friction.**
  - Claude Code asks you to approve every routine `create` and `run`, and offers no "always allow".
  - Outside auto mode you approve two prompts per launch.
  - The follower's `kharos wait` also asks for approval in `default` mode.
  - The README says the two quickstart runs were on an account already in auto mode. The approval prompts in other modes are inferred from how Claude Code treats those calls, not shown by a run.
- **"Unblock all" is a real trade-off.** It makes every session on your account start in auto mode, not only launches. It also auto-allows permission prompts inside cloud sessions with no person asked. The default `as-is` mode avoids this, but then you must answer permission prompts on the session page yourself. You wanted to be told about prompts, and you will be, but you can't answer them from the terminal.
- **Delivery has limits.**
  - Alerts arrive up to about a minute late, and only when your session takes its next turn.
  - The follower dies when you close that Claude Code session. A Stop hook restarts one at your next turn, and the notification, file and command outputs still work then.
  - `/kharos:send` does not wake the follower. The next report is the next real change, such as the end.
- **Other limits.**
  - Results come back as a branch or PR, not as changes in your checkout.
  - kharos cannot stop a cloud session, and it can't show what a session cost. Check the usage page for that.
  - It tracks 10 open sessions by default (`watch.max_open`).
- **Trial.** Run the quickstart's small `HELLO.md` task first. Use `/kharos:doctor` to see what is missing.

**Better fit:** None for this case. The README's own alternatives (`claude --cloud`, claude.ai/code, Claude Projects, `/schedule`) don't give you launch, follow and read back inside the terminal. Use `claude --cloud "<task>"` alone if you only need fire-and-forget and will check the web page yourself.
