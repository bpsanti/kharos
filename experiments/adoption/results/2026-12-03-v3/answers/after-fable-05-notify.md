**Verdict:** adopt with conditions.

I read the README, strategy, follow/outputs/states docs and the output delivery code (`src/outputs/index.ts`); I did not install it or run its tests.

**Reasons:**
- **Both destinations are built in.** A `slack` output posts to an incoming webhook, and a `command` output runs your program with no shell and the event as one JSON object on stdin, which is the interface your on-call tool has.
- **The event filter matches what you asked for.** `"events": ["needs_you", "terminal"]` covers questions, permission prompts, stalls and ends.
- **Max plan is supported.** It needs a claude.ai login, with `ANTHROPIC_API_KEY` unset.
- **Secrets are handled sensibly.** The webhook URL stays out of the config file, your on-call tool's environment is stripped of plugin options, and Slack text is escaped so session text cannot ping a channel.
- **It only uses official surfaces.** It works through the `RemoteTrigger` tool and the unmodified `claude` binary, and stores no tokens.

**Conditions and risks:**
- **Launch through kharos.** I found no way to attach to a session started with `claude --cloud` or on the web; you would have to launch with `/kharos:run`.
- **Your machine does the watching.** Followers run locally and poll every 15–60 seconds. If the laptop is asleep or off, nothing reaches Slack or on-call until it wakes, which is a real gap for an on-call path.
- **Slack needs a config change to be reliable.** With the default keychain option, Slack messages only go out from a hook of an open Claude Code session. Set `webhook_env` to an environment variable of your own so detached followers can post too.
- **Your on-call tool must meet a contract:**
  - It must exit 0 within 10 seconds (`timeout_s` is configurable).
  - It must dedupe on the event `id`, because delivery is at least once.
  - After five failed tries the event is set aside and only shown in `/kharos:list`.
- **Expect repeats and a broad "needs you".** Waiting notices repeat every 120 minutes and others every 60. `needs_you` also includes silent, looping, usage-limit and invisible sessions. Filter by event name if on-call should only page for some of them.
- **"Finished" depends on the session declaring it.** An end is only reported when the session writes a `KHAROS-DONE` mark, its pull requests close, or the platform archives it. A session that just stops shows up as "waiting on you" instead.
- **Choose `as-is` at setup, not the recommended `unblock-all`.** `unblock-all` puts every session of your account in auto mode and auto-allows prompts in cloud sessions. With `as-is`, each launch needs two approvals from you.
- **It is for one person, not a team.** It only follows sessions with the login that launched them. Teammates see the Slack messages, but only your sessions.
- **Maturity is low.** It is version 0.5.0, marked "early development", from a single author and not affiliated with Anthropic. It parses log formats the service does not document; a format change shows up as `invisible` rather than a false "finished".
- **Running costs and leftovers.** Each read is a small Haiku call on your plan usage. Each launch leaves a routine you must delete by hand.
- **Prerequisites.** Claude Code 2.1.323 or newer, Node 22.18 or newer, `git` and `gh`, and a GitHub repository the Claude app can reach.

**Better fit:** none that I can name. The README's own "use something else" table points to kharos for notifying another system. Its claim that Claude Code alone cannot read cloud session state from a terminal is the author's, dated to Claude Code 2.1.332; check that against your current version before committing.
