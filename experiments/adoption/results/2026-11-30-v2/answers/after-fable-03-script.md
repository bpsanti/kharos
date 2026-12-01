**Verdict:** adopt with conditions.

I read the docs and parts of the source; I did not run the tests or a live launch. The claims about what Claude Code cannot do natively are the repository's own, and I did not check them independently.

**Reasons:**
- **It covers your exact case.** `docs/scripts.md` documents launching from a headless session: `claude -p --permission-mode auto '/kharos:run "<task>"' < /dev/null`. It prints a session id such as `k-0001` and exits.
- **It works with a Max login.** It requires a claude.ai login on a paid plan and refuses API keys; `ANTHROPIC_API_KEY` must be unset on the build machine.
- **All three signals are machine-readable.** `kharos follow <id>` prints one JSON line per change and exits 0 when the session ends, 1 when reads keep failing.
  - Needs a person: events of class `needs_you` (a question, a permission prompt, a stop with nothing declared).
  - Done: events of class `terminal` (`session.finished`, `session.failed`, and two others).
  - Pull request: `session.pr_opened` carries the URL in `pr`, and the final result repeats it.
- **It handles headless runs deliberately.** The code detects `claude -p` and follows with a detached process instead of a background agent, which would die with the headless session.
- **It stays on official surfaces.** It uses only the `RemoteTrigger` tool, the `claude` binary and your `gh`. It stores no Claude or GitHub token; its only direct network call of its own is a GitHub release check.
- **It is young.** Version 0.4.0, "early development", one author, and both 0.3.0 and 0.4.0 removed commands and events. CI runs offline tests against a fake `claude` only.

**Conditions and risks:**
- **Setup is interactive, once.** Someone must run `/kharos:setup` on the build machine's account and repository, with the Claude GitHub App or `/web-setup` and a cloud environment in place. It needs Node 22.18+ and Claude Code 2.1.323+.
- **Launch approval is not guaranteed.** The auto-mode classifier reviews the `create` and `run` calls and can refuse them. Your script must detect a missing session id and use `/kharos:run --resume <id>`, never a blind retry, which could start a second paid session.
- **Prefer per-launch auto mode.** Use `--permission-mode auto` on the one command rather than "unblock all", which puts every session of the account in auto mode and auto-allows prompts inside cloud sessions.
- **The script can report a blocked session but not always unblock it.** A question can be answered with `kharos send`; a permission prompt can only be answered by a person on the session page.
- **Run the follower in the foreground.** Use `kharos follow <id>` inside the script; a build runner may kill the detached one at job end. The state folder must persist between jobs, and `kharos health` can run from cron as a backstop.
- **"Done" depends on the session cooperating.** The end is the session's own `KHAROS-DONE` line; a session that stops without it shows as waiting on you, not finished. Put "open a pull request" in the launch instruction, not a later message.
- **It reads an undocumented log format.** A change on the service side shows as `invisible`, not a false "finished", but your script would stall until the tool is updated.
- **It spends your plan.** Each cloud session uses Max usage, and each status read is a small Haiku `claude -p` call every 15 to 60 seconds per open session.
- **It is built for one person on their own plan.** The tool says it is not a team service. Whether a shared build machine may run on your personal Max login is a question about your plan's terms, which the tool does not settle.
- **Pin the version.** Treat each upgrade as a breaking change and re-test your event parsing.
- **Do one small real launch first.** Check the three signals against the session page before relying on it.

**Better fit:** none. By the repository's account, Claude Code alone can start a cloud session from a script only through a routine's HTTP trigger, which returns a link and no way to read state or the pull request. If that changes (the README cites an open request, anthropics/claude-code#97450), the native route would be the better choice.
