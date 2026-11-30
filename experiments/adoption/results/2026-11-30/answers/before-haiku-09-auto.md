**Verdict: adopt with conditions.**

**Reasons**
- Your account already starts sessions in auto mode, which is the main obstacle to unattended launches. The setup docs say that with `permissions.defaultMode: "auto"` in the account's user settings, launches need no approval prompt. Without it, each `RemoteTrigger` create and run would wait for you.
- The tool does what you asked for on the notification side. `kharos follow`, `kharos wait`, `kharos health` and the outputs (JSON-lines file, desktop notification, or any command) report when a session asks a question, waits on a permission prompt, or ends.
- The unattended launch path is documented. `docs/scripts.md` shows `claude -p --permission-mode auto '/kharos:run "..."' < /dev/null` for scripts and cron. `docs/launch.md` describes a queue dispatcher that fires queued launches with nobody present, using a headless Claude Code in auto mode.
- The tool's design resists unattended action in several places, so you should expect friction. Its strategy document says changes that "launch ... without the person" should be resisted, and `README.md` says an agent launches only when your instructions explicitly authorize it. A script you write is your own explicit authorization, so this does not block you, but the tool will not add retries or re-arms on your behalf.
- I read the docs only. I did not install the tool, run a launch, or check your Claude Code version, Node version or `gh` login.

**Conditions and risks**
- **Account setup:** `claude auth status` must show a claude.ai login on Max, `ANTHROPIC_API_KEY` must be unset, and `permissions.defaultMode` must be `auto` in the account's settings. A folder whose `.claude/settings.json` sets another default mode overrides it, so launches from that folder will ask again. Also check that `/kharos:doctor` reports `unblock all` as on or partly on.
- **Classifier refusals stop launches.** Auto mode's classifier reviews each launch call. If it refuses, the launch stays at "launch firing" until a person re-arms it with `/kharos:run --rearm`. A script cannot clear that on its own, so you need a way to notice it (an alert output).
- **Permission prompts cannot be answered from a script.** A managed `ask` rule or repeated classifier blocks stop the session at a prompt. kharos tells you about it, but you must answer on the session page. Unattended sessions can stall silently in that state.
- **Never retry a launch by re-running `/kharos:run` in a script.** Each run spends plan usage. Use `--resume <id>` or `--rearm` instead, or a second paid session starts.
- **Unattended queue fires** retry three times and then ask you. Leave `--queue` off if you want every launch to stay under your control.
- **Scope:** kharos is not a scheduler. Recurring launches are out of scope, so cron can check health but should not be the thing that launches on a timetable.
- **Early development:** the README says "Status: early development". Pin the version you test.
- **Usage:** each launch and each follower read (a small Haiku call) draws on your plan. Set `watch.max_open` to cap concurrent sessions.

**Better fit**
For sessions that must recur on a schedule, use `/schedule` (scheduled routines). Those start in auto mode, so they need no one present. Pair them with kharos if you want to be told when one needs you, since `/schedule` does not notify you. kharos is the better fit for launching on demand and being alerted, and `/schedule` is the better fit for recurring work.
