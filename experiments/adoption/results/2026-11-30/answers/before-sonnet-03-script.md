**Verdict:** Adopt with conditions.

**Reasons:**
- **It matches your launch path.** Only a Claude Code session has the `RemoteTrigger` tool, so a script has to launch through a headless one. `docs/scripts.md` documents exactly your setup: `claude -p --permission-mode auto '/kharos:run "…"' < /dev/null`. It uses your claude.ai login (Max is listed as supported) and your own `claude`, `git` and `gh` binaries. It doesn't ask for an API key or a token of its own.
- **It covers all three signals you want.**
  - Waiting on a person: `session.waiting_answer`, `session.waiting_permission`, `session.quiet_unmarked` and `session.turn_error` are all `needs_you` events.
  - Done: `session.finished`, `session.failed` and `session.ended_unmarked` are `terminal` events.
  - Pull request: `session.pr_opened` carries the PR URL, and `session.finished` carries `pr` and `branch`.
  - Delivery to your script: `kharos follow <id>` prints one JSON line per change until the session ends. It exits 0 on end or close, and 1 if reads keep failing. `kharos wait` gives one change at a time, and `kharos result <id>` reads the final report. You can also add a `command` output that receives each event as JSON on stdin.
- **It is built for headless use.** In `claude -p`, background agents die about 10 minutes after the last turn. So kharos starts a detached `kharos follow <id>` process instead. That process holds a lease and has `kharos health` for cron. It also emits `session.unfollowed` if it gives up.
- **It tells a real end from a pause.** It doesn't treat a quiet session as finished. It asks the session to declare `KHAROS-DONE`, `KHAROS-QUESTION` or `KHAROS-WAIT`. That lowers the risk of your script seeing a false "done".

**Conditions and risks:**
- **Launch approval is the main risk.**
  - Each `RemoteTrigger` create and run needs approval, and the tool can't make that durable. Headless, you rely on `--permission-mode auto`, where Claude Code's classifier approves each call.
  - The docs say the classifier decides each call, so a launch can be blocked, and the script must handle that.
  - The alternative is "unblock all", which puts the whole account into auto mode, including your interactive sessions. Prefer the per-launch flag.
  - A repo-level `.claude/settings.json` that sets another `defaultMode` overrides the account setting.
- **One-time interactive setup.** Someone must run `/kharos:setup` once per Claude account and repo, with a GitHub connection and the Claude GitHub App (an org owner must install it) or `/web-setup`. You also need a cloud environment created on claude.ai/code, plus Claude Code 2.1.323 or newer, Node 22.18 or newer, and `gh` logged in.
- **`ANTHROPIC_API_KEY` must be unset** on the build machine, or the login is bypassed. Run everything with the same `CLAUDE_CONFIG_DIR`, because sessions and followers belong to one account.
- **Permission prompts can't be answered from a script.** A `waiting_permission` event needs a person on the session page. Questions can be answered with `kharos send`. Use the permission preflight or repo allow rules to cut how often prompts happen, and set up alerting on `needs_you`.
- **Quota and cost.**
  - Every launch spends Max usage, and each follower read is a small Haiku `claude -p` costing a fraction of a cent. `watch.max_open` defaults to 10.
  - A change can reach you up to about a minute late.
- **Maturity.** It says "early development" (v0.4.0, one maintainer, MIT, "not affiliated with Anthropic"). It leans on undocumented log formats and on marks the session must write, so a Claude Code update could break it. Pin the version, run `/kharos:doctor` after Claude Code upgrades, and test it before depending on it.
- **State lives on the build machine** (`~/.local/state/kharos`). A wiped or ephemeral runner loses its followers and registry, and the cloud session carries on unseen. That makes it a poor fit for ephemeral CI runners.
- **The PR URL isn't guaranteed.** It depends on the session actually opening a pull request. Your script should handle `pr: null`, as in the README's example.
- **Not tested here.** I read the docs only. I didn't run the tool or its tests, so none of this is verified in practice. Make one end-to-end trial on your build machine the acceptance test.

**Better fit:** None. The alternatives in its own README don't cover this case:
- `claude --cloud` gives no outside notices.
- Claude Projects and `/schedule` are for other use cases.

If you only need a fire-and-forget launch with no "needs a person" signal and no PR URL, a plain `claude --cloud "<task>"` is simpler.
