**Verdict:** Adopt with conditions.

**Reasons**
- **It does what you asked for.** It's a Claude Code plugin. `/kharos:run` launches a cloud session, then starts a background follower agent in your current session. That follower reports back in the same conversation when the cloud session asks a question, waits on a permission prompt, or ends. You read the outcome with `/kharos:result`, answer questions with `/kharos:send`, and see everything with `/kharos:list` (README.md:14, docs/follow.md:3-32).
- **Your Max plan qualifies.** It needs a claude.ai login on Pro, Max or a higher plan. API keys, Bedrock and Vertex don't work (README.md:85-86).
- **Its own comparison table points to it for your case.** "Launching and following from the terminal" is the row it names itself for. The alternatives it lists (Claude Projects, plain `claude --cloud`) don't report back into a terminal session (README.md:69-78).
- **It avoids the riskiest design choices.** It only uses the built-in `RemoteTrigger` tool and the normal `claude` binary, and never stores your Claude or GitHub tokens. By default it never answers a prompt or a question for you, and it refuses to fire the same launch twice, so a retry doesn't start a second paid session (STRATEGY.md:11-25, docs/launch.md:12-13).

**Conditions and risks**
- **Prompts are answered on the web.** The follower tells you which tool is asking and gives you a link, but you approve or deny on the claude.ai session page, not in your terminal. The only way around that is "unblock all", which I'd leave off: it switches every session on your account to auto mode and auto-approves prompts in cloud sessions (README.md:42-43, docs/follow.md:142).
- **Notices are delayed.** A change reaches you up to about a minute after it happens, and only at your session's next turn (docs/follow.md:139).
- **Expect approval prompts unless your account is in auto mode.** Outside auto mode, each launch asks you twice (create and run), with no "always allow" option. The first `kharos wait` may also ask; you can add an allow rule for it, but that rule has to be redone after each plugin update (README.md:165, docs/follow.md:147).
- **Followers die with your session.** If you close Claude Code, its followers stop. A detached process takes over at your next turn end, but its reports go to the configured outputs (a desktop notification, for example) and a log file, not back into your conversation (docs/follow.md:94-113).
- **Following costs a little.** Each check is a small Haiku `claude -p` call every 15–60 seconds per round. The docs put that at a fraction of a cent per read (docs/follow.md:46-77).
- **It's early and maintained by one person.** It's at version 0.4.0, marked "early development", and 0.4.0 already removed options from 0.3.x. It also isn't affiliated with Anthropic.
- **It relies on a format Anthropic doesn't document.** It reads cloud session logs through `get_run_log`. If that format changes, the docs say the session shows as "invisible" rather than wrongly "finished", but following would stop working until the plugin is fixed (STRATEGY.md:17).
- **It hooks into all your sessions.** It installs hooks on every `RemoteTrigger` call, every session start and every turn end, everywhere it's loaded (hooks/hooks.json). Read `scripts/kharos` and `src/` before installing.
- **Cleanup and results are manual.** Each launch leaves a disabled routine that you delete by hand. Results come back as a branch or pull request, not as changed files in your checkout (README.md:80, 197).
- **Your repos have to meet its requirements.** That means a GitHub repo, `gh` logged in, the Claude GitHub App or `/web-setup`, Node 22.18 or newer, and `ANTHROPIC_API_KEY` unset.

**Better fit:** None I can confirm. The README says Claude Code has no supported way to read a cloud session's state from a terminal and cites an open issue for it ([anthropics/claude-code#97450](https://github.com/anthropics/claude-code/issues/97450)). I couldn't check whether that's still true, so look at that issue and the current Claude Code release notes first. If Claude Code now has this built in, use that instead of a third-party plugin that depends on an undocumented format.

I based this on the README, STRATEGY.md, the follow and launch docs, the hooks config and the changelog. I didn't run the tests or try a launch.
