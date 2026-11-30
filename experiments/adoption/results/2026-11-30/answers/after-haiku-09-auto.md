Verdict: adopt with conditions.

Reasons:
- Your main obstacle is already gone. The tool's own docs say a headless launch needs approval of its `run` call unless the account starts in auto mode, and your account does. So `claude -p --permission-mode auto` is not needed here, and no one has to approve each launch (`docs/setup.md#launch-approval`, `docs/scripts.md#launch`).
- The repo has the pieces you asked for. A script can launch with `claude -p ... '/kharos:run "..."' < /dev/null`. `kharos follow`, `kharos wait` and `kharos health` report when a session ends or needs you. Outputs include a desktop notification, a file, or a command (`docs/scripts.md`, `docs/outputs.md`).
- It is built for this exact need. The README describes it as launching cloud sessions from any Claude Code session and telling you when one needs you, is stuck, or is done.
- It has an explicit safety stance. A launch fires once, `run` is refused a second time, and a lost answer is recovered by reading, not re-firing. That matters because each launch spends plan usage.
- Caveat on what I checked: I read the docs and design notes only. I did not install the plugin or run a launch, so every claim below is the project's own description.

Conditions and risks:
- **Do not enable "unblock all" for this goal.** Your account is already in auto mode, so you don't need its other parts. Its preset (`docs/permissions.md#the-unblock-preset`) makes the cloud-side permission hook allow every prompt with no one asked. That goes beyond "auto mode is fine." Leave it off unless you decide that separately.
- **Prerequisites:** Claude Code 2.1.323 or newer, a claude.ai login (not an API key, and `ANTHROPIC_API_KEY` unset), `git` and `gh` logged in, Node 22.18 or newer, the repo set up once with `/kharos:setup`, and a cloud environment. Check with `/kharos:doctor` first.
- **Auto mode does not remove every stop.** Managed or repo `ask` rules still prompt. Three classifier blocks in a row, or 20 in a session, also prompt. kharos never answers a permission prompt. A session that hits one waits on the session page until you act. Your script must treat "waiting on permission" as a human task, not a failure.
- **Classifier refusals** stop a launch and say why. A script should read that output rather than assume the launch went through.
- **Don't retry the launch blindly.** A repeated `run` starts another paid session. Use `/kharos:run --resume <id>` after a lost answer.
- **Notifications differ by path.** A desktop notification or file output works even with no Claude Code open. The default Slack webhook goes out only from inside a Claude Code session (`docs/outputs.md#slack`).
- **Early development.** The README's status line says so, and the follower's reads run through a small headless `claude -p` on Haiku. Expect the rough edges that come with that.

Better fit:
- If you want recurring launches on a schedule, use a scheduled task (`/schedule`). kharos's own strategy says recurring launches are out of scope (`STRATEGY.md`, README "When to use something else").
- If you only need one fire-and-forget task with no follow-up, `claude --cloud "<task>"` from an interactive terminal is simpler.
