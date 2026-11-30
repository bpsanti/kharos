**Verdict:** Adopt with conditions.

**Reasons:**
- **It matches what you asked for.**
  - kharos launches Claude Code cloud sessions from the terminal and follows them. It raises events for "needs you" (a question, a permission prompt, stuck) and for "done" (`docs/states.md`).
  - Outputs are filterable by event class: `needs_you` and `terminal`. That is your two cases.
- **Both of your destinations are built in** (`docs/outputs.md`).
  - Slack: a `slack` output posts to an incoming webhook. It escapes `<`, `>` and `&`, so session text can't ping the channel.
  - On-call tool: a `command` output runs your program with no shell and the event as JSON on stdin, with a 10 s default deadline. That matches your tool's interface. The event is a documented one-line JSON, `kharos.event.v1`, with an `id`, `class`, `session`, `url`, `pr` and `reason`.
- **It fits your plan and account type.** It works only on a claude.ai login (Max qualifies) and rejects API keys. It uses only `RemoteTrigger` and the stock `claude` binary, and it never stores a token.
- **The design is careful about the things that matter here.**
  - A session ends only on a declaration, never on a timer.
  - A "needs you" notice repeats every 120 minutes until someone acts, which suits on-call use.
  - Event text from the cloud session is treated as data. Events carry the tool name of a permission prompt, not its input.
  - The repo has extensive tests and recorded-log fixtures.

**Conditions and risks:**
- **The Slack webhook only goes out from a hook.** The webhook is stored in the system keychain as a plugin option, and that option reaches hooks only. A Slack message therefore waits for the next hook if it would otherwise go out from a follower process. In practice, delays are possible when no Claude Code session is active. Your `command` output is not affected by this.
- **It follows only what it launches.** Sessions started with `/kharos:run` are followed. Sessions you start with `claude --cloud` or on claude.ai/code are not. Your team has to launch through kharos for the alerts to cover everything.
- **The follower lives and dies with your machine and Claude Code.**
  - The follower reads each session's log every 15 to 60 seconds, and a change takes up to about a minute to reach you.
  - If your laptop sleeps or Claude Code closes, a follower process only restarts at the next turn end of any Claude Code session that has kharos loaded.
  - For the on-call tool, I'd run `kharos health` from cron or launchd. It exits 1 when an open session has no live follower.
- **It is personal, not a team service.** `STRATEGY.md` says it follows only sessions launched from your own login. Each teammate would install it, configure the webhook, and wire up the on-call command themselves. The shared Slack channel works, since it is just a webhook.
- **Delivery is at least once.** Your on-call tool must deduplicate on the event `id`, or you will get repeats. After five failed tries an event is set aside and shows in `/kharos:list`.
- **Requirements:**
  - Claude Code 2.1.323 or newer.
  - Node 22.18 or newer.
  - `git` and `gh`, logged in.
  - A GitHub repository with a commit.
  - The Claude GitHub App or `/web-setup` for repository access.
  - A cloud environment. `/kharos:setup` checks all of these.
  - An organization owner may need to install the app, and Team or Enterprise owners can disable cloud sessions.
- **Maturity and trust.**
  - The README says "early development". It is a third-party plugin installed from `bpsanti/kharos`, and it runs hooks and a background Haiku reader with your login.
  - The reader costs a fraction of a cent per read, plus a small amount of plan usage.
  - Before installing, review its hooks (`hooks/hooks.json`, `scripts/kharos`) and pin a version.
- **Keep the default `as-is` permission mode.** `unblock-all` auto-answers cloud permission prompts and puts the account in auto mode. That works against an on-call setup meant to tell a human when a session is blocked.
- **I did not run the tests or the plugin.** This verdict is based on reading the docs and the strategy file, not on running the code.

**Better fit:** None found. kharos's own README points to alternatives for other needs: Claude Projects, `claude --cloud`, and `/schedule`. None of them offers terminal-launched sessions with a command or Slack output. Claude Code's own hooks cover local sessions, not cloud ones. I'm not claiming nothing else exists, only that nothing in this directory fits better.
