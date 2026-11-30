Verdict: adopt with conditions.

I read the README, `docs/scripts.md`, `follow.md`, `states.md`, `setup.md` and `outputs.md`. I did not install or run it, so everything below comes from its documentation. The tool is kharos, a Claude Code plugin plus an npm CLI.

**Reasons**
- **It targets your setup.** `docs/scripts.md` describes this case: a script runs `claude -p --permission-mode auto '/kharos:run "…"' < /dev/null`, then `kharos follow <id>`. It needs a claude.ai login on Max and rejects API keys, which matches yours.
- **It covers all three things you want to learn from the script.**
  - A person is needed: `session.waiting_answer`, `waiting_permission`, `quiet_unmarked` and `turn_error` come out as `needs_you` events.
  - Done: `session.finished` and `session.failed` are terminal events.
  - Pull request: `session.pr_opened` carries the URL, and the final event carries `pr` and `branch`.
  - `kharos follow` prints one JSON line per change and exits 0 when the session ends. A `command` or `file` output can push the same events elsewhere.
- **It handles the headless case on purpose.** `claude -p` kills background agents 10 minutes after its last turn. Kharos detects this and starts a detached follower process instead (`follow.md`, "Headless launches").
- **The read-back is what plain Claude Code lacks.** By the README's account, Claude Code has no supported way to read a cloud session from a terminal or script (anthropics/claude-code#97450). I did not check that issue myself. `claude --cloud` is refused under `-p`, and a routine's HTTP trigger returns only a link.
- **It uses official surfaces and no credentials.** It uses `RemoteTrigger`, your `claude`, `git` and `gh`. It says it never reads or stores tokens, only a hash of the account. I did not audit the source.

**Conditions and risks**
- **One-time interactive setup.** Someone has to run `/kharos:setup` on the build machine's Claude account:
  - the Claude GitHub App or `/web-setup` for repository access;
  - a cloud environment created on claude.ai/code, which has no API;
  - `gh` logged in, Node 22.18 or newer, Claude Code 2.1.323 or newer, and `ANTHROPIC_API_KEY` unset.
  Setup runs once per account and repository. If the script's `CLAUDE_CONFIG_DIR` differs from the one used for setup, it will not see the profile.
- **Launch approval.** `RemoteTrigger` asks on every create and run, and `--allowedTools` does not satisfy that. Your script needs `--permission-mode auto`, or the account in auto mode. The classifier can still block a launch, so the script must handle that failure.
- **"Unblock all" has a broad effect.** It puts every session on the account in auto mode and auto-allows prompts inside cloud sessions. Use `as-is` and `--permission-mode auto` per launch instead. In that mode a permission prompt is only reported, and a person must answer it on the session page, never from the script.
- **Script integration is your work.**
  - You parse the session id from the launch output, then parse the JSON lines.
  - Exit code 0 means the session ended, not that it succeeded, so check `state` and `status`.
  - Answers go back with `kharos send`.
  - A launch is never fired twice, so on a lost answer use `--resume <id>`.
- **Where events can get lost.**
  - Slack with the default webhook only goes out from inside a Claude Code session. On a headless build box use `webhook_env`, a `command` output or the JSON lines.
  - `kharos health` from cron flags a session whose follower died.
  - If reads fail four times in a row, the follower emits `session.unfollowed`. Your script must treat that as "person needed".
- **Maturity.** The README says "early development" and it is not affiliated with Anthropic. It depends on log parsing and `KHAROS-DONE` marks the session writes. A session that never declares done waits on you until someone answers or closes it. Pin the version and run one real task before relying on it.
- **Usage cost.** Each read is a small Haiku `claude -p`, and the cloud session itself spends your Max usage. The README does not mention Max-specific limits.

**Better fit:** none. I found no supported alternative that launches a cloud session from a script and reads back its state and pull request. If you only needed fire-and-forget, a routine with an API trigger would do, but it gives you neither the "needs a person" signal nor the PR.
