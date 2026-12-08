**Verdict: adopt with conditions.**

**Reasons**

- **It does what you described.** Its stated purpose (`README.md:19`, `STRATEGY.md:7`) is almost your request word for word. You launch a cloud session from a Claude Code session, keep working, and a background follower reports back in that same conversation when the session asks something, waits on a permission prompt, or ends. Then `/kharos:result` shows the final report, branch and PR there. The flow is in `docs/follow.md`.
- **Your plan works with it.** It needs a claude.ai login on Pro, Max, Ultra, Team or Enterprise. API keys, Bedrock and Vertex won't work (`README.md:89-90`).
- **It fills a real gap, if its claim is still true.** It says plain Claude Code can start a cloud session (`claude --cloud`) but can't read its state or replies from a terminal. It cites an open issue for this (anthropics/claude-code#97450, checked against Claude Code 2.1.332).
- **It stays inside official surfaces and handles credentials carefully.** It uses the built-in `RemoteTrigger` tool and the unmodified `claude` binary. It never touches your tokens. The only outbound call I found in the code is a release check (`src/release.ts:38`), plus Slack if you turn it on. Text from the cloud session is treated as data, and code, not a model, decides the session's state.

**Conditions and risks**

- **Check that native support hasn't shipped.** Before installing, run `claude --help` on your version and look at issue #97450. If Claude Code now reads cloud session state itself, most of this tool's value goes away. I couldn't verify this from here.
- **You still answer permission prompts in the browser.** The follower only tells you which tool is waiting and gives you the link. The alternative is "unblock all", which starts every session on your account in auto mode and auto-allows prompts in cloud sessions. That goes well past this tool, so I'd leave it off.
- **Launches need approvals.** Outside auto mode, each launch asks you to approve two `RemoteTrigger` calls, and Claude Code offers no "always allow" for them. The first `kharos wait` also asks for Bash approval.
- **It costs some plan usage on top of the sessions.** Every 15–60 seconds, each followed session is read by a small Haiku `claude -p` process. Each read is a fraction of a cent, which adds up over a full day of sessions.
- **Reports aren't instant.** A change shows up about a minute after it happens, and only when your session takes its next turn.
- **The follower lives inside your local session.** If you close Claude Code, the follower stops. A detached process picks the session up at the next turn end, but its reports then go to a desktop notification, a file or Slack until you reopen.
- **Some cleanup is manual.** Each launch creates its own routine, which you must delete by hand on the web. kharos can't stop a cloud session either; you stop it on the session page.
- **Requirements:** GitHub repos only, plus `gh`, Node 22.18+, and the Claude GitHub App or `/web-setup`. Results come back as branches or PRs, not files in your checkout.
- **It's early software.** Version 0.5.0, "Status: early development", a single author, and the docs change often. It reads a log format that isn't documented. When that format changes, it reports "invisible" rather than lying, but following would stop working until a fix ships.
- **It hooks into every session.** The plugin adds Stop and SessionStart hooks to every Claude Code session you run. They're cheap (local file reads), but they're always there.

**Better fit: none,** as long as the native gap still exists. Claude Projects and `/schedule` cover other needs (related task streams, recurring work), not this one. If all you want is to be alerted, not to read results in the terminal, the plain claude.ai/code session page is enough without installing anything.
