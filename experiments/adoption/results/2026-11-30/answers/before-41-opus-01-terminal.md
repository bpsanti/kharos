**Verdict:** Adopt, with conditions.

**Reasons**

- **It does what you described.** `/kharos:run` launches a cloud session and starts a background Haiku follower agent. That agent reports back into the same Claude Code session the way a local background subagent does: when the cloud session asks a question, hits a permission prompt, ends, fails or stalls (`README.md:172-181`, `docs/follow.md:4-6`). You answer questions with `/kharos:send <id> "<answer>"`, and `/kharos:result <id>` shows the final report, pull request and branch in the terminal.
- **Your setup matches its requirements.** It needs a claude.ai login on Pro, Max, Team or Enterprise, and works only from that login, not API keys (`README.md:35`). It's built for one person on their own plan (`STRATEGY.md:8`). Interactive terminal use is its main mode. Headless use needs workarounds you won't need.
- **It is careful with spending and authority.** Each launch fires exactly once, and a second `run` is refused. Nothing relaunches by itself unless you choose `--queue`. Commands that spend usage must be typed by you, not started by the model. It uses only the built-in `RemoteTrigger` tool and never touches your login token (`STRATEGY.md:11-25`). A session's state is decided by tested code, not by a model reading the log. Text from the remote session never reaches a model by default (`STRATEGY.md:44-49`).
- **The built-in route doesn't do this.** The README's own comparison table says `claude --cloud` and claude.ai/code suit one isolated task "with no need for the terminal or outside notices." Following a session from the terminal is the gap this tool fills (`README.md:22-31`).

**Conditions and risks**

- **Permission prompts are only half handled in the terminal.** You're told about a prompt (tool name, reason category, link), but you answer it on the session's web page (`docs/follow.md:25`). Your session never answers anything by itself.
- **Leave "unblock all" off** (`/kharos:permissions`, or setup's `unblock-all` mode). It approves every prompt in cloud sessions and puts every session on your account into auto mode, not just kharos launches (`README.md:259-264`). Keep the default `as-is` mode unless you deliberately accept that.
- **It's early and changes fast.** It's labelled "early development," it's at 0.4.0 with one author, and each recent minor release removed commands or config keys (`CHANGELOG.md`). Pin a version and read the changelog before updating.
- **It depends on a log format the service doesn't document.** It reads sessions through `get_run_log`, whose format isn't published. It's designed so that a format change shows as `invisible` instead of a wrong "finished," but a change on the service side can still stop it working until a fix ships.
- **It's third-party code with real hooks.** It installs hooks on every `RemoteTrigger` call and on every turn end in all your Claude Code sessions, and it starts detached background processes. Read `src/` and `hooks/hooks.json` yourself before installing.
- **Expect some small frictions:**
  - Every launch needs your approval, with no "always allow."
  - In default permission mode, the follower's first `kharos wait` also asks for approval.
  - A change reaches you up to about a minute late, at your session's next turn.
  - Each launch leaves a disabled routine that you delete by hand on its page.
  - kharos can't stop a cloud session; only the session page can.
- **Results come back incomplete.** The work arrives as a branch or pull request, not as changed files in your checkout. Messages in the log are cut to about 2000 characters, so the final report is collected in numbered parts, which can come back incomplete.
- **Closing Claude Code stops the in-session followers.** A detached follower process takes over at your next turn end. Changes while you're away go to desktop notifications and `events.jsonl`, and are re-delivered to your session when a follower restarts.
- **It costs some plan usage.** Every read is a small Haiku `claude -p` call (a fraction of a cent each), on top of the cloud sessions themselves. Five sessions use five times the usage.
- **You need GitHub access set up**: the Claude GitHub App on the repository, or `/web-setup`. You also need Claude Code 2.1.323 or newer, Node 22.18 or newer, and `ANTHROPIC_API_KEY` unset.

**Better fit:** None. Going by the tool's own docs, the built-in options (`claude --cloud`, claude.ai/code, Claude Projects, `/schedule`) don't report back into your terminal session. I didn't check this against current Claude Code release notes. Before installing, it's worth a quick look at whether Claude Code now has a built-in way to follow cloud tasks; if it does, prefer that over a third-party plugin.
