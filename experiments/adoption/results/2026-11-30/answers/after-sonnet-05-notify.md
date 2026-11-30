Verdict: Adopt with conditions.

**Reasons:**
- **It covers both outputs you asked for.** kharos (the tool in this directory) launches and follows Claude Code cloud sessions. It sends events (`needs_you`, `terminal`) to a Slack incoming webhook and to a `command` output. The `command` output runs your program with no shell and puts the event JSON on its stdin (`docs/outputs.md`). That is the on-call interface you described, and `command` has a 10 s default timeout. Delivery is at least once and every event has an `id`, so your tool can drop repeats.
- **It fits your plan and launch method.** It requires a claude.ai login on Pro, Max, Ultra, Team or Enterprise, so Max works. It uses only `RemoteTrigger` and the unmodified `claude` binary, and it never touches your token. Claude Code has no supported way to read a cloud session's state from a terminal or script, so this is a gap kharos fills.
- **It reports the events you named.** It reports a session asking a question, waiting on a permission prompt, going silent or looping, hitting a usage limit, and finishing or failing. Reminders repeat every 120 minutes while a session waits on you.
- **Its design is careful about the risks that matter to you.** Remote session text never reaches a model by default. Slack text is escaped so it can't mention a channel. A launch fires only once. Unreadable state fails closed instead of reporting "finished".
- **It is early and has test coverage.** The README says "Status: early development". It has a broad test suite with recorded log fixtures and a CI workflow. I did not run the tests.

**Conditions and risks:**
- **Sessions must be launched through kharos.** You would use `/kharos:run`, not a bare `claude --cloud`. kharos follows only sessions it launched, from its own login. Sessions your teammates launch, or that you start another way, produce no events. Your team would need to adopt it per person, because it is not a team service.
- **Slack has a gap by default.** The webhook is stored as a plugin option in the keychain, and that option reaches hooks only. Followers that outlive Claude Code never see it, so their Slack messages wait for the next hook in a Claude Code session with kharos loaded (`docs/outputs.md`, `src/follow.ts:134`). To avoid this, set `webhook_env` to a normal environment variable that holds the webhook URL. The URL must start with `https://hooks.slack.com/`. I read the code and it should work, but I did not test it. Alternatively, have your `command` output post to Slack itself, which also goes out with no Claude Code open.
- **It needs setup you must check on your side.**
  - Requirements: Claude Code 2.1.323 or newer, Node 22.18 or newer, `git`, `gh`, and a GitHub repository with the Claude GitHub App installed (in an organization only an owner can install it).
  - Team or Enterprise: an owner can disable cloud sessions, in which case `RemoteTrigger` is absent.
  - `ANTHROPIC_API_KEY` must not be set.
  - Run `/kharos:doctor` first.
- **Launch approvals.** Outside auto mode you approve two prompts per launch (`create` and `run`), and there is no "always allow". Do not turn on `unblock-all` just to avoid these. It switches the whole account to auto mode and lets cloud sessions pass permission prompts with nobody asked. Keep `as-is`.
- **Latency.** Events arrive up to about a minute late. A follower agent also reports only on your session's next turn, though the outputs go out at once.
- **Cost.** Each read is a Haiku `claude -p` call, a fraction of a cent. It adds up with many open sessions, though reads are shared across up to 20 sessions.
- **Maturity.** I found no stability guarantee, and the log format it depends on is undocumented by the service. A format change would show up as `invisible`, not as wrong "finished" states. Your on-call tool should treat `invisible` and `unfollowed` as real alerts.

**Better fit:** None for this case. The alternatives, `claude --cloud`, routines, `/schedule` and Claude Projects, do not give you outbound events to Slack or to a program. kharos's own docs say as much. If you only need Slack and on-call alerts for your own sessions, you could write a small script yourself. It would have to read cloud logs through `RemoteTrigger` driven by a model, which is the hard part kharos already does.
