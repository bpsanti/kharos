**Verdict: Adopt with conditions.** Pilot it on one non-critical task before the build script depends on it. Don't adopt it for anything that must not stall on a permission prompt.

**Reasons**

- It covers all three things the script needs. `kharos follow <id>` prints one JSON line per change and exits 0 when the session ends or is closed, so the script can wait on it. `needs_you` events (question, permission prompt, stuck or silent session) mark when a person is needed. `session.pr_opened` and the final `kharos result` carry the pull request URL (docs/scripts.md, docs/states.md).
- It fits the Max login. Requirements list Pro, Max, Ultra, Team and Enterprise claude.ai logins, with `ANTHROPIC_API_KEY` unset (README.md, Requirements). It does not read or relay tokens, and it uses only `RemoteTrigger` and the `claude` binary (README.md, STRATEGY.md).
- The script can use it headless. The documented pattern is `claude -p --permission-mode auto '/kharos:run "..."' < /dev/null`, which launches the session and exits. A separate `kharos follow --detach` or `kharos follow <id>` then tracks it (docs/scripts.md, Launch).
- It guards against double launches. Each launch is recorded before the `run` call, and a second `run` is refused. A lost answer is recovered with `--resume` rather than re-fired (STRATEGY.md, "One fire, by a person").

**Conditions and risks**

- **Auto mode is required for unattended launches.** Without it, the `create` and `run` calls each need a human approval, and `claude -p` has nobody to answer. I could not verify that auto mode is available on your org and Max plan; check that before anything else.
- **Permission prompts in cloud sessions are a dead end for the script.** By default kharos reports the prompt but never answers it. Answers happen only on the session page (docs/scripts.md, "A permission prompt is answered on the session page"). Unblock all removes the prompts, but it turns auto mode on for the whole account and lets cloud sessions allow prompts with no one asked. Decide whether that trade-off is acceptable before the build depends on it.
- **"Done" can be ambiguous.** A session only counts as finished when it emits its own `KHAROS-DONE` mark. A session that stops unmarked becomes `needs_you` (`quiet_unmarked`) or `ended_unmarked`. The script must treat any state other than `finished` or `failed` as "needs a person", not as success.
- **The follower has to stay alive on the build machine.** Notices are only sent while a follower process runs. If the machine sleeps, events are delayed (the first read after wake catches up). A stuck or missing follower is visible with `kharos health`, which the script or cron should run.
- **It is early development.** The README says so. The interface may change, and the plugin's commands are built for a person in Claude Code, so the script depends on the headless path working.
- **Costs and ownership.** Every launch spends plan usage, and each read uses a small Haiku call. The login is per `CLAUDE_CONFIG_DIR`; a different login on the build machine shows sessions as `invisible`.
- **Dependencies on the build machine:** Node 22.18 or newer, `git`, and `gh` logged in (for PR state checks).
- **Not verified here.** I read the docs and design notes but did not run the tool or read `src/`, so the behaviour above is what the documentation claims. A short trial on a throwaway repository would confirm it.

**Better fit**

Only if the script needs just the pull request outcome, and never needs to hear about a question or a permission prompt. Then a routine with an API trigger (one saved prompt, one token, one run per POST) that returns the session link, plus `gh pr list` or a GitHub webhook to see the PR, is simpler and needs no auto mode or follower. Its weak point is that it cannot tell you when a session needs a person, so it fails that requirement.
