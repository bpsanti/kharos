**Verdict: adopt with conditions**

**Reasons**
- **It covers both things you asked for.** Claude Code alone can't do either one from a script. `claude --cloud` only works in an interactive terminal and refuses `-p`. A routine's HTTP trigger starts a session but gives you no way to read it afterwards. kharos launches from any session, including headless `claude -p`. It then runs a follower that reports when a session asks a question, waits on a permission prompt, or ends. It can also send those events to a file, a desktop notification, a command or Slack (`README.md:54-64`, `docs/scripts.md`).
- **Your account is already in auto mode, which removes the main obstacle.** Claude Code asks for approval on every routine `create` and `run`, ignores allow rules for those calls, and has no "always allow". The only way past that is the auto-mode classifier (`docs/setup.md:52-66`). Because your sessions already start in auto mode, a script can launch with `claude -p '/kharos:run "…"' < /dev/null` and nothing else (`docs/scripts.md:23-27`). Max is a supported plan.
- **Its default leaves you in charge of anything that needs you.** In the default `as-is` mode it never answers a permission prompt or a session's question. It tells you, and you answer on the session page or with `kharos send` (`STRATEGY.md:51-55`). That matches "know when a session needs me".
- **It doesn't touch your credentials.** It uses only `RemoteTrigger`, the unmodified `claude` binary, and your own `git` and `gh`. It never reads or stores your Claude or GitHub tokens (`README.md:18-20`).

**Conditions and risks**
- **Asking Claude:** your request has to say plainly that it may launch. The guide skill only lets Claude launch when your instructions explicitly allow it (`skills/kharos-guide/SKILL.md:20`), and the slash commands can't be invoked by the model.
- **The classifier can still say no.** It reviews each launch and can block one. kharos then records why in `kharos list`, `logs/dispatch.log` and a `session.not_fired` event. It doesn't retry on its own, so a script has to check for that and use `--resume`.
- **A repository can switch auto mode off for launches.** If a repo's `.claude/settings.json` or `settings.local.json` sets a different `permissions.defaultMode`, launches from that folder ask for approval again and an unattended launch stalls. On Team or Enterprise, an admin can also disable auto mode or cloud sessions, but that doesn't apply on Max.
- **Choose `as-is` during setup, not `unblock-all`.** You don't need unblock-all to launch, since you're already in auto mode. It would also let a hook approve permission prompts inside cloud sessions with nobody asked, so you'd stop hearing about the very prompts you want to know about.
- **The follower has to keep running.** Set up `kharos health` from cron or launchd; it exits with 1 when an open session has no live follower. With the default webhook option, Slack only sends from inside a Claude Code session. Desktop, file and command outputs work without one.
- **Some ongoing costs:**
  - Every launch uses plan usage.
  - Each follower read is a small headless Haiku call ("a fraction of a cent").
  - Each launch leaves a routine behind that you have to delete by hand on claude.ai.
- **Maturity:** it says it's in early development, it's third-party and not affiliated with Anthropic, and it parses log formats that aren't documented. When those formats change, it reports `invisible` rather than a wrong state, but tracking stops working until it's updated.
- **Setup needs:** Node 22.18 or newer, `gh` logged in, the Claude GitHub App (or `/web-setup`), a cloud environment, and a one-time interactive `/kharos:setup` for each repository. `ANTHROPIC_API_KEY` must not be set.

**Better fit:** none. Its own "use something else" table points elsewhere only for single tasks you watch yourself (`claude --cloud` or claude.ai/code), scheduled repeats (`/schedule`), or groups of related tasks (Claude Projects). Launching without anyone at the keyboard and being told when you're needed is exactly what kharos is for.

I based this on the README, STRATEGY.md and the docs and skill files. I didn't run its tests or try a launch.
