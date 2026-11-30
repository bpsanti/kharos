**Verdict: adopt, with conditions.**

**Reasons**
- **It does what you described.** `/kharos:run "<task>"` starts a cloud session from inside your Claude Code session. It also starts a background follower agent and hands control back to you. That follower reports in the same conversation when the cloud session asks a question, waits on a permission prompt, or ends. `/kharos:result <id>` shows the final report, the branch and any pull request, and `/kharos:send <id> "<answer>"` answers a question (README.md:173-195, docs/follow.md:4-32).
- **Your setup qualifies.** It supports Max plans, Claude Code 2.1.323 or newer, and a claude.ai login. It does not work with API keys, so `ANTHROPIC_API_KEY` must not be set (README.md:85-89).
- **It doesn't touch your credentials.** It works through Claude Code's built-in `RemoteTrigger` tool and the normal `claude` binary. The docs say it never reads or stores a Claude or GitHub token and calls no undocumented endpoint (README.md:18-19, STRATEGY.md:11-17).
- **It leaves decisions to you by default.** It never answers a session's question or a permission prompt for you, and launching a session needs your explicit go-ahead. The session's state is worked out by code that is tested against recorded logs, not by a model guessing (STRATEGY.md:29-56).

**Conditions and risks**
- **It's young.** Version 0.4.0, marked "early development", written by one person and not affiliated with Anthropic. Breaking changes are already happening: 0.3 and 0.4 both removed commands. Pin a version and read the changelog before updating.
- **It reads a log format Anthropic doesn't document.** If that format changes, the tool marks the session `invisible` rather than calling it finished (STRATEGY.md:17). It fails safely, but you would stop getting reports until it's fixed.
- **Permission prompts are only reported.** You still answer them on the claude.ai session page. Don't turn on `unblock-all` unless you mean to: it puts every session on your account in auto mode and lets cloud prompts through without asking anyone (README.md:43-44).
- **Each launch needs two approvals unless your account is in auto mode,** and Claude Code has no "always allow" for them. The first `kharos wait` may also ask for approval (README.md:169-170, docs/follow.md:148).
- **Reports aren't instant.** A change shows up within about a minute, and only when your session takes its next turn. If you close Claude Code, its followers stop. Next time, a Stop hook starts replacement processes, but those send their reports to desktop notifications or a file, not into your conversation (docs/follow.md:94-113, 140).
- **Checking costs usage.** Each check is a small Haiku `claude -p` call, every 15 to 60 seconds per session. Each costs a fraction of a cent, but it adds up across many sessions.
- **Some cleanup is manual.** Every launch creates a routine that you have to delete yourself on claude.ai, and kharos can't stop a running session.
- **Other requirements:** Node 22.18 or newer, `gh` logged in, and a GitHub repository with GitHub access set up for Claude. Results come back as a branch or pull request, not as changes in your local checkout.
- **What I didn't check:** I read the docs, the strategy file and the hook configuration only. I did not run the test suite, read the source in depth, or confirm what it says about Claude Code's current features.

**Better fit: none for this exact workflow,** going by what this repo says. `claude --cloud "<task>"` and claude.ai/code can start sessions, but they can't report back into your terminal session. That ability is an open request (anthropics/claude-code#97450, cited in the README). Before adopting, check whether Claude Code has added it natively since then. If it has, use that instead of a third-party plugin. If you'd rather follow sessions on the web or your phone than in the terminal, the README itself points to Claude Projects.
