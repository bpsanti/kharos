**Verdict: Adopt with conditions.** I read the README, `docs/scripts.md`, `docs/launch.md`, `docs/follow.md`, and `STRATEGY.md`. I did not install the tool or run it, so the behavior below comes from its docs.

**Reasons**

- It covers the exact gap your script has. The README says Claude Code's `claude --cloud` is refused under `-p`, and the routines HTTP trigger returns a link but no way to read the session. kharos adds the missing read side. `docs/scripts.md` shows a headless launch: `claude -p --permission-mode auto '/kharos:run "..."' < /dev/null`, then `kharos follow <id>` emits one JSON line per change and exits when the session ends.
- It reports the three things you asked for. Per the docs, the follower reports questions (`KHAROS-QUESTION`), permission prompts (with the tool name), and the end (`KHAROS-DONE`). `kharos result <id>` returns the final report, the branch, and the pull request URL. Outputs can also go to a JSON-lines file or a command, so your script does not have to poll.
- It is built to avoid double spend. Each launch gets its own disabled routine, and a second `run` is refused. The launch also records each step before the call that depends on it. This matters on a machine where a retry loop could otherwise start several paid sessions.
- It fits a Max plan. The requirements list Pro, Max, Team, and Enterprise logins. Setting `ANTHROPIC_API_KEY` on the build machine breaks the login, so it must not be set there.
- It keeps the person in charge. It never answers a session's question or a permission prompt on its own, and it never merges. That matches "learn when it needs a person."

**Conditions and risks**

- Unattended launches need auto mode. `claude -p` needs `--permission-mode auto` (or the account set to auto mode) so the classifier approves the `run`. Its docs say that when the classifier refuses a launch in a headless session outside auto mode, no hook sees the refusal. The launch then stops until a person runs `--resume` or `--rearm`. Your script must treat that state as "needs a person," not as a failure to retry. Check that auto mode is available on your Max account before relying on it.
- Interactive setup is required once. `/kharos:setup` asks questions, so someone must run it interactively on the build machine (or the account) first. After that, the script is non-interactive.
- Install and versions. You need Claude Code 2.1.323 or newer, Node 22.18 or newer, `gh` logged in, the GitHub App or `/web-setup` for the repository, and a cloud environment. The plugin install (`claude plugin install kharos@kharos`) is also needed on that machine. Verify each on the build machine. I did not.
- Followers must survive. In a headless run, the follower is a detached `kharos follow` process, and it has to outlive `claude -p`. If the build machine reboots or the process dies, nothing reports. Run `kharos health` from cron or launchd and alert on exit 1.
- Reads cost plan usage. Each `follow` or `wait` read is a small headless Haiku call. The docs say a fraction of a cent each, but on a Max plan that still counts against your usage, so set `watch.remind_min` and the poll cadence with that in mind.
- Keep rule changes out of `kharos send`. Its docs say that a mid-run message changing a launch rule (for example, asking for a push) is often refused by the classifier. Put "push the branch and open a pull request" in the launch instruction itself.
- Do not enable unblock all. It turns on auto mode for every session of the account and lets permission prompts in cloud sessions pass with no person. That defeats the point of your script learning when a person is needed.
- Early development. The README says "Status: early development," and log formats are isolated behind fixtures. The script must handle the `invisible` state, which means a read failed, and must never treat it as `finished`.
- One login per machine. kharos follows only sessions from the `claude` login of its `CLAUDE_CONFIG_DIR`. If the build machine serves more than one account, it needs one kharos home per account.

**Better fit**

None for this case. The alternatives don't cover it on a Max plan. `claude --cloud` is refused under `-p`. A routine's HTTP trigger can start a session but gives no read-back, and `/schedule` is for recurring work. Polling GitHub for the pull request would only cover the PR, not questions or permission prompts. If kharos's conditions can't be met (no auto mode on the account, or no reliable place to run the followers), the fallback is the routine trigger plus a GitHub check, accepting that the script won't hear about questions.
