**Verdict:** Adopt with conditions.

**Reasons:**
- **It matches the gap you describe.** Per its README and docs/scripts.md, `claude --cloud` is refused under `-p`, and a routine's HTTP trigger returns a session link with no way to read the session. Claude Code has no supported way to read a cloud session from a script (the README cites anthropics/claude-code#97450). kharos covers launching, following and reading.
- **It runs inside your existing `claude -p` setup.** The launch is `claude -p --permission-mode auto '/kharos:run "..."' < /dev/null`. It uses the `claude` binary and the claude.ai login, so your Max plan works. It never reads or stores your token, and it needs no API key. An API key would break it, since `ANTHROPIC_API_KEY` must be unset.
- **The follower is built for headless use.** In a headless run it starts `kharos follow <id>` as a detached process that outlives `claude -p`. It prints one JSON line per change and exits 0 when the session ends or is closed. It exits 1 if reads keep failing. `kharos wait <id> --since <key>` gives you one change at a time instead.
- **It covers the three signals you asked for** (docs/states.md):
  - **Needs a person.** The states `waiting_answer`, `waiting_permission`, `quiet_unmarked` and `turn_error` come with `class: needs_you`. They repeat every 120 minutes while they last.
  - **Done.** `session.finished`, `session.failed`, `session.ended_unmarked` and `session.auto_closed` are `terminal`. A session ends only when it declares so, when it is closed, when its PRs are merged or closed, or when the platform archives it.
  - **PR.** `session.pr_opened` carries the URL in `pr`. The finished event and `kharos result <id>` also give the PR and branch.
- **The classification is deterministic.** It is rule-based code (`src/classify.ts`), tested on recorded logs, not a model's guess. Each read is a small Haiku call costing a fraction of a cent.

**Conditions and risks:**
- **Interactive setup comes first.** `/kharos:setup` has to run once per Claude account and repository, with a person at the keyboard. That person has to connect GitHub, install the Claude GitHub App (an org owner must do this for an org repo), and create or pick a cloud environment on claude.ai/code. The build machine's `CLAUDE_CONFIG_DIR` must be the account you set up.
- **Machine requirements.** It needs Claude Code 2.1.323 or newer and Node 22.18 or newer. It also needs `gh` logged in (launches work without it, with fewer checks) and a GitHub repo with at least one commit. Install the plugin and `npm install -g kharos` on that machine.
- **Launch approval.**
  - **What can block it.** Claude Code's classifier reviews each launch in auto mode, and it can block one. Your script must handle a launch that stops with an explanation and no session id.
  - **What I couldn't confirm.** I didn't confirm that auto mode is available on your plan or organization. If it isn't, `RemoteTrigger` prompts for approval on every launch, and that can't be made durable.
  - **Account-wide option.** The alternative is the account-wide `unblock-all` mode. It puts every session of that account in auto mode and lets cloud prompts through without asking anyone. I would not use it on a shared Max login without thinking about that.
- **Permission prompts can't be answered by the script.** They are answered on the session page, so a person is always needed for that case. Your script can only be told about it. A question can be answered with `claude -p '/kharos:send <id> <answer>'`.
- **Delivery is at least once.** Deduplicate on the event `id`. Alerts can be a minute late, and a Slack output sent from a headless run may be delayed.
- **Reliability depends on the follower process.** If it dies, `kharos health` (exit 1) from cron reports it. A new follower starts at the next turn end of any Claude Code session that has kharos loaded.
- **Plan usage.** Each launch and each read spends Max plan usage. `watch.max_open` (default 10) is kharos's own cap, not a platform limit.
- **The project is young.** The README says "Status: early development" and its timed runs are limited. Pin a version and run `kharos doctor` or `/kharos:doctor` as a pre-flight check. Test your exact script path end to end before relying on it.
- **Public repo caveat.** A PR a cloud session opens can publish the session link in its body.

**Better fit:** None. For this case the alternatives each miss a requirement:
- `claude --cloud` is refused under `-p`.
- A routine's HTTP trigger returns a link but can't be read back.
- Claude Projects and `/schedule` are interactive or scheduled tools, not something a script can wait on.

kharos is the only option in this directory that provides the script-readable signals you need.
