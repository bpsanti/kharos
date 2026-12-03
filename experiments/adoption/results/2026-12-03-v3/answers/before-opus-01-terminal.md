Verdict: **Adopt with conditions.** kharos is a Claude Code plugin built for exactly what you describe. It is early-stage (v0.4.0, one author) and depends on things that could change under it, so try it on one repository first, in its default permission mode.

## Reasons

- **It does what you asked.** `/kharos:run "<task>"` starts a cloud session and then a background "follower" agent in your current session. The follower reports there when the cloud session asks a question, waits on a permission prompt, or finishes. You keep working meanwhile. `/kharos:result <id>` shows the final report, branch and PR, and `/kharos:send <id> "…"` answers a question (`docs/follow.md:10-31`, `README.md:173-195`).
- **Your plan is supported.** It needs a claude.ai login on Pro, Max, Ultra, Team or Enterprise (`README.md:86`).
- **It says it fills a real gap.** According to its README, Claude Code (as of 2.1.332) can start a cloud session from the terminal but can't read a session's state or replies there (`README.md:57-67`, citing anthropics/claude-code#97450). I couldn't confirm that against your installed version.
- **It doesn't touch your credentials.** It works through the `RemoteTrigger` tool and the normal `claude` binary, never handles your Claude or GitHub tokens, and stores only a hash of the logged-in account (`README.md:18-19`). I checked `src/`: the only direct network call is the release-update check (`src/release.ts:38`), and it removes `ANTHROPIC_API_KEY` from the processes it starts.
- **It treats cloud output as data, not instructions.** The follower's model sees one short line per read, written by kharos's code, so text from the cloud session doesn't reach your main session's model as instructions. By default it never answers prompts or questions for you (`STRATEGY.md:46-56`).

## Conditions and risks

**What has to be true:**
- Claude Code 2.1.323 or newer, Node 22.18 or newer, `git`, and `gh` logged in.
- `ANTHROPIC_API_KEY` must not be set, because it overrides your claude.ai login.
- Each repository has to be on GitHub with the Claude GitHub App installed or `/web-setup` done, and you run `/kharos:setup` once per repository.
- Cloud sessions return work as a branch or PR, not as changes in your local checkout.

**Friction to expect:**
- Unless your account starts sessions in auto mode, every launch asks for two approvals (`create` and `run`), with no "always allow". The first `kharos wait` also asks unless you add an allow rule.
- You can't answer permission prompts from the terminal. kharos tells you the tool name and gives a link, and you answer on the web page. That partly misses what you asked for.
- A notice can arrive up to about a minute late, and only appears when your session takes its next turn.
- If you close your local Claude Code session, its followers stop. A Stop hook starts detached follower processes at your next turn end, but those report to desktop notifications or files, not into your conversation.

**Costs:**
- Each followed session makes a small Haiku `claude -p` read every 15–60 seconds, on top of the cloud session's own plan usage.
- Every launch leaves a routine behind that you have to delete by hand. On a public repository, the PR a session opens can expose the session link.

**What could go wrong:**
- **It relies on undocumented formats.** It reads the session log through `get_run_log`, whose format isn't documented, and it needs the session to write its own end markers (`KHAROS-DONE`/`QUESTION`/`WAIT`). If either changes, sessions show up as `invisible` and you get no notice. It's designed to fail that way rather than falsely report `finished`.
- **It's young.** It describes itself as "early development". It removed features between 0.3 and 0.4, and it isn't affiliated with Anthropic.
- **Don't turn on "unblock all" casually.** It puts every session on your account into auto mode, not just kharos launches, and lets cloud permission prompts through with nobody asked. Pick `as-is` in setup.

## Better fit

**None for the full loop you want**, based on what the repo says. Its README points elsewhere for narrower needs: `claude --cloud "<task>"` or claude.ai/code for one-off tasks you don't need to hear back about in the terminal, Claude Projects for work across several repositories, and `/schedule` for recurring tasks. Before installing, check your current `claude --help` and the status of anthropics/claude-code#97450. If Claude Code now lets you read cloud sessions natively, that would replace most of what kharos does.
