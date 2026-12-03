Verdict: **Adopt with conditions.**

**Reasons**

- **It covers the gap you have.** Claude Code on its own can start a cloud session from a script, but it can't follow one. `claude --cloud` works only in an interactive terminal, and `-p` refuses it. A routine's HTTP trigger returns a link but gives you no way to read the session afterwards. kharos adds the follow-up: `kharos follow` / `kharos wait` emit JSON lines when a session asks a question, waits on a permission prompt, or ends, and it can send desktop, file, command or Slack notices (`README.md:57-65`, `docs/scripts.md:34-46`).
- **Your auto-mode account is the setup it's built for.** Each launch makes two `RemoteTrigger` calls, `create` and `run`. Claude Code asks about both every time and offers no "always allow". In auto mode the classifier approves them instead of you, so a headless `claude -p '/kharos:run "..."' < /dev/null` launches with nobody at the keyboard (`docs/setup.md:55-69`, `docs/scripts.md:18-29`). Both timed quickstart runs used an auto-mode account like yours.
- **It's built to tell you when a session needs you, not to decide for you.** By default it never answers a permission prompt or a session's question. It only reports them (`STRATEGY.md:53-56`).
- **Its design limits the damage from mistakes.** Each launch fires exactly once and a second `run` is refused. Routines are created disabled, so a refused launch costs nothing. An agent may launch only when your instructions explicitly allow it. It uses only official surfaces and never reads your Claude or GitHub tokens (`STRATEGY.md:11-27`).

**Conditions and risks**

- **Pick `as-is` in `/kharos:setup`, not `unblock-all`.** Your account is already in auto mode, so `as-is` is enough for unattended launches. `unblock-all` would also add a hook that approves permission prompts inside cloud sessions with nobody asked, which defeats your goal of hearing when a session needs you.
- **The classifier can still block a launch.** When it does, the launch stops and says why; nothing retries it. Your script should check for that. Also, a repository whose `.claude/settings.json` sets a different `defaultMode` overrides your account's auto mode, and launches from that folder will ask again.
- **Your instructions must say an agent may launch.** Without that, Claude won't fire one, and every launch spends plan usage.
- **It's early software from a third party.** It's at version 0.4.0, says "early development", and isn't affiliated with Anthropic. Once installed, its hooks run on every `RemoteTrigger` call and at every session start and turn end in all your Claude Code sessions, not only kharos ones (`hooks/hooks.json`). Review it and pin a version before relying on it. I read the docs, the hooks and `package.json` but did not run its tests or audit all the source.
- **Following could break without warning.** It reads session state from log formats the service doesn't document. If those change, sessions show as `invisible` rather than a wrong state, but you would stop getting reports until kharos is updated.
- **Some things stay manual.** Permission prompts can be answered only on the session page, never from a script. Routines have to be deleted by hand. With the default webhook option, Slack messages go out only from inside a Claude Code session, while desktop, file and command outputs work without one.
- **Followers must keep running.** Use `kharos health` from cron or launchd to catch a session nobody is following. Each read is a small Haiku `claude -p` call that costs a fraction of a cent.
- **Requirements:** a claude.ai login with no `ANTHROPIC_API_KEY` set, Node 22.18 or newer, `gh` logged in, and the Claude GitHub App (or `/web-setup`) on each repository. On a public repository, a pull request a session opens can publish the session link.

**Better fit:** None for this case. `claude --cloud` won't run headless and can't report state, routine HTTP triggers can't read the session back, and `/schedule` and Claude Projects are meant for different jobs. If Anthropic adds supported headless reads of cloud sessions (anthropics/claude-code#97450), revisit this, because that would cover most of what kharos adds.
