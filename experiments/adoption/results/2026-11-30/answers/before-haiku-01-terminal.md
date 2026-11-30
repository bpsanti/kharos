**Verdict: adopt with conditions.**

**Reasons**

- It covers the core of what you asked for. `/kharos:run` launches a cloud session from your terminal, and a background follower reports back into the same Claude Code session when the session asks a question, waits on a permission prompt, or ends. `/kharos:result <id>` then shows the final report and how to bring the work here (`git fetch` or `claude --teleport`). (`README.md`, `docs/follow.md`)
- It names Max as a supported plan (`README.md`, Requirements), so your plan qualifies.
- It fits your workflow of many tasks in one terminal. Launches are created disabled and fired once, and nothing retries or relaunches by itself, so a launch spends plan usage only when you ask for it. (`STRATEGY.md`, "One fire, by a person")
- It is built only on official surfaces: `RemoteTrigger`, the `claude` binary, your own `gh`. It never touches your login token. (`README.md`)
- The one gap is that it is early development (`README.md`, "Status: early development"), and I have not run it here, so the claims below come from its docs, not from a test on your setup.

**Conditions and risks**

- **Notices may wait for your next turn.** The docs say a change reaches you "up to about a minute after it happens … and then only when your session takes its next turn" (`docs/follow.md`, Limits). If you are idle at the prompt, a "session finished" may not appear until you type something. Test this before relying on it.
- **Permission prompts are alert-only by default.** You are told which tool is waiting and get a link. You answer on the session page, not in the terminal. Unblock all can answer them for you, but see the next point.
- **Avoid unblock all on a daily-driver account.** It sets every session of the account to auto mode, not only kharos launches (`docs/permissions.md`, Unblock all, part 3). Use the default `as-is` mode.
- **Expect approval prompts on launch.** Each launch asks you to approve `RemoteTrigger` create and run, and the first `kharos wait` asks too, unless auto mode is on (`docs/setup.md`, Launch approval). Approve them for the session.
- **Followers need the terminal session.** Closing Claude Code stops its follower agents. Restarting it, or running `kharos follow <id> --detach`, resumes following (`docs/follow.md`, "When the local session closes"). Long-running work you leave overnight will not be followed unless you do one of those.
- **Reads go through a model call.** Each read is a small Haiku call through `claude -p`. The docs say a read costs "a fraction of a cent", but polling runs for as long as a session is open, so watch usage on a busy day.
- **Prerequisites:** Claude Code 2.1.323+, Node 22.18+, `gh` logged in, the Claude GitHub App or `/web-setup` for repository access, and a cloud environment. The environment must be created by hand on claude.ai/code (`docs/setup.md`).
- **Cloud work does not land in your checkout.** Results come back as a branch or pull request.
- **Log formats may change.** The docs say changes in undocumented formats show as `invisible`, not as `finished`. Check the state before trusting a silent session.

**Better fit**

None for this case. Claude Projects, `claude --cloud`, and `/schedule` do not launch and follow from the terminal, so they do not meet your requirement. Use kharos, and start with one small task to confirm that a question, a prompt and a finish each reach your session.
