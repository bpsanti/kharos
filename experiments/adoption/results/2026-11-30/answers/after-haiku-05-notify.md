Verdict: adopt with conditions.

Reasons:
- kharos covers both halves of your request. Its `slack` output posts the title, state, reason, PR and link to a Slack incoming webhook. Its `command` output runs your program with the event as JSON on stdin, which matches your on-call tool's input (`docs/outputs.md`, `src/outputs/index.ts`).
- It handles the events you named. `needs_you` covers a session that needs you, including a permission wait, and `terminal` covers a session that ends. Both can be set as filters per output.
- It is built for your use: one person launching cloud sessions on their own claude.ai login. Max is a supported plan. Its scope excludes team sharing, but you only need your own sessions routed to a team channel and a tool, so that limit doesn't affect you.
- Its launch path, `/kharos:run`, is the only supported way I found in this repo to launch and follow a cloud session from a terminal or script, so you don't have to build the follow loop yourself.

Conditions and risks:
- **Slack needs a Claude Code session open by default.** The default `slack` option reads the plugin's `slack_webhook` setting, which only hooks receive. If Claude Code is closed while a session runs, a detached follower sends the desktop, file and command outputs, but leaves Slack for the next hook. To make Slack work without Claude Code open, set `webhook_env` to an environment variable that your follower process sees, and keep the URL out of the config file.
- **Someone has to keep a follower running.** Nothing is delivered for a session without a live follower. Use `kharos follow <id> --detach` for long runs, and `kharos health` from cron or launchd to catch an open session with no follower.
- **The `command` output has tight limits.** It gets no plugin options in its environment, so the on-call tool must keep its own credentials. It has a 10-second deadline by default, so set `timeout_s` to what the tool needs. Failed deliveries are retried up to five times, then set aside, so the tool must not fail on a malformed event.
- **Delivery is at least once.** The tool must de-duplicate on the event `id`.
- **Permission prompts are not answered for you.** `as-is` mode, the default, only reports them. If you want them unblocked, that is the separate, opt-in "unblock all" path, and it allows prompts with no person asked, so decide that deliberately.
- **Status is "early development".** Run one test launch and confirm the exact event fields your tool parses before you rely on it.
- **I did not find your on-call tool in this directory** and I did not run anything. I checked the event schema only as far as the docs and `src/outputs` describe it.

Better fit: none. Within what I read, kharos is the only option here that delivers cloud-session events to a shell command and Slack from a terminal. Claude Code's own notifications for cloud sessions aren't covered by these sources, so I can't rule them out as a substitute.
