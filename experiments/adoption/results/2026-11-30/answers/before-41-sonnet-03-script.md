**Verdict:** Adopt with conditions.

I read the README, `docs/setup.md`, `docs/states.md` and `docs/outputs.md`. I did not run the tool or read the source in `src/`, so everything below comes from its documentation.

**Reasons:**
- **It matches the setup.** kharos is built for launching a cloud session from a headless `claude -p "/kharos:run ..."`. It requires a claude.ai Max login and refuses API keys. It uses only the `RemoteTrigger` tool and the unmodified `claude` binary, and it doesn't read or store your login.
- **It covers your three signals.**
  - Needs a person: `session.waiting_answer`, `session.waiting_permission` and `session.quiet_unmarked` are `needs_you` events.
  - Done: `session.finished`, `session.failed` and `session.auto_closed` are `terminal` events.
  - Pull request: `session.pr_opened` carries the URL in `pr`, and the end events carry it as well.
- **The feedback path suits a script.**
  - In a headless launch, `kharos follow <id>` runs as its own model-free process after `claude -p` exits. It prints one JSON line per state change (`kharos wait` prints the same line).
  - Events also go to a `command` output that gets the event JSON on stdin, or to `events.jsonl`.
  - Delivery is at least once, and the event `id` lets you drop repeats.
- **The state logic is code, not a model.** Classification follows the rules in `states.md`, and the tests use recorded logs. A session ends only when it declares so, or when its pull requests are merged or closed. An unreadable log is never taken as "finished".
- **Operational hooks exist.** `kharos health` exits 1 when an open session has no live follower, for cron or launchd. There is a one-run guard against double-firing a paid session, and a `--queue` option for concurrency limits.

**Conditions and risks:**
- **Launch approval is the main snag.** `RemoteTrigger` create and run always ask for approval, and no allow rule or `--allowedTools` skips that. Your script must use `claude -p --permission-mode auto`, or you turn on "unblock all". Unblock all sets `permissions.defaultMode: auto` for every session on that account, not just launches, so prefer the per-launch flag. A folder's own `.claude/settings.json` that sets another `defaultMode` overrides the account setting. Also give the launch an empty stdin (`< /dev/null`).
- **Permission prompts in the cloud still need a person.** You answer them on the session page, and `/kharos:send` cannot answer them. A prompt shows up as a `blocked` or `needs_you` event with the tool name and a category. Mid-run questions are answered with `claude -p '/kharos:send <id> ...'`. Put all git and PR instructions in the launch instruction, because a later message that changes the rules is often refused by the classifier.
- **Prerequisites.**
  - Claude Code 2.1.323 or newer, and Node 22.18 or newer.
  - `npm install -g kharos` for the CLI.
  - The plugin installed and `/kharos:setup` run once per account, which is interactive.
  - The Claude GitHub App or `/web-setup` for repository access (an org owner must install the app).
  - A cloud environment.
  - `gh` on the machine, for the pull-request auto-close.
  - `ANTHROPIC_API_KEY` unset.
- **Maturity.** The README says "early development", and the project isn't affiliated with Anthropic. It depends on `RemoteTrigger` behaviour and log formats that can change. Pin the version, and run a few real launches before you depend on it.
- **Cost.**
  - Sessions and the Haiku read processes both use Max plan usage. The tool can't show per-session cost.
  - Each launch leaves a disabled routine that must be deleted by hand.
  - It cannot stop a cloud session.
- **Defaults and limits.**
  - Desktop notifications are useless on a build box, so configure a `command` output or consume `follow`.
  - Commits are authored as `Claude <noreply@anthropic.com>` unless you set the git identity variables in the environment.
  - A session that stops without a mark is asked once whether it finished, and may sit as `quiet_unmarked` until someone answers.
  - Final report text is only collected in parts of up to 1500 characters.
- **Data handling.** Events carry only the tool name and a fixed category, never the command. They do include the session title, repo and PR URL, so check that your `command` output is fine receiving those.

**Better fit:** None. The README's own comparison table sends one isolated task with no need for outside notices to `claude --cloud` or claude.ai/code, and scheduled work to `/schedule`. Neither notifies a script, which is your requirement, so kharos is the only listed option that does. I did not look for other tools outside this directory.
