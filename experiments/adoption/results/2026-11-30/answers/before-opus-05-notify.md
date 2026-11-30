**Verdict:** Adopt with conditions.

**Reasons:**
- **It does both things you asked for.** The tool is kharos, a Claude Code plugin. It has a `slack` output that posts to an incoming webhook, and a `command` output that "runs the program with no shell, the event as JSON on stdin, and a deadline" (`docs/outputs.md:19-20`). The second one matches your on-call tool's input as it is, so nothing in kharos needs changing.
- **It works with your plan.** The requirements list Max (`README.md:47`), and it uses only Claude Code's own features plus your local `git`/`gh`. It doesn't store or pass on your login token.
- **"Needs me" and "finishes" map onto its event classes.** Questions, permission prompts and sessions that stopped without saying they're done are `needs_you` events. Endings are `terminal` events (`session.finished`, `failed`, `ended_unmarked`, `auto_closed`). Each output can filter on these.
- **Its own docs name your case.** They recommend it for "launching and following from the terminal, or notifying another system" (`README.md:39`).

**Conditions and risks:**
- **You'd have to launch through kharos.** It only follows sessions it started itself with `/kharos:run`, from your own login (`STRATEGY.md:75`). Sessions you start with `claude --cloud`, on claude.ai/code, or that a teammate starts won't produce any events. If you want to keep launching the way you do now, it doesn't fit.
- **Your on-call tool has to accept its event format.** The JSON on stdin is kharos's own `kharos.event.v1` format (`docs/states.md:236`). Your tool must also:
  - finish within the timeout (10 s by default, `timeout_s` changes it);
  - drop repeats by the event `id`, because delivery is "at least once";
  - live with the retry limit: after 5 failed tries an event is set aside, and only `/kharos:list` says so, so your on-call tool would never hear about it.
- **Choose which events reach on-call.** `needs_you` also covers silent, looping, usage-limit and similar warnings, and they repeat on a timer. For on-call, list event names such as `waiting_answer`, `waiting_permission`, `quiet_unmarked`, `turn_error` and the terminal ones, rather than whole classes.
- **Slack setup:**
  - The webhook URL goes in the plugin's `slack_webhook` option, which is kept in your keychain, not in a config file.
  - Slack messages are only sent from kharos's hooks, so they can lag behind the `command` output.
  - Any teammate can then post with that webhook through your machine, so treat it like a credential.
- **Alerts arrive late, and can stop.**
  - A change shows up up to about a minute after it happens.
  - If you close Claude Code, its followers stop. A replacement only starts at the end of your next turn in some Claude Code session, or when you run `kharos follow <id> --detach`.
  - For on-call, schedule `kharos health` with cron or launchd. It exits with 1 when an open session has no follower.
- **Checking sessions uses your plan.** Each check is a small Haiku `claude -p` call, every 15–60 s per session. Each one costs little, but it adds up against your Max limits.
- **You still answer permission prompts yourself.** By default the alert gives you the tool name and a link, and you answer on the session page.
- **It's young.** It's version 0.4.0 and the README says "Status: early development." I read the docs, hooks and package manifest, but not the source code. It has no runtime dependencies, which helps if you want to check it before installing.

**Better fit:** None for launching from the terminal and fanning events out to both Slack and a stdin-JSON tool. The one exception: if you need alerts for sessions started outside kharos (on the web, by `claude --cloud`, or by teammates), kharos can't see them, and you'd need something else.
