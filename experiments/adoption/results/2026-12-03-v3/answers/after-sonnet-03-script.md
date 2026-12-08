Verdict: adopt with conditions.

I read the README, `docs/scripts.md`, `docs/follow.md`, `docs/states.md`, `docs/outputs.md` and `docs/setup.md`. I did not run the tool or its tests, so everything below comes from its documentation.

**Reasons**
- **It covers all three things you asked for.**
  - Launch: the script runs `claude -p --permission-mode auto '/kharos:run "<task>"' < /dev/null`, which `docs/scripts.md` documents. Without kharos, `claude --cloud` is refused under `-p`, and a routine's HTTP trigger returns a link but gives you no way to read the session.
  - Needs a person: `kharos follow <id>` prints one JSON line per change, and `kharos wait <id>` returns on the next change. A question becomes `waiting_answer`, a permission prompt becomes `waiting_permission`, and a stall becomes `silent`, `looping` or `usage_limit`. All of these are `needs_you` events.
  - Done and which pull request: `session.pr_opened` carries the PR URL as soon as the log shows it. `session.finished` and `session.failed` are the terminal events, and `kharos result <id>` gives the final report, branch and PR.
- **It fits a headless build machine.** In `claude -p`, the follower runs as a detached process that outlives the `claude -p` run, and its exit code is documented: 0 when the session ends or is closed, 1 when reads kept failing. `kharos health` suits cron.
- **It uses your Max login and official surfaces.** It calls `RemoteTrigger` and your own `claude`, `git` and `gh`, and it states that it never reads or stores a token. It will not work if `ANTHROPIC_API_KEY` is set on the machine, which is not your case.
- **Its state logic is deterministic.** The classifier is code tested on recorded logs, not a model's judgment. A session counts as done only when it declares it, so quiet is never read as finished.

**Conditions and risks**
- **Interactive setup is needed once.** `/kharos:setup` has to be run by a person for the Claude account and repository. That includes GitHub access (the Claude GitHub App or `/web-setup`) and a cloud environment created by hand on claude.ai/code. Nothing in setup can be scripted around those.
- **Launch approval depends on the auto-mode classifier.**
  - Claude Code asks for approval on every routine `create` and `run`, and `--allowedTools` does not satisfy it. Your script therefore relies on auto mode approving the launch unattended. kharos itself notes the classifier can block a launch, and an organization can disable auto mode.
  - Check that `claude -p --permission-mode auto` works on a Max plan on that machine before building on it.
  - Your script must also handle a launch that stops with a refusal.
- **Do not use `unblock-all` casually.** It sets the whole account to auto mode and lets cloud-session permission prompts through with no person asked. For a build machine, `as-is` is safer. Then permission prompts surface as events and a person answers them on the session page, and the script cannot answer them.
- **Reading the state costs plan usage.** Each read is a small Haiku `claude -p` (a fraction of a cent) every 15 to 60 seconds, shared across sessions in rounds. The cloud sessions also use your Max usage. `watch.max_open` defaults to 10, so set it deliberately.
- **Maturity.** It is version 0.5.0 and the README says "early development", with the author's quickstart timings from only two runs. Pin a version and expect breakage. It also depends on `RemoteTrigger` and the log format, which are not a supported public interface (anthropics/claude-code#97450 is still open).
- **Requirements.** The build machine needs Node 22.18 or newer, an authenticated `gh`, and Claude Code 2.1.323 or newer. Slack with the default webhook sends only from inside a Claude Code hook. Your script should use the `kharos follow` JSON lines, a `command` output or `kharos wait` instead.
- **Delivery and shared state.**
  - Delivery is at least once, so dedupe on the event `id`.
  - Everything is keyed to one Claude account and state folder. If several script runs share a machine, they share a registry.
  - A cloud session cannot be force-stopped. `close` only stops following it, and `--ask-stop` asks the session to stop.
- **Public repositories.** The PR body may publish the session link.

**Better fit**
None. The README's own alternatives are Projects (shared context, or one goal across several repositories) and scheduled tasks (repeating work), and neither gives a script a programmatic way to read state. Plain `claude --cloud` or a routine trigger would be simpler, but they cannot report needs-a-person or the PR back to a script, which is your requirement. If Anthropic ships a supported headless read of cloud sessions (#97450), prefer that and drop this tool.
