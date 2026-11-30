Verdict: Adopt with conditions.

**Reasons:**
- **It matches your request.** `/kharos:run` launches a cloud session and starts a background follower agent. You keep working in the same session. The follower reports back there when the session asks a question, waits on a permission prompt, or ends (docs/follow.md). `/kharos:result <id>` then shows the final report, branch and PR, and `/kharos:send <id> "<answer>"` answers a question.
- **Nothing else covers this.** The README cites anthropics/claude-code#97450: Claude Code has no supported way to read a cloud session's state or replies from a terminal. kharos gets around this by having a small Haiku reader call `RemoteTrigger` `get_run_log`.
- **It is conservative.** It uses only `RemoteTrigger`, the unmodified `claude` binary, and your `git`/`gh`. It never touches your login token. A session's state comes from tested rules in code, not from a model reading the log. Unreadable state fails closed as `invisible`, not `finished`. Remote text is treated as data. Each launch fires once.
- **It works on a Max plan.** The requirements are a claude.ai login on Pro, Max, Ultra, Team or Enterprise, with no API key.
- **Reading is cheap.** Reads are said to cost a fraction of a cent, and followers due at the same time share one reader.

**Conditions and risks:**
- **It is early.** The README says "Status: early development." It depends on log formats the service doesn't document, which are isolated behind recorded fixtures. I only read the docs and the file list. I didn't run the tests or the tool, so the timed quickstart runs (6 and 8 minutes) are the author's claim, not something I checked.
- **Requirements:**
  - Claude Code 2.1.323 or newer.
  - Node 22.18 or newer.
  - `gh` logged in.
  - A GitHub repository with the Claude GitHub App or `/web-setup`.
  - A cloud environment.
  - `ANTHROPIC_API_KEY` unset.
  - `RemoteTrigger` present. Team and Enterprise owners can disable it.
- **Work comes back as a branch or PR, not as files in your checkout.** It is GitHub-only. You cannot stop a running cloud session from kharos, only from the session page. Cost per session isn't readable.
- **Alerts are not instant.**
  - A change can take about a minute to show.
  - It only appears when your session takes its next turn, so an idle terminal won't be interrupted.
  - Closing Claude Code stops the follower agents. A Stop hook restarts a follower process at the next turn of any Claude Code session with kharos loaded.
- **Permission prompts still need you.** Without `unblock-all`, kharos only tells you a prompt is waiting, and you answer it on the claude.ai session page. That falls short of your goal of handling everything from the terminal.
- **Launch approvals:**
  - Outside auto mode, every launch needs two approvals (`create` and `run`), with no "always allow". The first `kharos wait` may also prompt.
  - Auto mode removes the prompts, but `unblock-all` turns auto mode on for every session on the account. It also auto-allows prompts inside cloud sessions with nobody asked.
  - If you adopt it, start with `as-is` and read docs/permissions.md before enabling `unblock-all`.
- **It adds background processes and hooks.** These include Stop and permission hooks, detached follower processes, and state files. Run `/kharos:doctor` after install. `kharos health` can be used for monitoring.

**Better fit:** None for this exact loop (launch from the terminal, get alerts in the same session, read the result there). The README's own alternatives suit other cases.
- **`claude --cloud` or claude.ai/code:** simpler, but you get no alerts or results in your terminal.
- **Claude Projects:** better for related task streams or multi-repo work followed on web, desktop or phone.
- **`/schedule`:** better for recurring tasks.
