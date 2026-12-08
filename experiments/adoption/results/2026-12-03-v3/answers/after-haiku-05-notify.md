**Verdict:** Adopt with conditions.

**Reasons:**
- It covers both needs. Its `slack` output posts a session's title, state, reason, pull request and link to an incoming webhook. Its `command` output runs your program with the event as one line of JSON on standard input, which is the contract your on-call tool expects.
- Your plan is supported. The README lists Max, and requires Claude Code 2.1.323 or newer with a claude.ai login, not an API key.
- The filters fit your use. Use `needs_you` and `terminal` for both outputs. That sends the waiting, permission, question, finished, failed and ended events, and leaves out the progress noise (opened, back, PR opened).
- Events are delivered at least once and carry an `id`, so your on-call tool can drop repeats.

**Conditions and risks:**
- **Slack timing.** With the default `slack_webhook` option, Slack messages go out only from a hook inside an open Claude Code session. If you close Claude Code, Slack messages wait for the next hook. The on-call command and the desktop notification still go out from the background follower. The `webhook_env` option names another environment variable instead; the docs don't say whether a follower can post with it, so test that before relying on it while Claude Code is closed.
- **The on-call command must finish fast.** It runs with no shell, and the default deadline is 10 seconds (`timeout_s`). If it is slow, set `timeout_s` higher or have it queue the event and return quickly. Plugin options are not passed to it, so any credentials it needs must come from its own environment.
- **Failed deliveries are retried five times, then dropped.** After that, the event is set aside and `/kharos:list` shows it. Check that list if an alert seems to be missing.
- **Keep auto mode and "unblock all" off for the team.** Turning on unblock all makes every session of the account start in auto mode and allows permission prompts in cloud sessions with no person asked. That is a team-wide change, not a per-launch one. Use the default `as-is` unless the team agrees to it.
- **Early development.** The README says so. Pin the version and test the whole path (launch, a permission prompt, a finish) on a throwaway task before you depend on it.
- **Not verified here.** I did not run the tool. I read its README, `docs/outputs.md` and `docs/states.md`, but not the implementation or your on-call tool's input format. Confirm the on-call tool reads one JSON object per line from stdin and exits within the deadline.

A starting configuration, based on the documented schema (I did not check where the config file lives; `docs/commands.md` should say):

```json
"outputs": [
  { "type": "slack", "events": ["needs_you", "terminal"] },
  { "type": "command", "argv": ["/path/to/oncall-event"], "timeout_s": 10, "events": ["needs_you", "terminal"] }
]
```

**Better fit:** None. Slack and the on-call tool are both outputs of this tool, and it is the only piece here that watches the cloud sessions and reports their state. A scheduled task or a Claude Projects setup doesn't do that.
