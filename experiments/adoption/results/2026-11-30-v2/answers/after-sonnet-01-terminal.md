Verdict: adopt with conditions.

I read the README, `docs/setup.md`, `docs/follow.md` and `STRATEGY.md`. I didn't run the tool or its tests, so the claims below come from its own documentation.

**Reasons:**
- **It matches your request closely.** It's a Claude Code plugin called kharos. `/kharos:run` launches a cloud session and starts a background follower agent in your current session. The follower reports back there when the session asks a question, waits on a permission prompt, ends or fails. `/kharos:result <id>` then shows the final report, the branch and the pull request (`docs/follow.md`).
- **Claude Code alone doesn't do this.** The README says there is no supported way to read a cloud session's state or replies from a terminal, and links an open issue (anthropics/claude-code#97450) about it. The README says the plugin fills that gap using only the `RemoteTrigger` tool, the stock `claude` binary and your own `git` and `gh`.
- **It fits a Max plan.** It needs a claude.ai login and no API key. It stores no token and uses no undocumented endpoints. It stores only a hash of your account.
- **It's cheap to run.** Each status read is a small Haiku call costing a fraction of a cent. Followers that are due at the same time share one reader process.
- **It's careful about untrusted text.** The model that watches the session never sees the session's log text. Questions and summaries are treated as data, and the tool never answers a prompt or question for you by default.

**Conditions and risks:**
- **Your work must be on GitHub.** It needs a GitHub repository with at least one commit. Claude's side needs access to it, through either the Claude GitHub App or `/web-setup`. Results come back as a branch or pull request, not as changes in your checkout. You also need Node 22.18 or newer, a logged-in `gh`, and Claude Code 2.1.323 or newer.
- **Launches need approval.** Claude Code asks you to approve both the `create` and the `run` of every launch, and "always allow" isn't offered. The tool can't change that. The way around it is auto mode, and this is the main decision for you:
  - **Auto mode for the account:** the "unblock all" option sets `permissions.defaultMode: "auto"` for every session on your account, not just launches. It also puts a permission hook on each launch's side branch that auto-allows prompts inside cloud sessions. That conflicts with wanting to be told about permission prompts.
  - **Default `as-is` mode:** you get alerts and answer prompts on the session page. Launches then cost two approvals each. `/kharos:run` doesn't have to be the only path: you can authorize launches in plain words and Claude follows the same steps.
  - **Folder override:** a repository whose own `.claude/settings.json` sets another default mode overrides the account setting, so launches from that folder ask again.
- **Notifications are delayed.** A change can take about a minute to be detected, and it only appears when your session next takes a turn.
- **Two limits on answering.** Permission prompts can only be answered on the web session page, and the tool can't stop a cloud session. `/kharos:send` answers questions but doesn't wake the follower.
- **Followers die with your session.** The follower agent stops when you close Claude Code. The Stop hook starts a detached replacement process at the end of your next turn, but alerts in between go only to configured outputs (desktop notification, file, command).
- **In the default permission mode, expect one approval prompt.** It's for the first `kharos wait`, and you can add an allow rule for it.
- **It's labelled "early development".** The README doesn't state the maturity of the Claude Code surfaces it relies on. Its own timing covers only two runs on an account that was already set up. Try one throwaway launch (the README's HELLO.md example) before relying on it, and run `/kharos:doctor` if anything stalls.

**Better fit:** None for this exact need. Claude Projects, `claude --cloud` and `/schedule` don't give you launches and notifications from your terminal session, and the README itself says so. If you'd rather not install a third-party plugin, the fallback is `claude --cloud` plus watching claude.ai/code.
