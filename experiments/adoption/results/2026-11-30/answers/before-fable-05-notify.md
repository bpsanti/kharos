**Verdict:** adopt with conditions.

**Reasons:**
- **It targets this case.** The README's own "when to use something else" table sends "launching and following from the terminal, or notifying another system" to kharos, and Max is a supported plan.
- **Both destinations are built in.** A `slack` output posts to an incoming webhook. A `command` output runs your program with no shell and writes the event as one JSON line to its stdin (`src/outputs/index.ts:139`), which is the interface your on-call tool has.
- **The events match what you asked for.** The `needs_you` class covers questions, permission prompts and stalled sessions; the `terminal` class covers finished, failed and ended. Each output takes its own filter.
- **It stays on official surfaces.** It uses the `RemoteTrigger` tool and the stock `claude` binary, and stores no token. The Slack webhook is kept in the keychain and is stripped from the environment of any program it starts.

**Conditions and risks:**
- **Launch path:** only sessions started with `/kharos:run` are followed. I found no way to attach to one started with `claude --cloud` or on the web, so you would have to change how you launch.
- **Your machine does the watching:** following is a local process polling every 15–60 seconds. If the laptop sleeps or no follower is running, nothing is sent until it resumes; put `kharos health` in cron or launchd to catch that.
- **Slack delivery outside a hook:** the webhook option reaches hooks only, and detached follower processes defer Slack to "the next hook". Run one test session with Claude Code closed to confirm messages still arrive. `webhook_env` is the fallback, but that variable must then be set everywhere Claude Code runs.
- **Slack content:** one webhook means one channel. The team will see session titles, state, reason, pull request and session link, but not the question text.
- **On-call tool contract:** it must accept the `kharos.event.v1` shape (or sit behind a small wrapper), exit 0, and finish within `timeout_s` (10 seconds by default).
- **Repeats:** delivery is at least once, and waiting sessions are re-notified every 120 minutes (other warnings every 60). Dedupe on `id` and decide whether reminders should page again.
- **Noise:** `needs_you` also includes silent, looping, usage-limit and invisible notices. Name specific events in the filter if you only want "waiting on me".
- **Lost events:** an output that fails five times is set aside, and that shows only in `/kharos:list`. A broken on-call hook fails quietly.
- **Maturity:** this is version 0.4.0, marked "early development", from a single author and not affiliated with Anthropic. Versions 0.3 and 0.4 both removed commands and events, so pin the version and re-check your event filter on upgrade. It also parses undocumented log formats; a change there shows as `invisible` rather than a wrong state.
- **Overhead:** each read is a small Haiku call that spends plan usage. Each launch asks for two approvals unless the account is in auto mode, and leaves a disabled routine you delete by hand.
- **Scope:** it follows only your own login's sessions. Teammates would each need their own install.
- **What I checked:** I read the docs and the output and follower code. I did not run the tests or audit the whole codebase, and it installs hooks that run in every Claude Code session, so review it before installing.

**Better fit:** none. The alternatives the README names (Claude Projects, plain `claude --cloud`, `/schedule`) do not push events to Slack or to a program of yours. I only read this directory and did not compare against outside tools.
