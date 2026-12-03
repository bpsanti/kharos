Verdict: adopt with conditions.

**Reasons**
- **It covers both outputs you asked for.** The tool is kharos, a Claude Code plugin that launches and follows cloud sessions. `docs/outputs.md` lists a `slack` output and a `command` output. The `command` output runs your program with no shell and gives it the event as JSON on stdin, which is how your on-call tool takes input. `docs/states.md:236` documents the JSON, with a `kharos.event.v1` schema and a stable `id`.
- **It fires on the events you named.** Each output has an `events` filter. `needs_you` covers a question or a permission prompt, and `terminal` covers finished or failed. Something like `["needs_you","terminal"]` matches "needs me or finishes".
- **It suits your setup.** It needs a claude.ai login on Pro, Max, Ultra, Team or Enterprise, so Max qualifies. It works only through official surfaces: the built-in `RemoteTrigger` tool, the `claude` binary, and your own `git` and `gh`. It says it never reads or relays your Claude or GitHub tokens.
- **It does what plain Claude Code can't.** The README cites anthropics/claude-code#97450: there is no supported way to read a cloud session's state from a terminal or script. Without kharos you would have to build that follower yourself.
- **Delivery is dependable.** Delivery is at least once, with up to 5 retries, and the `id` lets your tool drop repeats. Your on-call tool must therefore be idempotent.

**Conditions and risks**
- **Slack delivery depends on how you set the webhook.**
  - With the default `slack_webhook` plugin option, Slack messages go out only from inside a live Claude Code session with kharos loaded (`outputs.md:39-40`). If you close the terminal, the follower still sends desktop notifications, file lines and the command, but the Slack message waits.
  - Set `webhook_env` to an environment variable instead. The docs don't say outright that this works outside a hook. They only say the follower process sends the other outputs. Test it by closing Claude Code and checking whether Slack still gets the message.
  - The webhook is a secret that kharos reads. Use a channel-specific incoming webhook.
- **Your tool must read the event from stdin quickly.** The command has a 10-second deadline by default (`timeout_s`). It receives no `CLAUDE_PLUGIN_OPTION_*` variables, so it needs its own credentials. If it can't take the JSON as-is, put a small wrapper in front of it.
- **Launch approvals.**
  - Outside auto mode, each launch asks you to approve two `RemoteTrigger` calls (`create` and `run`), with no "always allow".
  - The "unblock all" mode avoids this. It puts every session on the account into auto mode and allows permission prompts inside cloud sessions without asking anyone. That's a large trade-off, so choose `as-is` unless you accept it.
  - Under `as-is`, a session that waits on a permission prompt is reported to Slack and your tool, but you answer it on the session page.
- **Maturity.** The README says "early development" and it is a third-party project, not Anthropic's. Check the pinned version and read `cloud/*.mjs` and `hooks/hooks.json` before installing. Hooks run on your machine and some code goes onto launch branches.
- **Other requirements.** You need Node 22.18 or newer, `gh` logged in, a GitHub repository with the Claude GitHub App or `/web-setup` access, and `ANTHROPIC_API_KEY` unset. Launches spend plan usage, and the default cap is 10 open sessions.
- **Public repositories.** The pull request a session opens can publish the session link on a public repository (see its "commit identity" docs).

**Better fit**
None that I found. Of the alternatives the README names, Claude Projects and scheduled tasks don't cover this case. I haven't evaluated anything outside this directory. If you only need a Slack ping and have no on-call integration, a webhook plus a polling script would be simpler, but it can't read cloud session state, which is the gap kharos fills.
