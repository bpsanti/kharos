**Verdict:** Adopt with conditions.

**Reasons**

- The tool is `kharos`, a Claude Code plugin with an npm CLI. It launches a cloud session, follows it, and emits events. Its launch path is `claude -p --permission-mode auto '/kharos:run "..."' < /dev/null`, which is the shape your script already uses, so the change is small. It also runs on the same Max login, which its requirements accept (Pro, Max, Ultra, Team or Enterprise).
- Your three needs map to documented events. "Needs a person" is `needs_you` class events (`session.waiting_answer`, `session.waiting_permission`, `session.quiet_unmarked`, `session.turn_error`). "Done" is `session.finished` or `session.failed`, with a summary. "Which PR" is `session.pr_opened`, which carries the URL once per pull request.
- The script can consume these directly: `kharos follow <id>` prints one JSON line per change and exits 0 when the session ends. Outputs can also run a command. The docs in `docs/scripts.md` are written for this use.
- The event model is conservative in the way a build machine needs. A session ends only on a declaration, never on silence. Remote text is data, and events carry fixed reasons rather than the session's text.
- Its one-fire guard matters for a script that spends plan usage. Each launch is recorded before the paid `run`, and a second `run` is refused.
- The README says a Claude Code session has only the `RemoteTrigger` tool. So a plain `claude -p` cannot launch a cloud session by itself, and something like kharos is needed for this path.

I read the README, `STRATEGY.md`, and the docs for launch, states, scripts, and permissions. I did not install the tool or run a launch, so the claims below come from the docs, not from a test here.

**Conditions and risks**

Conditions for it to work here:

- The build machine has Node 22.18 or newer, `git`, and `gh` logged in. `claude --version` must be 2.1.323 or newer.
- `ANTHROPIC_API_KEY` is unset in the script's environment. If it is set, it takes precedence over the Max login and the launch fails.
- The plugin is installed and `/kharos:setup` is run once, under the same `CLAUDE_CONFIG_DIR` the script uses. The repo needs the Claude GitHub App and a cloud environment.
- Auto mode is available for the account. `--permission-mode auto` is required for an unattended launch. `--queue` is refused if the organization disabled auto mode.
- Pin the version (`npm install -g kharos@<version>`). The project says "early development".
- Run `kharos follow --detach` or a cron `kharos health` check. Follows run as separate processes, and a follower that stops leaves the session unwatched.

Risks:

- **Permission prompts cannot be answered by the script.** In the default `as-is` mode a session that hits a prompt waits, and the script gets a `needs_you` event. A person must answer on the session page. Do not enable `unblock-all` on the build machine without a separate review, because it changes account-wide settings.
- **Stalls with nobody present.** If the classifier refuses the `run`, or the answer to `run` is lost, the launch waits for a person to re-arm it. The script must have a timeout and an alert path.
- **Duplicate launches.** Retrying the script blindly can start a second paid session. Record the session id before any retry, and use `kharos` resume instead of re-running the script.
- **Usage spend.** Each launch and each follower read uses plan usage (the reads are small Haiku calls). A `usage_limit` state can stop a session.
- **Mid-run messages.** Messages sent with `kharos send` that change a launch's rules (for example, to push a branch) are often refused by the classifier. Put every git and GitHub step in the launch instruction, including "open a pull request".
- **Org policy.** If the organization turns off cloud sessions, `RemoteTrigger` disappears and launches fail.
- **Field names.** Check the exact JSON fields against one real event before parsing them in the script. The docs describe `pr`, `summary`, and `pr_opened` fields, but I have not seen real output.

**Better fit**

None for the full requirement. For a task that needs no notifications, `claude --cloud "<task>"` is the official option, and the README names it for that case. You need notifications and the PR number, so kharos fits better. If the script only needs the PR at the end, polling `gh` for the branch would be simpler, but that does not tell you when a person is needed.
