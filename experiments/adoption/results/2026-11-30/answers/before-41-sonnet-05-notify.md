Verdict: adopt with conditions.

**Reasons**
- **It matches your requirements.** kharos is a Claude Code plugin that launches cloud sessions from the terminal, follows them, and sends events to outputs (`README.md`). It sends an event when a session needs you or ends. The states are `waiting_answer`, `waiting_permission`, `usage_limit`, `finished` and `failed`.
- **Your on-call tool is covered.** The `command` output runs a program with no shell and the event as JSON on stdin, with a 10 s default deadline (`docs/outputs.md:20`). That is the interface your tool takes. Config would look like `{ "type": "command", "argv": ["/path/to/oncall-tool"], "events": ["needs_you","terminal"] }`.
- **Slack is built in.** The `slack` output posts to an incoming webhook, and it escapes `<`, `>` and `&` so session text can't ping a channel (`src/outputs/index.ts:91`).
- **It runs on your plan.** It needs a claude.ai Pro, Max, Team or Enterprise login and Claude Code 2.1.323 or newer. It uses `RemoteTrigger` and the stock `claude` binary, and it doesn't touch your login.
- **Delivery is dependable.** It is at least once, with an event `id` for deduplication. Failed outputs are retried up to 5 times, and every event goes into a local journal (`events.jsonl`).

**Conditions and risks**
- **Slack timing.** By default the webhook is kept in the keychain as the plugin option `slack_webhook`, and that option reaches hooks only. Follower processes that outlive a hook, such as headless launches, get no plugin options (`src/follow.ts:134`, `src/outputs/env.ts`). A Slack message from there is deferred to the next hook, and that can be late if nobody is using Claude Code.
  - Fix: set `webhook_env` to your own variable, for example `SLACK_WEBHOOK_URL`, and export it where the followers start. `childEnv` only strips `CLAUDE_PLUGIN_OPTION_*`, so a custom variable should pass through. I read this in the code but didn't run it, so test it once.
- **Webhook URL.** It must start with `https://hooks.slack.com/`, and Claude Code must be allowed to reach that host.
- **On-call command.**
  - It must exit within its deadline (`timeout_s`).
  - It should handle repeats, because delivery is at least once.
  - It gets no plugin options in its environment, so give it its own credentials.
  - Filter to `needs_you` and `terminal` so it isn't paged on progress events.
- **Plan prerequisites.**
  - `ANTHROPIC_API_KEY` must be unset.
  - Node 22.18 or newer must be installed.
  - The Claude GitHub App or `/web-setup` must be set up for the repository.
  - A cloud environment must exist.
  - Your Team or Enterprise owner must not have disabled cloud sessions.
- **Machine must stay up.** The followers run on your machine. If it sleeps or the follower dies, alerts stop. `kharos health` exits 1 when an open session has no live follower; run it from cron or launchd. The Stop hook also restarts missing followers.
- **Per-launch approval and permissions.**
  - Every launch asks for your approval. Headless launches need `--permission-mode auto`, or "unblock all". Unblock all switches the whole account's sessions to auto mode and writes a hook to a side branch, so think hard before enabling it.
  - Permission prompts are not answered by the tool. You answer them on the session page, and the alert only carries the tool name and a category.
- **Maturity.** It is marked "early development" and is at version 0.4.0, from a single author and not affiliated with Anthropic. It has a large test suite, but pin the version and read the changelog before updating.
- **Cost.** Each follower read runs a small Haiku `claude -p` call, a fraction of a cent, and counts against your plan.
- **Other limits.** It cannot stop a session or delete its routine. Each launch leaves a disabled routine that you delete by hand.

**Better fit**
None for this exact combination. I only compared it against the alternatives the README itself lists. Those are `claude --cloud`, `/schedule`, and Claude Projects, which follow sessions on the web, desktop or phone. None of them pushes to your own Slack channel and on-call tool. If you only needed a ping to your own phone, Claude Projects would be simpler.
