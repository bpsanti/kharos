Verdict: adopt with conditions.

**Reasons:**
- **It matches the request.** You need three things from the script: a hand-off, a signal when a person is needed, and the pull request. The tool covers all three. `claude -p --permission-mode auto '/kharos:run "..." ' < /dev/null` launches the session, and `docs/scripts.md` documents that form for scripts.
- **It fills a real gap.** The README says `claude --cloud` is refused with `-p`, and that no supported way exists to read a cloud session's state from a script (anthropics/claude-code#97450). The tool works around that with a small headless Haiku reader that calls `RemoteTrigger`.
- **The signals are scriptable.**
  - `kharos follow <id>` prints one JSON line per change and exits when the session ends. `kharos wait` returns one line per change.
  - The states `waiting_answer`, `waiting_permission`, `quiet_unmarked` and `turn_error` are `needs_you` events. The `KHAROS-DONE` mark gives `finished` or `failed`.
  - `session.pr_opened` carries the PR URL, and `kharos result <id>` gives the final report, branch and PR.
  - `command` and `file` outputs push the events as JSON to the script. These work even with no Claude Code open.
- **Your setup fits.** It uses the logged-in claude.ai plan (Max qualifies) and only official surfaces (`RemoteTrigger`, the stock `claude`, your `git` and `gh`). It handles headless runs on purpose: `claude -p` stops its background agents about 10 minutes after the last turn, so the tool runs the follower as a detached process.
- **Decisions are deterministic.** State classification is code (`src/classify.ts`) tested on recorded logs, not a model's judgment. Each launch fires once, and delivery is at-least-once with an `id` for deduplication.

**Conditions and risks:**
- **Maturity.** The README says "Status: early development", it is at 0.4.0, and it is third-party and not affiliated with Anthropic. I read the docs, not the code, and I did not run anything. Pin the version and try it on a throwaway repo first.
- **Launch approval.** Claude Code's `RemoteTrigger` asks on every create and run, and `--allowedTools` does not satisfy that. The launch needs `--permission-mode auto` or an account already in auto mode. The classifier can still block a launch, so the script must treat a launch that returns no session id as a failure.
- **The "unblock all" option.**
  - It sets auto mode for every session of the account, not only launches, and it auto-allows permission prompts inside cloud sessions with no person asked. On a shared Max login that is a real trade-off.
  - Keep `as-is` (the recommended default) and use the per-launch flag. The cost is that permission prompts will surface as `waiting_permission`, which your script can alert on.
- **Permission prompts can't be answered from the script.** They are answered on the session page only. Questions can be answered with `kharos send`.
- **The script must read the exit conditions itself.**
  - `follow` exits 0 on both "ended" and "closed", so read the final JSON line's state and PR rather than trusting the exit code.
  - `kharos health` exits 1 when an open session has no live follower. Run it from cron.
  - If reads fail repeatedly, the follower sends `session.unfollowed` and exits.
- **Setup is interactive.** `/kharos:setup` is needed once per Claude account and repository. That means GitHub connected, the Claude GitHub App or `/web-setup` access, and a cloud environment created by hand on claude.ai. Do this on the build machine's account, since profiles are per account and `CLAUDE_CONFIG_DIR`.
- **Prerequisites on the build machine.** Claude Code 2.1.323 or newer, Node 22.18 or newer, `gh` logged in, and `ANTHROPIC_API_KEY` unset. The build machine's `kharos` needs the same config and state folders as the one that launched, and a non-default `CLAUDE_CONFIG_DIR` creates separate state.
- **Cost and limits.**
  - Each launch spends plan usage, and each read costs a fraction of a cent through Haiku.
  - Sessions that stop without a mark are asked whether they finished, and the final report is collected over extra turns. That adds some latency and turns.
  - Changes arrive up to about a minute late.
  - Nothing can stop a cloud session; `--ask-stop` only asks it to stop.
- **Slack.** The default Slack output only fires from inside a Claude Code hook. Use `command` or `file` outputs for a script-driven flow.
- **Pull request.** The PR is only known if the session opens one, so make the task prompt require it. Read `pr` from `session.pr_opened` or `kharos result`.

**Better fit:** None that meets all three needs from a `claude -p` script today.
- `claude --cloud` is interactive only.
- A routine's HTTP trigger launches but returns no way to read the session, and needs one routine and token per prompt.
- Claude Projects and `/schedule` don't give a script the state or PR.

If anthropics/claude-code#97450 ships (headless start, read and stop), prefer that over this plugin. The README itself says no supported way exists today.
