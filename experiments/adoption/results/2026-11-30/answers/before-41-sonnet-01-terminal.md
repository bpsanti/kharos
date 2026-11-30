**Verdict:** Adopt with conditions.

**Reasons:**
- **It matches your request closely.** It is a Claude Code plugin. `/kharos:run` launches a cloud session and starts a background Haiku follower agent in your session. That agent reports when the session asks a question, waits on a permission prompt, ends or fails. `/kharos:result` then shows the outcome. This is the launch, keep-working, get-notified, read-the-result loop you described (README, docs/follow.md).
- **It fits your plan and setup.** It needs a claude.ai login on Pro, Max, Team or Enterprise, so Max qualifies. It uses only the built-in `RemoteTrigger` tool and the unmodified `claude` binary, and it never stores or relays your login or a token (README, STRATEGY.md).
- **The design is careful about paid actions.** Each launch fires exactly once. Each launch gets its own disabled routine, and a second `run` is refused. It does not answer permission prompts or questions on your behalf by default. Session state comes from code rules tested on recorded logs, and unreadable state is never treated as "finished".
- **It has real tests.** The repo has tests, fixtures and a CI workflow.

**Conditions and risks:**
- **The project is early.** The README says "early development" and the changelog is at 0.4.0. 0.4.0 removed several options, so expect more breaking changes. I read the code paths only through the docs and did not run the tests or the plugin.
- **I could not verify the platform assumptions.** I didn't check that your Claude Code is 2.1.323 or newer, that `RemoteTrigger` appears for your account, or that Node is 22.18 or newer. `/kharos:doctor` checks these.
- **Repository requirements.** Cloud sessions need GitHub access through the Claude GitHub App or `/web-setup`, and the repo needs at least one commit. They also need a cloud environment on claude.ai/code. `ANTHROPIC_API_KEY` must be unset, or the login is bypassed.
- **Permission prompts are not answered from your terminal.** The notice names the tool and a category, and you answer on the session page in the browser. Only the opt-in "unblock all" removes those prompts. It writes a permissive permission hook onto a side branch of each launch. It also switches every session on your account to auto mode, not just kharos launches. I'd start with `as-is` and turn it on only if the prompts really get in the way.
- **Every launch asks for approval.** Claude Code gives `RemoteTrigger` no "always allow". Hands-free launching requires auto mode.
- **Latency.** A change reaches you within about a minute, and only when your session takes its next turn. Closing Claude Code stops the follower agents. The Stop hook only restarts them as follower processes at the end of your next turn, so you can miss notices while the terminal is closed.
- **Cost.** Every session uses plan usage, and kharos cannot show what a session spent. Reads cost a fraction of a cent each.
- **Cleanup is manual.** Each launch leaves a disabled routine that kharos cannot delete, so you delete it on the web. Kharos also cannot stop a cloud session. At most it asks the session to stop, and the page is the real stop.
- **Results come back as a branch or pull request**, not as files in your checkout. Replies and final reports come from log text truncated to about 2000 characters per message.
- **It adds hooks to your sessions.** It installs hooks on `RemoteTrigger`, SessionStart and Stop, and it can spawn detached follower processes. Read `hooks/hooks.json` and `scripts/kharos` before installing.

**Better fit:** None that I can recommend from this directory. The README itself points to `claude --cloud "<task>"` or claude.ai/code for a single task that doesn't need the terminal or notices. It points to Claude Projects for related streams followed on the web, desktop or phone. I didn't verify those claims. Neither gives you in-terminal notices, which is the reason to use kharos here. Before committing, try one low-stakes launch on a throwaway repo and check that the notices actually arrive in your session.
