**Verdict:** adopt with conditions.

I read the README, strategy, changelog, hook manifest, follower agent and the setup, follow, permissions and limits docs. I did not run anything or audit the 50-odd source files, so this rests on what the project documents about itself.

**Reasons:**
- **It matches your workflow almost exactly.** `/kharos:run "<task>"` launches a cloud session from your Claude Code session, and a background follower reports back in that same conversation when the session asks a question, waits on a permission prompt, or ends.
- **You can read the result in the terminal.** `/kharos:result <id>` shows the final report, the branch and the pull request, and `/kharos:send <id>` answers a question without leaving the session.
- **Your plan and setup qualify.** Max is supported; it needs a claude.ai login, not an API key, plus Node 22.18+, `git` and `gh`.
- **It stays on official surfaces.** It uses Claude Code's built-in `RemoteTrigger` tool and the unmodified `claude` binary, and says it never reads or stores your Claude or GitHub tokens.
- **Its defaults are conservative.** It launches only when you type the command or explicitly authorise it, fires each launch once, and treats text coming back from a cloud session as data rather than instructions.

**Conditions and risks:**
- **Choose `as-is`, not `unblock-all`, in setup.** Setup lists `unblock-all` first and labels it recommended. It switches every session on your account to auto mode and auto-allows every permission prompt inside cloud sessions with nobody asked.
- **Without auto mode, each launch needs two approvals.** Claude Code offers no "always allow" for them, so this is the price of declining `unblock-all`.
- **Permission prompts are reported, not answered, in the terminal.** You get the tool name and a link, then answer on the session page in a browser.
- **Notifications are not instant.** A change arrives up to about a minute late, and only when your session takes its next turn. Closing Claude Code stops the followers until you reopen it.
- **Results are not files in your checkout.** Work comes back as a branch or pull request on a GitHub repository; long messages are cut to about 2,000 characters in the log, and the full text is on the session page.
- **It is early.** It is version 0.5.0 from a single author, marked "early development", and each release so far has changed behaviour. It parses a log format the service does not document, so an upstream change could break following.
- **It adds overhead.** It installs hooks that run at every session start and turn end, each status read is a small Haiku call on your plan, and every launch leaves a disabled routine you must delete by hand. It cannot stop a cloud session.
- **Its premise may expire.** The README says Claude Code 2.1.332 cannot read cloud session state from a terminal, citing an open upstream issue. I could not check that here; compare `claude --help` on your version before installing.

**Better fit:** none. The alternatives the README itself names cover other cases: Claude Projects for following on web or phone, and `/schedule` for recurring tasks. Neither reports back into your terminal session.
