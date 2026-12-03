**Verdict: adopt with conditions.**

This rests on reading the docs and source of kharos 0.4.0 in this directory. I did not install it, run it or run its tests, and I could not check its claims about Claude Code itself.

**Reasons**

- **Both destinations are built in.** The `slack` output posts to an incoming webhook, and the `command` output runs your program with no shell and the event as JSON on its standard input (`src/outputs/index.ts:96` and `:115`).
- **The events match what you asked for.** The `needs_you` class covers a question, a permission prompt, or a stalled session, and `terminal` covers finished, failed, or archived. Each output takes its own filter.
- **Your plan and launch point are supported.** It needs a claude.ai login on Pro, Max, Ultra, Team or Enterprise, and launches from inside any Claude Code session.
- **It fills a gap the README says Claude Code leaves open.** It states there is no supported way to read a cloud session's state from a terminal or script, citing an open issue; I am taking that on its word.
- **Its security posture is reasonable for an on-call hook.** It has no runtime dependencies, and reads no Claude or GitHub token. Your command never receives the plugin's secrets in its environment, and Slack text is escaped so session text cannot ping a channel.

**Conditions and risks**

- **You must launch through kharos.** It follows only sessions started with `/kharos:run`; sessions started with `claude --cloud` or on claude.ai/code are invisible to it.
- **Slack will lag unless you change one setting.** With the default keychain option, the webhook URL reaches hooks only. A follower running with no Claude Code open delivers to your on-call tool but holds the Slack message until the next Claude Code hook. Set `webhook_env` to an environment variable of your own, which must be present in the shell that starts Claude Code. Or post to Slack from your on-call command instead.
- **Your machine does the watching.** Followers are local processes polling every 15–60 seconds, so a sleeping laptop means no events. Each poll is a small Haiku call on your plan usage.
- **Your on-call tool must tolerate repeats.** Delivery is at least once, so dedupe on the event `id`. Waiting sessions re-fire every 120 minutes by default.
- **Your on-call tool must exit 0 within 10 seconds.** That is the default `timeout_s`. After five failures the event is set aside and only shown in `/kharos:list`.
- **Filter by event name for on-call.** `needs_you` includes every warning (silent, looping, usage limit), which may page more than you want.
- **Each launch asks for two approvals unless the account is in auto mode.** I would stay on `as-is` and not take `unblock-all`, which puts every session of the account in auto mode and auto-allows cloud prompts.
- **It is personal, not a team service.** It posts only your own sessions; the Slack message carries the session title, reason, pull request link and session link into the team channel.
- **It is early and fragile.** It is marked "early development", has a single author, and 0.4.0 removed events and options. It parses log formats the service does not document, so a platform change could show sessions as `invisible`.
- **Treat event text as data.** The JSON includes `question` and `summary` fields written by the cloud session; your on-call tool should not act on them as instructions.

**Better fit:** none. Nothing else in this directory or its docs covers both a Slack post and a JSON-on-stdin command for cloud session events. The README's own alternatives (Claude Projects, plain `claude --cloud`, `/schedule`) are for cases where you do not need outside notices.
