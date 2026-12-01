**Verdict: adopt with conditions.**

**Reasons**
- Your account already runs sessions in auto mode, which is the condition kharos is built around. Per `docs/setup.md#launch-approval`, the classifier then approves each launch's `RemoteTrigger` create and run, so a script can launch with nobody at the keyboard. Without auto mode, every launch would need two approvals and there is no "always allow".
- You need two things, and kharos covers both: launching from a script (`claude -p --permission-mode auto '/kharos:run "..."'`, per `docs/scripts.md#launch`) and knowing when a session needs you. Its follower reports questions, waiting permission prompts, and endings through desktop notifications, files, or commands, and `kharos health` can run from cron to catch a dead follower.
- It uses only official surfaces (`RemoteTrigger`, the `claude` binary, your `gh`) and never touches your login token. That matches your constraints.
- It guards against double-firing a paid launch. A lost answer is recovered by reading, not by firing again.
- You do not need unblock all. Its extra part, the permission hook that allows prompts inside cloud sessions with no one asked, goes beyond what you need. Auto mode plus the follower's alerts is enough.

**Conditions and risks**
- Before relying on it, check the prerequisites from `README.md#requirements`: Claude Code 2.1.323 or newer, a claude.ai login (with `ANTHROPIC_API_KEY` unset), Node 22.18 or newer, `gh` logged in, GitHub access for the Claude side, and a cloud environment. Then run `/kharos:setup` once per repository. I have not checked any of this on your machine.
- Nobody approves sessions, but nobody answers their prompts either. A session that hits a managed ask rule, or that the classifier blocks three times in a row, waits on the session page. kharos reports the wait; it never answers it from a script. So "launch unattended" works, but "finish unattended" does not for sessions that prompt.
- Each launch spends plan usage, and kharos sets no total budget. The only cap is `watch.max_open` (default 10) on concurrent sessions. A looping script can burn usage, so put your own limit in the script.
- The classifier can refuse a launch. Check the exit output and the `kharos list` reason. Do not work around it.
- Follow-up messages sent mid-run that change a launch's rules are often refused by the classifier. Put git and PR instructions in the launch text.
- Run `kharos follow <id> --detach` or `kharos wait` for each session. Without a live follower, nobody hears when a session ends. A Slack message with the default webhook option goes out only from inside a Claude Code session, so for script alerts use a `command` or file output.
- The project is labelled early development. Its docs cite Claude Code 2.1.332 and an open issue (anthropics/claude-code#97450) for the missing headless read. A Claude Code update could break the follower, so run `/kharos:doctor` after updates.

**Better fit**
For recurring launches, use `/schedule`. kharos excludes scheduling by design (`STRATEGY.md`). For a single cloud session you launch by hand, `claude --cloud "<task>"` or claude.ai/code is simpler. Neither gives your script a way to launch and get alerts, so kharos still fits the need you described.
