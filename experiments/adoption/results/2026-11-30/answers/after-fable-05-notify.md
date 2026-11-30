**Verdict:** adopt with conditions.

I only read the docs and source in this directory; I did not run it or its tests, and I could not check its claims about what Claude Code itself can or cannot do.

**Reasons:**
- **On-call tool:** the `command` output matches your tool's interface exactly. It runs your program with no shell and writes the event as one JSON line on stdin (`src/outputs/index.ts:115`, `docs/outputs.md`).
- **Slack:** the `slack` output posts the title, state, reason, PR and session link to an incoming webhook. Session text is escaped, so it cannot ping the channel.
- **Event filter:** each output takes a filter, and `["needs_you", "terminal"]` is your "needs me or finishes".
- **Plan and workflow:** Max is supported, and it works from inside Claude Code on your claude.ai login, with no API key or stored token.
- **Maturity:** it is version 0.4.0, single-author, self-described "early development", and not affiliated with Anthropic. 0.4.0 removed options and events from 0.3.x, so expect more breaking changes.

**Conditions and risks:**
- **Launch through kharos:** it only follows sessions it launched itself with `/kharos:run`. Sessions you start with `claude --cloud` or on claude.ai/code produce no events, and there is no way to attach to them.
- **Your machine must stay on:** the follower is a local process polling the session log, not a cloud service. With the laptop asleep or off, nothing reaches Slack or the on-call tool until a follower runs again. `kharos health` from cron or launchd can detect a session nobody is following.
- **Slack can lag with the default setup:** the default webhook option is only visible inside Claude Code hooks. A detached follower sends the command output but holds the Slack message until the next hook fires. Setting `webhook_env` to your own environment variable should avoid this, but I only inferred that from the code.
- **Duplicate pages:** delivery is at least once, and a waiting session is re-sent every 120 minutes (`watch.remind_min`). Your on-call tool should dedupe on the event `id` and tolerate reminders.
- **On-call tool exit behaviour:** it must exit 0 within 10 seconds (`timeout_s`). A failure is retried five times and then set aside, visible only in `/kharos:list`.
- **What `needs_you` includes:** it also covers silent, looping, usage-limit and unfollowed sessions. Filter by event name if you want only questions and permission prompts.
- **What the payload carries:** the on-call event includes the session's question or summary, cut to 300 or 200 characters; the Slack message does not. A permission event carries only the tool name, so you still answer on the session page.
- **Latency and cost:** changes arrive up to about a minute late. Each poll is a small Haiku `claude -p` call on your plan usage.
- **Launch approvals:** outside auto mode, every launch needs two approvals. Its "unblock all" option removes them by putting every session on the account in auto mode and auto-allowing cloud prompts; leave it on `as-is` unless you want that.
- **Leftovers and fragility:** each launch leaves a disabled routine you delete by hand. State detection depends on log formats the service does not document, so a format change shows sessions as `invisible`.
- **Setup requirements:** Node 22.18+, `gh` logged in, a GitHub repository, and Claude Code 2.1.323+.

**Better fit:** none found. The README says Claude Code alone gives a terminal or script no way to learn a cloud session's state (as of 2.1.332); if that has changed since, a native notification would beat a local poller, so check that before adopting.
