**Verdict:** Adopt with conditions.

**Reasons:**
- **It covers your requirement and nothing else does.** Your script needs to hand off a task and learn when the session needs a person, when it's done, and which PR it opened. Plain Claude Code can't do that headlessly. `claude --cloud` is refused with `-p`, and a routine's HTTP trigger returns a link but no way to read the session (README, "What kharos adds"). kharos fills that gap.
- **It fits a `claude -p` script on your Max plan.**
  - The launch is `claude -p --permission-mode auto '/kharos:run "..."' < /dev/null` (docs/scripts.md). Max is a supported plan, and it uses your existing claude.ai login.
  - `kharos follow <id>` prints one JSON line per change and exits when the session ends. Those lines carry `state`, `pr`, `branch`, `url`, and `question` or `permission.tool`, so your script can branch on them (docs/states.md, "Events").
  - A "needs a person" signal is the `needs_you` event class, such as `waiting_answer` or `waiting_permission`. "Done" is `session.finished` or `session.failed`. `session.pr_opened` carries the PR URL.
- **The follower works headlessly.** In `claude -p` it starts a detached `kharos follow` process rather than a background agent, which would die 10 minutes after the last turn (docs/follow.md, "Headless launches"). `kharos health` can check from cron that a follower is alive.
- **It uses only official surfaces.** It uses the `RemoteTrigger` tool, the stock `claude` binary and your `gh`, and it doesn't read or store tokens. It never fires a launch twice, which matters for a script that retries.

**Conditions and risks:**
- **Auto-mode launch approval is the biggest risk.**
  - Each launch needs two `RemoteTrigger` approvals (`create` and `run`), and `--allowedTools` doesn't grant them.
  - Auto mode only means Claude's classifier reviews each call, so it can block a launch. The docs say the classifier "decides each call."
  - Your script must treat "no session id printed" as a failure and not assume success.
  - Avoid `unblock-all` on the build machine. It puts every session on that account into auto mode and allows cloud permission prompts with nobody asked.
  - A repo's `.claude/settings.json` that sets another `defaultMode` re-triggers the prompts.
- **One-time interactive setup is required.** Someone has to run `/kharos:setup` once per account and repo. The requirements:
  - GitHub connected to Claude, and the Claude GitHub App installed on the repo (an org owner must install it).
  - A cloud environment created on claude.ai/code.
  - Node 22.18 or newer, `gh` logged in, and `ANTHROPIC_API_KEY` unset, because it overrides the login.
  - Claude Code 2.1.323 or newer.
- **Permission prompts still need a person.** Your script can only be told about one, with the tool name and a link. The prompt is answered on the session page, never from the script. Questions can be answered with `kharos send`. Decide who gets paged, for example through a `command` output.
- **The Slack output may not fire.** The default Slack webhook only fires from inside a Claude Code hook. A bare follower process on a build machine won't send it unless you set `webhook_env`. The file, command and `kharos follow` JSON outputs work without a Claude Code session.
- **Parse the JSON, not the exit code.** `kharos follow` exits 0 for finished, failed and closed alike, and 1 only when reads kept failing. Read `state` and `pr` from the last line.
- **A PR is not guaranteed.** The PR URL comes from the log or the session's `KHAROS-DONE` mark, so the session has to open it. Verify with `gh pr view`.
- **Cost and robustness.**
  - Each status read is a small headless Haiku call, a fraction of a cent. Those calls run on the same Max login and add some usage.
  - Reads can fail, and then you get `session.unfollowed` and have to restart the follower.
  - A session that ends without a mark leaves a "waiting on you" state until you close it.
- **It's early-stage software.** It's version 0.4.0, labelled "early development", by a single author, and it's not affiliated with Anthropic. It depends on log formats and hook behavior of Claude Code that could change. Pin the version and run its doctor after each Claude Code update. I read the docs but didn't run the code or the tests, so none of this is verified on your machine. Before relying on it, do a trial launch on a throwaway repo with the exact `claude -p` command.

**Better fit:** None for this case. Its own README points to alternatives only for different needs: Claude Projects for multi-task or multi-repo work, `claude --cloud` for a one-off interactive task, and `/schedule` for recurring tasks. If you only needed fire-and-forget with no status, a routine's HTTP trigger would be simpler. But you need status, PR and needs-a-person signals, which only kharos provides. If Anthropic ships a supported headless way to read cloud sessions (the README links an open request, anthropics/claude-code#97450), that would replace kharos.
