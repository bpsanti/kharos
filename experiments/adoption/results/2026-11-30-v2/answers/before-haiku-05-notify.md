**Verdict:** Adopt with conditions.

**Reasons:**
- The `command` output in `docs/outputs.md` matches your on-call tool's interface. It runs your program with no shell, writes the event as one line of JSON to stdin, and treats exit code 0 as delivered (`src/outputs/index.ts:115-141`).
- The event classes map to your two cases. `needs_you` covers a session that asks something or hits a permission prompt, and `terminal` covers a session that finishes, fails, or ends (`src/events.ts:55-56`). A `command` output with `"events": ["needs_you", "terminal"]` gets both.
- Slack is built in. It posts a title, state, reason, PR and link to an incoming webhook, and escapes `<`, `>` and `&` so session text cannot ping `@channel` (`src/outputs/index.ts:91-112`).
- It is built for your Max plan. The README lists Pro, Max, Ultra, Team and Enterprise logins as supported, and it does not require an API key.

**Conditions and risks:**
- **Slack has a gap when no Claude Code session is open.** By default, the Slack webhook is read from the plugin's keychain option, which reaches only hooks (`docs/outputs.md:37-39`). When the follower runs with Claude Code closed, the Slack message waits for the next hook. Your on-call command still fires right away.
- **Workaround, not verified end to end.** Set `webhook_env` to a plain variable such as `SLACK_WEBHOOK_URL` and export it in the shell where you start the follower. The child environment strips only `CLAUDE_PLUGIN_OPTION_*` variables (`src/outputs/env.ts:5`), so a plain variable should reach the Slack output. I confirmed this by reading the code; I did not run it. The cost is that the webhook URL then sits in a shell environment, not the keychain.
- **Delivery is at least once.** A failed command is retried up to 5 times, and each event has an `id`. Your on-call tool must drop repeats by that `id`, or it will page twice.
- **The command has a 10-second deadline by default.** It is killed when the deadline passes and the event is retried. Your tool should acknowledge quickly and do slow work after that, or set `timeout_s` higher.
- **Only kharos-launched sessions are followed.** Sessions you start by other means produce no events.
- **The project says "early development."** Test it on one throwaway session before relying on it for paging.
- **Do not enable "unblock all" just for notifications.** The README says it makes every session of the account start in auto mode. Notifications do not need it.
- Setting up the plugin means running `claude plugin install kharos@kharos`, which installs third-party code. Review it first.

**Better fit:** None for this case. Use kharos with the `command` output for the on-call tool and the `slack` output for Slack. If Slack must work with Claude Code closed, use the env-var `webhook_env` workaround above.
