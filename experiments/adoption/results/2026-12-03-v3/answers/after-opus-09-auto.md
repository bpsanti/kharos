**Verdict: Adopt with conditions.**

I only read the docs and source layout here. I didn't install it, run its tests, or check its claims about Claude Code against a live setup.

**Reasons**

- **It does both things you asked for.** `/kharos:run` launches a cloud session from any Claude Code session, including a headless one. A script can launch with `claude -p '/kharos:run "..."' < /dev/null` (`docs/scripts.md:23`). A follower then reports when the session asks a question, stops at a permission prompt, or ends. It can report into your session, a desktop notification, a JSON-lines file, any command, or Slack. The README says Claude Code alone gives a terminal or script no supported way to read a cloud session's state (`README.md:20`, `:63-69`).
- **Your auto mode removes its main obstacle.** Each launch makes two `RemoteTrigger` calls, `create` and `run`. Outside auto mode, Claude Code asks you to approve both and has no "always allow" for them (`docs/setup.md:82-83`). In auto mode the classifier reviews them, so you don't need `--permission-mode auto` either (`docs/scripts.md:27`). The quickstart's timed runs were done on an account set up like yours (`README.md:104`).
- **Max is a supported plan,** and it uses your existing claude.ai login. It says it never reads or stores your tokens (`README.md:22-23`, `:89`).
- **It guards against paying twice.** It refuses a second `run` for the same launch. If an answer gets lost, it reads the routine's runs instead of firing again (`docs/launch.md:12-13`, `:25-31`). This matters when nobody is watching and each launch costs plan usage.

**Conditions and risks**

- **During setup, pick `as-is`, not the recommended `unblock-all`.** Your account is already in auto mode, so the only extra things unblock-all would turn on are the permission hook and the "unblock preset". That preset approves every permission prompt in your cloud sessions with no person asked (`docs/permissions.md:155`). You'd stop hearing about the prompts you want to hear about, and it would approve actions your organization's ask rules meant for a person to review. With `as-is`, a waiting prompt becomes a `waiting_permission` alert.
- **You answer permission prompts on the session page.** Neither kharos nor a script can answer them (`docs/scripts.md:63`). You can answer a session's questions with `kharos send`.
- **The classifier can still block a launch.** When that happens the launch stops and says why. Queued launches retry 3 times, 10 minutes apart, and then wait for you (`docs/launch.md:53-62`). A folder whose `.claude/settings.json` sets a different `defaultMode` overrides your account's auto mode, and launches from there will ask for approval again (`docs/setup.md:91`).
- **Requirements:**
  - Node 22.18 or newer
  - `gh`, logged in
  - the Claude GitHub App (or `/web-setup`) with access to each repository
  - a GitHub repository with at least one commit
  - `ANTHROPIC_API_KEY` unset
  - a one-time interactive `/kharos:setup` for each repository
- **Costs:** each launch uses plan usage. Following a session runs small headless Haiku calls, which the README puts at a fraction of a cent each (`docs/scripts.md:49`).
- **Cleanup:** you delete each launch's routine by hand. `/kharos:close` only prints the link (`README.md:218`).
- **Maturity:** it says it's in early development (`README.md:26`). It's a third-party plugin, not affiliated with Anthropic, and it parses log formats Anthropic hasn't documented. A platform change could make sessions show as `invisible` until kharos is updated. Since it's third-party code running with your `gh` login, review it or pin a version before trusting it with unattended runs.

**Better fit:** None for what you described. A routine with an API trigger can launch a session with nobody present, but it can't tell you when the session needs you. `/schedule` fits only recurring tasks, and Claude Projects fits only if you'll follow sessions on the web or your phone rather than from a script.
