Verdict: adopt with conditions.

**Reasons:**
- **It covers both of your needs.** kharos is a Claude Code plugin plus a `kharos` CLI. It launches cloud sessions from a Claude request or a script, and it reports when a session asks something, waits on a permission prompt, or ends. Claude Code alone has no supported way to read a cloud session's state from a terminal or script (README, "What kharos adds").
- **Your auto mode account already meets its launch-approval requirement.** The README says each launch makes two `RemoteTrigger` calls, `create` and `run`. Claude Code asks about each, and there is no "always allow". In auto mode the classifier reviews them instead of a person (docs/setup.md, "Launch approval"). The authors report a headless launch approved this way.
  - Ask Claude in plain words, and say in the request that it may launch a session. The guide only lets Claude launch when your instructions explicitly authorize it.
  - From a script, run `claude -p --permission-mode auto '/kharos:run "…"' < /dev/null`. The flag isn't needed for you, since the account is already in auto mode (docs/scripts.md).
- **It gives you several ways to learn a session needs you.** The follower reports in your Claude session. Outputs include a desktop notification, a JSON-lines file, an arbitrary command, or Slack. For scripts there are `kharos follow`, `kharos wait` and `kharos health`.
- **It uses official surfaces only.** It calls `RemoteTrigger`, the stock `claude` binary, and your `git` and `gh`. It says it never reads or stores your Claude or GitHub tokens. The one secret it reads is the optional Slack webhook URL.

**Conditions and risks:**
- **Setup prerequisites.** You need Claude Code 2.1.323 or newer, Node 22.18 or newer, and `gh` logged in. You also need a GitHub repository with at least one commit, and the Claude GitHub App or `/web-setup` for repository access. `ANTHROPIC_API_KEY` must not be set. Setup takes one interactive pass per account and repository.
- **The classifier can still block a launch.** Auto mode is not a guarantee. A blocked launch stops and says why, so a script needs to handle that failure.
- **A folder's own settings can override your account default.** If a repository's `.claude/settings.json` or `.claude/settings.local.json` sets a different `permissions.defaultMode`, launches from that folder ask again. Check this in any folder you launch from.
- **Permission prompts inside cloud sessions are a separate matter from launch approval.** Your auto mode doesn't remove them.
  - Prompts still come from organization managed ask rules, repository ask rules, repeated classifier blocks, and `AskUserQuestion`. kharos only alerts you, and you answer on the session page. It never answers a prompt itself, so an unattended session can stall until you respond.
  - Its "unblock all" option makes a hook allow every prompt in cloud sessions with no person asked, including broad shell commands. That is a real loosening, so I'd decline it unless you trust the repository and task. It also sets auto mode for the account, which you already have, so you gain nothing on that part. Choose `as-is` in setup. Its docs say `as-is` changes nothing and just alerts you.
- **Each launch spends plan usage.** Concurrency is capped by `watch.max_open`, default 10. Queued launches fire unattended through a headless auto-mode Claude, and it retries a failed fire up to 3 times.
- **Maturity.** The README says "early development" and the project is not affiliated with Anthropic. It depends on undocumented behaviour, such as the `RemoteTrigger` tool and how the run log is read. A Claude Code update could break it. Pin a version and run `/kharos:doctor` after updates.
- **Cost and visibility details.**
  - Follower reads go through a small headless Haiku call, a fraction of a cent each.
  - Slack with the default webhook option only sends from inside a Claude Code session, so a pure script wanting alerts should use a desktop notification, a file, or a command.
- **I didn't run it or the tests.** The verdict rests on the documentation and the project's own reported tests, not on my execution.

**Better fit:** None for this case. The README's alternatives are Claude Projects for related tasks with shared context, and `/schedule` for recurring tasks. Neither gives you launching from a script plus alerts to your terminal. Plain `claude --cloud` only works in an interactive terminal and can't read session state back.
