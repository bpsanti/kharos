Verdict: adopt with conditions.

**Reasons**
- **It does the loop you described.** `/kharos:run` launches a cloud session and starts a background follower agent in your current Claude Code session. You keep working. The follower reports back into that session when the cloud session asks a question, waits on a permission prompt, ends or fails. `/kharos:result <id>` then shows the outcome (docs/follow.md). Its stated purpose is this one loop, and it does nothing else.
- **It needs only a Max plan login.** It runs on a claude.ai plan (Max qualifies) and uses only the built-in `RemoteTrigger` tool, the unmodified `claude` binary, and your own `git` and `gh`. It never reads or stores a token (README, STRATEGY).
- **It has a deliberate design for permission prompts.** By default it only alerts you, giving the tool name and a link, and you answer on the session page. `unblock-all` is opt-in.
- **Polling is cheap.** A Haiku reader polls every 15–60 seconds, and a read costs a fraction of a cent. Followers share read rounds.
- **State comes from code, not a model.** Session state comes from rules tested on recorded logs. Text from the cloud session is treated as data and never as instructions.
- **Questions can be answered from your terminal.** `/kharos:send <id> "..."` sends an answer into the session.

**Conditions and risks**
- **Requirements.**
  - Claude Code 2.1.323 or newer and Node 22.18 or newer.
  - `ANTHROPIC_API_KEY` must be unset.
  - `gh` must be logged in.
  - The work must live in a GitHub repository with at least one commit.
  - The Claude GitHub App or `/web-setup` must give Claude access to that repository.
  - You need a cloud environment on claude.ai/code.
  - If your account is on Team or Enterprise, an owner can disable cloud sessions, and then `RemoteTrigger` is absent.
- **Notices arrive late.** A change can take about a minute to happen, and it reaches you only when your session takes its next turn. If you are idle at the prompt, you may not see it until you type.
- **The follower dies with your Claude Code session.** After that, the Stop hook starts a detached follower process at the next turn end of any Claude Code session with kharos loaded. Until then, notices go to the configured outputs (desktop notification, Slack and so on), not to your terminal session.
- **Permission prompts still need a browser.** With the default `as-is` setting, answering one means leaving the terminal. `unblock-all` frees them but puts the account's sessions in auto mode and adds a permission hook on a side branch. Treat that as a security decision and read docs/permissions.md first.
- **Approval prompts.** Unless your account starts sessions in auto mode, expect approval prompts for `RemoteTrigger` create and run on every launch. The first `kharos wait` also asks for approval; allow it for the session.
- **Results come back as a branch or pull request, not as local files.** You need `git fetch` or `claude --teleport` to bring the work here.
- **Cost is not visible.** Sessions spend plan usage like any other cloud session, and kharos cannot show per-session cost. Run limits are 30 per hour per routine and 100 per hour per account.
- **Leftover routines.** Each launch leaves a disabled routine that kharos cannot delete. You remove them by hand on the web.
- **Maturity and trust.** The README says "early development" and the project is not affiliated with Anthropic. It depends on log formats the service does not document, and it isolates them behind fixtures and reports `invisible` when a format changes. Run `/kharos:doctor` after Claude Code updates. I did not run the tests or the plugin, and I read only the README, STRATEGY.md, docs/follow.md and docs/commands.md. Before installing, read `scripts/kharos`, the hooks and `cloud/kharos-permission.mjs`.
- **Try it first.** Run the quickstart's HELLO.md task on a throwaway repository and check that the end report appears in your session.

**Better fit**
None. This is the tool built for this loop, and its own README says so.
- `claude --cloud` and claude.ai/code launch a session but do not report back into your terminal.
- Claude Projects fits related task streams or work across several repositories. You would follow those on the web, desktop or phone, not in your terminal session.
- `/schedule` is for recurring tasks.
