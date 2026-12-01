**Verdict:** Adopt with conditions.

**Reasons:**
- **It matches your case.** The tool, kharos, is a Claude Code plugin that launches cloud sessions and follows them. It reports when a session asks something, waits on a permission prompt, or ends (`README.md`, `docs/outputs.md`). Your two needs, Slack and your on-call tool, are both built-in outputs.
- **Your on-call tool maps onto the `command` output.** It runs your program with no shell and the event as JSON on stdin, with a timeout of 10 s by default (`docs/outputs.md`). That is the interface your tool takes. You can filter by event class (`needs_you`, `terminal`), so only the events that need you reach on-call.
- **Slack is built in.** The `slack` output posts to an incoming webhook. It escapes `<`, `>` and `&`, so session text can't ping the channel.
- **Max plan is supported.** It needs a claude.ai login on Pro, Max, Team or Enterprise. It uses only `RemoteTrigger` and the stock `claude` binary, and it never touches your token.
- **It fills a real gap.** The README says Claude Code has no supported way to read a cloud session's state from a terminal or script (anthropics/claude-code#97450).
- **The design is careful.** It fires once per launch, never answers prompts by default, and treats session text as data. Delivery is at least once, with an event `id` for deduplication. The repo has fixtures and tests.

**Conditions and risks:**
- **The default Slack path has a gap.** The webhook is stored as a plugin option, and it reaches hooks only. Slack messages therefore go out only while a Claude Code session with kharos loaded is open. If you close your terminal, the on-call command, file and desktop notification still fire. The Slack message waits for the next hook.
  - Fix: set `webhook_env` to name an environment variable that holds the webhook URL. I found that option in `config.ts` and the schema. I did not check whether the follower process reads it outside a hook.
  - Test it by closing Claude Code mid-session and confirming Slack still posts.
- **The Slack webhook is yours alone.** kharos follows only sessions launched from its own login, so it is not a team service. Each teammate who launches needs their own install, config and webhook.
- **The on-call tool must handle repeats.** Delivery is at least once, so it needs to deduplicate on the event `id`. A session waiting on you re-sends its notice every `watch.remind_min`. Make sure that doesn't re-page.
- **Setup requirements.**
  - Claude Code 2.1.323 or newer.
  - Node 22.18 or newer.
  - `gh` logged in.
  - A GitHub repository with at least one commit.
  - The Claude GitHub App installed on the repository, which in an organization only an owner can do.
  - `ANTHROPIC_API_KEY` must not be set.
  - A Team or Enterprise owner can disable cloud sessions.
- **Launch approvals.** Outside auto mode, each launch asks you to approve `create` and `run`. "Unblock all" removes cloud permission prompts, but it puts every session of the account in auto mode. It also allows prompts with nobody asked. Start with the default `as-is`.
- **Small ongoing cost.** Follower reads run through a headless Haiku call, about a fraction of a cent each. Each launch spends plan usage.
- **It is early-stage and I haven't run it.** The README says "early development". I read the docs and source but did not run the tests or the plugin. Pilot it on a low-stakes repository first.

**Better fit:** None found in this directory. The README's own alternatives (Claude Projects, `claude --cloud`, `/schedule`) don't send events to Slack or to a stdin-JSON tool. One caveat: if you launch only from the web UI or claude.ai/code, kharos doesn't apply, because it follows only sessions it launched.
