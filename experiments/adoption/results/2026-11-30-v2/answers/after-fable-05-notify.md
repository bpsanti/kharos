**Verdict:** adopt with conditions.

I read the docs and the output code but did not install, run or test anything.

**Reasons:**
- **Both destinations are built in.** A `slack` output posts to a Slack incoming webhook, and a `command` output runs your program with no shell and the event as one JSON object on stdin (`src/outputs/index.ts:114`). That is the interface your on-call tool takes, so no adapter is needed.
- **The event filters match your two triggers.** `"events": ["needs_you", "terminal"]` covers a question, a permission prompt, a stalled or errored session, and every kind of end.
- **Your plan and workflow are supported.** Max is on the accepted list, and it launches from inside Claude Code (`/kharos:run`).
- **The security posture is reasonable for a third-party plugin.** It has no runtime dependencies and stores no Claude or GitHub token. The webhook lives in the keychain and is stripped from the environment of every child process, including your on-call tool. Only fixed reason texts and the tool name of a permission prompt go into events, never the tool's input.
- **The README says Claude Code alone has no way to do this.** A terminal or script cannot read a cloud session's state, so nothing native can notify another system; I did not verify that claim independently.

**Conditions and risks:**
- **You must launch through kharos.** It follows only sessions in its own registry; sessions started with `claude --cloud` or on claude.ai/code produce no events.
- **Slack is deferred by default when Claude Code is closed.** The keychain webhook reaches hooks only, so a detached follower sends the on-call command but holds the Slack message until the next Claude Code hook. To avoid that, set `webhook_env` to an environment variable of your own that the follower inherits, at the cost of keeping the URL in your shell environment.
- **Your machine does the following.** If it sleeps or is off, nothing is sent. If you close Claude Code while a follower agent is reading, nobody follows until your next turn end or `kharos follow <id> --detach`; `kharos health` from cron can catch that.
- **Your on-call tool must tolerate the delivery rules.**
  - Delivery is at least once, so dedupe on the event `id`.
  - "Needs you" notices repeat every 120 minutes while open, so decide whether a repeat should page again.
  - The tool must exit 0 within 10 seconds (`timeout_s` is configurable).
  - After five failed tries the event is set aside and only `/kharos:list` shows it.
- **Events lag by up to about a minute.** That is fine for notifications, not for tight paging.
- **The team channel sees session details.** The Slack message carries the task title, state, reason, pull request URL and the session link. Your on-call tool also gets the session's question and summary text, which is untrusted and should be treated as data.
- **It costs plan usage and approvals.** Each poll is a small Haiku call on your plan. Each launch needs two approvals unless the account runs in auto mode; I would stay on `as-is` rather than `unblock-all`, which puts every session of the account in auto mode.
- **It is early and unofficial.** It is version 0.4.0 from a single author, marked "early development", and 0.4.0 removed events and options. It parses a log format the service does not document; a format change shows up as an `invisible` notice rather than a false "finished". Pin the version and re-check on updates.
- **Prerequisites:** Claude Code 2.1.323 or newer, Node 22.18 or newer, `gh` logged in, `ANTHROPIC_API_KEY` unset, and a GitHub repository the Claude side can reach.

**Better fit:** none. Claude Projects, plain `claude --cloud` and `/schedule` do not push events to an external system, and the tool's own comparison table points to itself for exactly "notifying another system".
