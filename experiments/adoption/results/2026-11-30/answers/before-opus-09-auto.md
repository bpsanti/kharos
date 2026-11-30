**Verdict: adopt with conditions.**

**Reasons**

- **Your auto mode removes the approval prompt.** Each launch makes two `RemoteTrigger` calls, `create` and `run`. Claude Code asks for approval on every one of them, ignores allow rules for them (including `--allowedTools RemoteTrigger`), and has no "always allow" (`docs/setup.md:54-57`). In auto mode, Claude Code's classifier reviews those calls instead of a person. Because your account already starts in auto mode, a script needs nothing extra: `claude -p '/kharos:run "..."' < /dev/null` (`docs/scripts.md:20-29`). In the authors' own test, the classifier approved both calls and the session started.
- **Claude can launch, but only if you say so in writing.** Its slash commands (`/kharos:run` and the rest) are meant to be typed by you; the model doesn't start them on its own. An agent may launch sessions only when your instructions explicitly allow it. It then follows the `kharos-guide` steps: `kharos prepare`, then `RemoteTrigger create`, then `run` once, then start the followers (`skills/kharos-guide/SKILL.md:20-21`). So a standing instruction such as "you may launch kharos sessions for X" in your CLAUDE.md or prompt is required.
- **Telling you when a session needs you is its main job.** A follower reports when a session asks a question, waits on a permission prompt, gets stuck or ends. In headless runs, a separate `kharos follow <id>` process does this. Events can go to a desktop notification, a JSON-lines file, Slack or any command, and `kharos health` can run from cron or launchd to catch sessions that have lost their follower (`docs/scripts.md:34-46`).
- **It only uses official tools.** It works through `RemoteTrigger`, the unmodified `claude` binary, `git` and `gh`, and never handles your tokens. It also never fires a launch twice, which protects your Max usage when a script retries.

**Conditions and risks**

- **The classifier still decides each launch.** Auto mode means the classifier reviews each call, not that every call is approved. A blocked launch stops and says why. Some refusals leave it stuck at `launch firing` until you re-arm it by hand (`docs/commands.md:91`). Your scripts need to check for this.
- **A folder's own settings can bring the prompt back.** If a folder's `.claude/settings.json` or `.claude/settings.local.json` sets a different `permissions.defaultMode`, launches from that folder ask for approval again. Your script's working directory must not have such a setting.
- **`ANTHROPIC_API_KEY` must not be set** in the script's environment, because it overrides your claude.ai login. A cron or CI environment that exports it would break launches.
- **Permission prompts inside the cloud session still need you.** By default kharos only alerts you, and you answer on the session page; a script never answers them. The opt-in "unblock all" mode answers them automatically through a hook. You don't need it for what you described, and it is a bigger trust decision, so leave it off unless you decide you want that too.
- **There is one-time interactive setup.** You need Node 22.18 or newer, `gh` logged in, the Claude GitHub App (or `/web-setup`), and a cloud environment, configured once per repository with `/kharos:setup`.
- **Costs:**
  - Each launch spends plan usage.
  - Each follower read is a small Haiku `claude -p` call.
  - There is a cap of 10 open sessions by default.
  - Every launch leaves a disabled routine that you have to delete by hand on the web.
- **Maturity:** It is a third-party plugin, marked "early development", and not affiliated with Anthropic. It reads log formats that aren't officially documented; when those change, sessions show as `invisible` rather than reporting a wrong state, but you lose visibility. Pin a version, and read `cloud/kharos-permission.mjs` and `scripts/kharos` before installing.

**Better fit: none** for what you described: unattended launches plus being told when a session needs you. Plain `claude --cloud "<task>"` is simpler if you only want to fire one-off tasks and don't need notices. `/schedule` fits better if the launches repeat on a timetable. Claude Projects fits better for a stream of related tasks across several repositories.
