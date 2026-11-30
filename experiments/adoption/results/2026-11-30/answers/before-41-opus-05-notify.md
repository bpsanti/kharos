**Verdict: adopt with conditions.**

**Reasons**

- **It does both things you asked for.** kharos has a built-in `slack` output that posts to an incoming webhook (`docs/outputs.md:19`). It also has a `command` output that "runs the program with no shell, the event as JSON on stdin" (`docs/outputs.md:20`). That second one matches your on-call tool's interface exactly, so you don't need an adapter.
- **It sends on the events you care about.** You can filter each output to `needs_you` (a question, a permission prompt, a session stuck or quiet) and `terminal` (finished, failed, ended). The documented example uses the same filters.
- **Your plan and setup are supported.** It needs a claude.ai login on Pro, Max, Team or Enterprise, and you launch from Claude Code. API keys, Bedrock and Vertex are not supported, and that doesn't affect you.
- **Your own README points to it for your case.** It recommends kharos for "notifying another system" (`README.md:30`).
- **The delivery design is sensible.** Delivery is at least once, and each event has an `id` so a receiver can drop repeats. A failed output is retried up to 5 times. Slack text is escaped so a session can't ping `@channel`. The webhook URL is stored in the keychain, not in the config file. The tool never touches your claude.ai token.

**Conditions and risks**

1. **You must launch through `/kharos:run`.** kharos only follows sessions it launched itself, through its own routine. Sessions you start with `claude --cloud`, `&`, or claude.ai/code are invisible to it. That's a change to how you work.
2. **Slack messages only go out from inside Claude Code hooks.** The webhook option "reaches hooks only" (`docs/outputs.md:38`, `src/outputs/index.ts:99`). A background follower that sees a change leaves the Slack message waiting for the next hook. If Claude Code isn't running, or you launched headless and walked away, Slack can be delayed indefinitely. The `command` output doesn't have this limit.
   - **Workaround:** set `webhook_env` to a variable you export to the follower processes yourself.
   - **Or:** have your on-call tool post to Slack too, and drop the built-in Slack output.
3. **Your on-call tool has to tolerate a few things:**
   - Duplicate events: deduplicate by `id`.
   - A 10 s deadline by default (`timeout_s`).
   - No shell and none of the plugin's environment variables, so give an absolute path in `argv`.
   - Reminders every `watch.remind_min` (120 min) while a session waits on you.
   - Check the event format in `docs/states.md` before wiring it to paging.
4. **It posts to a shared channel.** Each message carries the session title, state, reason, PR and link, so make sure session titles are fine for the team to see. The tool is built for one person and one login ("not a team service"). Teammates won't get their own sessions covered unless they each install it.
5. **Smaller things:**
   - Each launch asks for your approval, unless you turn on auto mode or "unblock all". Unblock all puts every session on the account into auto mode; that's opt-in and a bigger decision than it looks.
   - Following a session costs a little: periodic Haiku reads at a fraction of a cent each, on your plan usage.
   - Each launch leaves a disabled routine that you delete by hand.
   - The project calls itself "early development" and depends on log formats the service doesn't document.
   - I read the docs and the output code, but I didn't run the tests or try a launch.

**Better fit: none.** I don't know of another official way to send a cloud session's "needs you" or "done" status to Slack and a stdin-JSON command. If you stay with `claude --cloud` or claude.ai/code and accept no outside alerts, you don't need kharos. But that doesn't give you what you asked for.
