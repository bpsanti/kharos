**Verdict:** adopt with conditions.

I read the docs and the output, hook and follower code; I did not run it or its tests, and I could not check its claims about Claude Code itself from here.

**Reasons:**
- **It matches your case exactly.** kharos is a Claude Code plugin that launches cloud sessions, follows them, and sends events to configured outputs. Max is a supported plan, and it needs a claude.ai login, not an API key.
- **Your on-call tool fits without changes.** The `command` output runs a program with no shell and writes the event as one JSON object on its standard input (`src/outputs/index.ts:115`). That is the interface your tool already has.
- **Slack is built in.** The `slack` output posts the session title, state, reason, pull request and link to a Slack incoming webhook. It escapes `<`, `>` and `&`, so session text cannot ping the channel.
- **The event filter matches what you asked for.** Setting `"events": ["needs_you", "terminal"]` on both outputs covers "needs me" and "finished".
- **Its network and secret handling look contained.** The only outbound calls in `src/` are the Slack post and a release check to `api.github.com`. The webhook URL stays in the keychain and is stripped from the environment of any program it starts.

**Conditions and risks:**
- **Slack can be delayed when Claude Code is closed.** With the default webhook option, the message goes out only from a hook inside a Claude Code session; a detached follower sends the command output but holds Slack for the next hook. To avoid that, set `webhook_env` to an environment variable of your own. That variable is then also visible to your on-call tool's process.
- **Your on-call tool must handle repeats.** Delivery is at-least-once, so deduplicate on the event `id`. A session still waiting on you is re-sent every 120 minutes.
- **Your tool must be quick and exit 0.** It gets 10 seconds by default; a failure is retried five times and then set aside, visible only in `/kharos:list`.
- **It is not pager-grade.** A change arrives up to about a minute late. If the follower dies, nothing is sent until the next Claude Code turn; run `kharos health` from cron or launchd to catch that.
- **`needs_you` is broader than questions and permission prompts.** It also includes silent, looping, usage-limit and unreadable sessions. Filter by event name if the channel gets noisy.
- **The channel sees your session titles and links.** Teammates see the title and pull request, but the session link opens only for your account. kharos follows only sessions launched from your own login, not the team's.
- **Treat `question` and `summary` in the JSON as untrusted text.** The cloud session wrote them; your tool should not act on them as instructions.
- **Keep the permission mode at `as-is`.** The `unblock-all` option puts every session on your account in auto mode and answers cloud permission prompts with nobody asked.
- **Following spends plan usage.** Each read is a small headless Haiku call every 15 to 60 seconds per open session.
- **It is early software.** Version 0.4.0, one author, "early development", and 0.4.0 removed options and events from 0.3.x. It also depends on log formats the service does not document, so pin a version and expect breakage.
- **Requirements:** Claude Code 2.1.323 or newer, Node 22.18 or newer, `gh` logged in, and two approvals per launch unless you use auto mode.

**Better fit:** none. Per the README, Claude Code alone cannot report a cloud session's state to a terminal or script, and Claude Projects and `/schedule` do not notify outside systems. I could not verify that claim independently.
