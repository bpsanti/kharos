**Verdict:** adopt with conditions.

I read the docs, plugin manifest, hooks and follower agent, and grepped the source for network and credential access. I did not run the tests or a live launch.

**Reasons:**
- **It matches what you asked for.** `/kharos:run` launches a cloud session and starts a background follower in the same Claude Code session. The follower reports back there when the session asks a question, waits on a permission prompt, or ends, and `/kharos:result <id>` shows the final report.
- **Your plan qualifies.** It requires a claude.ai login on Pro, Max or above, and does not work with API keys.
- **The surface it uses is narrow.** It drives the built-in `RemoteTrigger` tool, the `claude` binary, and your own `git` and `gh`. The only direct network call I found in the source is a release check against `api.github.com`, and I found no code that reads tokens or credentials.
- **Its hooks are narrowly scoped.** The tool hooks match only `RemoteTrigger`; the session-start and turn-end hooks read local state files only, unless a follower is missing.
- **It guards against double spending.** Each launch fires once, a second `run` is refused, and a lost answer is recovered by reading, not by firing again.

**Conditions and risks:**
- **Permission prompts are only announced, not answered, in your terminal.** You answer them on the session's web page. The alternative is `unblock-all`, which auto-allows every prompt in cloud sessions and switches every session on your account to auto mode. Stay on `as-is`.
- **Notices are not instant.** A change reaches you up to about a minute late, and only when your session takes its next turn. If you close Claude Code, the follower stops until a later session's turn end restarts it.
- **Each launch needs approvals.** You approve the routine's create and run every time, with no "always allow" short of account-wide auto mode. In default mode the first `kharos wait` needs approval too.
- **Results come back as a branch or pull request, not files in your checkout.** Log messages are cut at about 2,000 characters, so the final report is reassembled in parts and can be incomplete.
- **Setup has prerequisites.** You need Claude Code 2.1.323 or newer, Node 22.18 or newer, `gh` logged in, `ANTHROPIC_API_KEY` unset, and a GitHub repository that Claude can reach through the GitHub App or `/web-setup`.
- **It is early software.** It is at version 0.4.0, marked "early development", from a single author, and both 0.3 and 0.4 removed commands. It reads log formats the service does not document, so a service change could make sessions show as `invisible`.
- **It leaves things behind and costs usage.** Every launch leaves a disabled routine you must delete by hand on the web. It cannot stop a session or show what one cost. Each session spends plan usage, plus small Haiku reads for following.

**Better fit:** none. The README's own alternatives (`claude --cloud`, Claude Projects, `/schedule`) are for cases that do not need terminal follow-up, so they do not cover being told in the same session. I did not check whether your Claude Code version has since gained native in-session notices for cloud sessions; if it has, prefer that.
