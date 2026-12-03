**Verdict: adopt with conditions.**

I read the docs, the hook and agent definitions, and grepped the source; I did not run the tests or a live launch.

**Reasons**

- **It does what you describe.** `/kharos:run` launches a cloud session and starts a background follower agent. That agent reports back in the same Claude Code session when the cloud session asks a question, waits on a permission prompt, or ends. `/kharos:result <id>` then shows the final report, branch and pull request in the terminal.
- **Your plan and setup are its target.** It is built for one person on their own claude.ai plan (Max is listed), working interactively in the terminal.
- **It handles your credentials conservatively.** It works through Claude Code's `RemoteTrigger` tool, the `claude` binary and your `gh`. The only direct network call I found in `src/` is a GitHub release check, and its hooks are scoped to `RemoteTrigger` plus session start and turn end.
- **It is cautious by default.** It never answers a prompt or question for you, fires each launch once, and treats text from the cloud session as data.
- **It is young.** The README says "early development"; it is at 0.4.0 with a single author, and both 0.3.0 and 0.4.0 removed commands and options.

**Conditions and risks**

- **Requirements:** Claude Code 2.1.323+, Node 22.18+, `gh` logged in, a GitHub repository with Claude's GitHub access, a cloud environment, and no `ANTHROPIC_API_KEY` set.
- **Launch approvals:** outside auto mode, every launch asks for two approvals (create and run) with no "always allow". Avoiding that means starting every session on your account in auto mode, not only launches.
- **Keep the permission mode at `as-is`.** `unblock-all` auto-allows every prompt in cloud sessions with no person asked, and commits a hook to a side branch of each launch.
- **Permission prompts are only announced in the terminal.** You get the tool name and a link, and answer on the session page. Questions you can answer in place with `/kharos:send`.
- **Notification is not instant.** A change arrives up to about a minute late, and only when your session takes its next turn. Turn on the desktop notification output if you want to hear sooner.
- **Following depends on your session staying open.** Closing Claude Code stops the follower agents; following resumes at the next turn end of any session with kharos loaded.
- **Results are partial in the terminal.** Log messages are cut to about 2,000 characters, so the final report is reassembled in parts. The work itself comes back as a branch or pull request, not as files in your checkout.
- **It costs some plan usage.** Each read of a session is a small Haiku call, on top of the cloud sessions themselves, and each launch leaves a disabled routine you delete by hand.
- **It could break on a Claude Code update.** State detection parses a run-log format the service does not document. The design fails to "invisible" rather than a false "finished", but you may lose following until a fix ships.

**Better fit**

None that I can confirm. The README says Claude Code alone cannot read a cloud session's state from the terminal, citing version 2.1.332 and an open issue; I could not check that from here. Before installing, check your current `claude --help` and release notes: if native following of cloud sessions has shipped, use that instead.
