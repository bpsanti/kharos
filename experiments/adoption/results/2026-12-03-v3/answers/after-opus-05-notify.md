**Verdict: adopt with conditions.**

**Reasons**

- **It has both outputs you want.** `docs/outputs.md` has a `slack` output (posts title, state, reason, PR and link to an incoming webhook) and a `command` output. The `command` output runs your program without a shell, passes the event as JSON on stdin, and has a deadline (10 s by default). That matches how your on-call tool takes input, so kharos itself needs no changes.
- **The events match your two triggers.** Outputs filter by class: `needs_you` covers a question, a permission prompt, stuck or silent sessions, and lost follow-up. `terminal` covers finished, failed and auto-closed. Setting `"events": ["needs_you", "terminal"]` on both outputs gives you "needs me or finishes".
- **Your plan and setup qualify.** Max is a supported plan, and kharos uses only your `claude` login and official surfaces (`RemoteTrigger`, `git`, `gh`). It doesn't store your Claude or GitHub tokens. The only secret it reads is the Slack webhook, which it keeps in the keychain.
- **Nothing native does this today.** The README points to anthropics/claude-code#97450: Claude Code has no supported way for a terminal or script to read a cloud session's state. Some polling layer has to exist to get these events out at all.

**Conditions and risks**

- **You have to launch through kharos.** It only follows sessions it started (`/kharos:run`, or asking Claude in plain words). It works by injecting `KHAROS-QUESTION`/`KHAROS-DONE` markers and keeping its own registry. I found nothing in the docs about attaching to sessions started with `claude --cloud` or on claude.ai/code, so those would trigger no alerts. Changing how you launch is the main cost of adopting it.
- **Slack has a gap.** With the default `slack_webhook` option, the Slack message only goes out from a hook inside a running Claude Code session with kharos loaded. When no Claude Code is open, the follower process still runs your `command` output, but Slack waits for the next hook. If Slack must arrive when your laptop's Claude Code is closed, use `webhook_env` with the variable exported where the follower runs, and test that case. Or have your on-call tool post to Slack itself.
- **Your machine has to stay up.** Following runs locally: Haiku `claude -p` reads every 15–60 s, so alerts arrive up to about a minute late. If the machine sleeps or goes offline, nothing gets reported. Run `kharos health` from cron or launchd, which exits 1 when an open session has nobody following it.
- **Your on-call tool must handle repeats.** Delivery is at least once and retries up to 5 times, so drop duplicates by the event `id`. A tool that takes longer than `timeout_s` counts as a failed try.
- **Waiting sessions re-alert.** A session that's waiting on you sends its alert again every `remind_min` (120 min by default). That's good for on-call, but your tool shouldn't open a new incident each time.
- **It's early software.** The README says "Status: early development", from a single author's marketplace (`bpsanti/kharos`), and it isn't affiliated with Anthropic. Pin a version and review updates before installing them.
- **Leave unblock-all off unless you mean it.** Setup recommends `unblock-all`, which starts every session on your account in auto mode and auto-allows prompts in cloud sessions. That also removes most of your "needs me" events. Choose `as-is` if you want to be paged for permission prompts.
- **Expect approval prompts outside auto mode.** Each launch asks twice (`create` and `run`), with no "always allow".
- **Plan usage goes up slightly.** Follower reads are small Haiku calls (a fraction of a cent each, shared across sessions), and they count against your plan alongside the sessions themselves.

**Better fit:** none. Nothing else here reads cloud session state out to Slack and a local stdin-based tool. Adopt it if you're willing to launch every session through kharos. If you need alerts for sessions you start any other way, it won't give you that.
