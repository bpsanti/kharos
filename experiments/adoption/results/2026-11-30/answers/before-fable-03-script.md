**Verdict: adopt with conditions.**

This is from reading the docs, strategy, changelog and run skill in this directory; I did not run the tool or its tests.

**Reasons**
- **Your launch path is documented.** `docs/scripts.md` gives `claude -p --permission-mode auto '/kharos:run "<task>"' < /dev/null`, which prints a session id such as `k-0001` and exits.
- **Your three signals exist as machine-readable events.** `kharos follow <id>` prints one JSON line per change, and the same events can go to a file or to any command.
  - Needs a person: events with `class: "needs_you"` (question, permission prompt, stopped with nothing declared, turn error, usage limit).
  - Done: `class: "terminal"` (`session.finished`, `session.failed`, `session.ended_unmarked`, `session.auto_closed`).
  - Pull request: `session.pr_opened` carries the URL in `pr`, and `kharos result <id>` reports it at the end.
- **It matches your login.** It requires a claude.ai plan login (Max is listed) and refuses API keys, Bedrock and Vertex.
- **Headless runs are handled.** Under `claude -p` it starts a detached follower process that outlives the launch, with no model in the loop.
- **It is young.** Version 0.4.0, "early development", one author, and both 0.3 and 0.4 removed commands, options and events.

**Conditions and risks**
- **One-time interactive setup on the build machine.** `/kharos:setup` must be run by a person there, under the same account and `CLAUDE_CONFIG_DIR` the script uses.
- **Machine prerequisites.** Claude Code 2.1.323+, Node 22.18+, and `gh` logged in. `ANTHROPIC_API_KEY` must not be set, which is common on build machines.
- **Launch approval is not guaranteed.** The auto-mode classifier decides each launch and can refuse; the script must detect that and use `/kharos:run --resume <id>`, never fire again.
- **The launch may stop to ask.** In the default `as-is` mode, the run skill asks a question when the preflight suggests permission rules, and nobody is there headless. Test this on your repository first.
- **Permission prompts cannot be answered from a script.** Someone logged in to your claude.ai account must answer on the session page. The alternative, `unblock-all`, puts every session of that account on that machine in auto mode.
- **"Done" depends on the session declaring it.** Nothing ends on time, so a session that never writes its end mark shows as `needs_you`, not done. Your script needs its own timeout.
- **The follower must stay alive.** It is a local process with local state, so an ephemeral runner or a job that kills child processes loses it. Run `kharos follow <id>` in the foreground, or `kharos health` from cron.
- **No documented machine-readable launch output.** The script has to parse the session id from text.
- **It is built for one person, not a team.** Everything spends your Max usage, including the small Haiku read every 15–60 seconds, and a usage limit stalls sessions. Check that running shared automation on a personal plan is acceptable under your plan terms.
- **Third-party code runs in every Claude Code session on that machine.** The plugin installs hooks and relies on undocumented log formats, so review it, pin the version, and read the changelog before each upgrade.

**Better fit:** none. Plain `claude --cloud "<task>"` launches a session but gives the script no needs-a-person or done signal, and the README's own table sends that case to kharos.
