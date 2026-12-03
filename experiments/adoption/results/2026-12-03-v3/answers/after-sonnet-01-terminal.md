Verdict: adopt with conditions.

**Reasons:**
- **It matches your request.** kharos launches cloud sessions from inside Claude Code (`/kharos:run`, or a plain-words request). It starts a background `kharos:follow` agent per session. That agent reports back in the same conversation when the session asks a question, waits on a permission prompt, or ends (`docs/follow.md`). `/kharos:result <id>` then shows the final report, the branch and the PR. This is your workflow, almost word for word.
- **It fits your plan and your habits.** It needs a claude.ai login on Pro, Max, Ultra, Team or Enterprise, and you are on Max. It runs entirely as a Claude Code plugin, so you stay in the terminal.
- **It stays on official surfaces.** It uses only the `RemoteTrigger` tool, the unmodified `claude` binary, and your own `git` and `gh`. It never reads or stores your login or token (README, STRATEGY). Its states come from code rules tested on recorded logs, not from a model reading the log.
- **Questions and prompts are covered.** A session's question comes back as data, and you answer with `/kharos:send <id> "..."`. A permission prompt comes back as the tool name plus a link.
- **It looks carefully built.** There are about 40 test files with recorded log fixtures. Launches fire once, and unreadable state fails closed rather than reporting "finished".
- **Cost is low.** Each read is a small Haiku call costing a fraction of a cent, and concurrent followers share one reader process.

**Conditions and risks:**
- **Maturity.** The README says "early development". The strategy doc is dated November 2026. I read the docs and file layout but did not run the tests or the tool. It depends on a log format the service doesn't document. Fixtures isolate that, and a format change would show as `invisible`, not a wrong state. Try it on a throwaway repository first.
- **Delivery is not instant.** A change reaches you up to about a minute after it happens. It then shows up only when your session takes its next turn, so an idle terminal won't ping you. The desktop-notification output covers that gap (`docs/outputs.md`).
- **Closing Claude Code stops the follower agents.** The cloud session keeps running. A Stop hook starts a replacement process at the next turn end, and a new follower reports anything missed. If you quit for the day, the report waits until you reopen Claude Code. `kharos health` or the desktop notification can cover the gap.
- **Launch approval.** Claude Code asks you to approve every `create` and `run`, with no "always allow". Auto mode gets past that, but only by changing the whole account. Unblock-all sets `permissions.defaultMode: "auto"` for every session on the account. It also auto-allows permission prompts inside cloud sessions, with nobody asked. If you want to keep answering prompts yourself, choose `as-is` in setup and accept the approval prompts. You answer permission prompts on the session page, not in your terminal. If you pick unblock-all, you give up the "waits on a permission prompt" alert for most prompts. Of the options, I'd choose `as-is` for your stated workflow.
- **Setup requirements.**
  - Node 22.18+ and `gh` logged in.
  - A GitHub repository with at least one commit.
  - Claude's GitHub access, via the Claude GitHub App or `/web-setup`. `/web-setup` sends your `gh` token to Claude.
  - A cloud environment on claude.ai/code. These steps are one-time per account and repository.
- **Repository changes.** With the in-session setup or unblock-all, each launch pushes a `kharos/<id>` side branch to your repository. That needs push rights, and `/kharos:close` deletes the branch.
- **Plan usage.** Each session spends plan usage, and kharos can't read a session's cost. The default `watch.max_open` is 10, so consider lowering it to 3–5.
- **Results come back as a branch or PR.** They don't land in your checkout. You fetch the branch or use `claude --teleport`.
- **Default-mode friction.** In `default` permission mode, the first `kharos wait` asks for approval. Approve it once for the session or add the allow rule.

**Better fit:** None for this exact loop. kharos's own README says Claude Projects suits streams of related tasks followed on the web, desktop or phone. It also says a scheduled task (`/schedule`) suits recurring work. Neither one reports into your terminal session. Check whether Claude Code has since gained a native way to read cloud session state (issue anthropics/claude-code#97450 was open when this README was written). If it has, prefer that over a third-party plugin.
