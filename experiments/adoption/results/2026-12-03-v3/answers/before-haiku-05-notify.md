Verdict: adopt with conditions.

Reasons:
- Your on-call tool fits the `command` output. kharos runs the program with no shell, writes the event as one JSON line to its stdin, and kills it after a deadline (10 s by default, set with `timeout_s`). The docs say any destination that is not built in is a `command` output, so nothing in kharos needs to change (`docs/outputs.md`, `src/outputs/index.ts:115-141`).
- Your two triggers map to existing event classes. `needs_you` covers "needs me" (waiting on an answer or permission, stuck states), and `terminal` covers "finished" and "failed". Filter the command output to `["needs_you", "terminal"]` so progress events don't reach the on-call tool.
- Slack is supported, with a caveat. The `slack` output posts to a Slack incoming webhook, and its message is built from the event's title, state, reason, PR and link (`src/outputs/index.ts:96-112`).
- The Max plan is supported. The requirements list Pro, Max, Ultra, Team and Enterprise logins, and the account must have no `ANTHROPIC_API_KEY` set (`README.md`, Requirements).
- Notifications work when Claude Code is not open. The `command` output goes out from a follower process, so the on-call path does not depend on a Claude Code window being open (`README.md`, "What kharos adds").

Conditions and risks:
- **Slack timing.** With the default `slack_webhook` option, Slack messages go out only from inside a Claude Code session with kharos loaded, because that option reaches hooks only. If you are away and the follower runs alone, the Slack message waits for the next session. For reliable Slack, set `"webhook_env": "KHAROS_SLACK_WEBHOOK"` (or a similar name) and export that variable in the environment the follower runs with. The URL then sits in a shell environment in plain text, so weigh that against the keychain default.
- **Plugin options don't reach your command.** The on-call tool gets no `CLAUDE_PLUGIN_OPTION_*` variables. Its own credentials and routing must come from its own config or environment.
- **At-least-once delivery.** A failed output is retried up to five times, so the on-call tool must de-duplicate on the event `id`. Its format is `<session>:<kind>:<epoch seconds>` (`src/events.ts:68`).
- **The command must answer within the deadline.** A slow on-call tool is killed and the event is retried, so keep it fast, or raise `timeout_s` if it is slow by design.
- **Scope.** kharos follows only sessions launched from your login. Sessions your teammates launch are not reported, and kharos is not meant as a team service (`STRATEGY.md`, Scope).
- **Privacy.** Session titles and reasons go to the team channel, and the session link opens on your claude.ai account, which teammates may not be able to view. Remote text is escaped, so it cannot ping `@channel`, but it is still visible to the channel.
- **Keep unblock-all off.** It is not needed for notifications, and it lets cloud sessions decide permission prompts with no person asked. Don't turn it on for this setup.

Example outputs (the `slack` line only if you choose that route):
```json
"outputs": [
  { "type": "command", "argv": ["/path/to/oncall-event"], "timeout_s": 10, "events": ["needs_you", "terminal"] },
  { "type": "slack", "webhook_env": "KHAROS_SLACK_WEBHOOK", "events": ["needs_you", "terminal"] }
]
```

I have not seen your on-call tool or tested either output here. The conclusions above come from reading the kharos code and docs.

Better fit: none. If your on-call tool can already post to Slack, you could route the Slack message through it instead of adding a second Slack path. That gives one channel and one place to handle retries.
