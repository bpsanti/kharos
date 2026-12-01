**Verdict: adopt with conditions.**

This is based on reading the docs, the plugin manifest, the hooks and a keyword scan of `src/`. I did not run the tests or a live launch.

**Reasons**

- **It matches your workflow point for point.** `/kharos:run "<task>"` launches a cloud session from your Claude Code session and starts a background follower. The follower reports in that same conversation when the session asks a question, waits on a permission prompt, or ends, and `/kharos:result <id>` prints the final report, branch and pull request.
- **Max plan is supported.** It requires a claude.ai login on Pro, Max, Ultra, Team or Enterprise. It refuses API keys, so `ANTHROPIC_API_KEY` must be unset.
- **It stays on official surfaces.** It uses the `RemoteTrigger` tool, the unmodified `claude` binary and your own `git`/`gh`. I found no handling of Claude or GitHub credentials in `src/`; the only outbound fetch is a release check against `api.github.com`.
- **Safe defaults.** Each launch fires once, text from the cloud session is treated as data, and by default it never answers a prompt or question for you.
- **Following is cheap.** Reads are small Haiku calls, described as a fraction of a cent each.

**Conditions and risks**

- **Launch approvals.** Outside auto mode, every launch asks you to approve two calls (`create` and `run`), with no "always allow", plus possibly the first `kharos wait`. The smooth path is running your account in auto mode, which affects every session, not only launches.
- **Pick `as-is` at setup, not `unblock-all`.** `unblock-all` auto-allows every permission prompt inside cloud sessions and commits a hook to a side branch of each launch. You want to be told about prompts, and `as-is` does that.
- **You are told about prompts, not able to answer them in the terminal.** Permission prompts are answered on the session web page. Only questions are answered in the session, with `/kharos:send`.
- **Notifications are not instant.** A change arrives up to about a minute late, and only when your session takes its next turn. Closing Claude Code stops the followers until a later session restarts them.
- **Results are a branch or pull request, not files in your checkout.** You fetch the branch or use `claude --teleport`.
- **Prerequisites.** Claude Code 2.1.323+, Node 22.18+, `gh` logged in, a GitHub repository with Claude's GitHub access, and a cloud environment, set up once per account and repository.
- **Maturity.** It is version 0.4.0, marked "early development", by a single author, and 0.3 and 0.4 both removed commands and options. It installs hooks that run on every turn end and session start.
- **Fragile dependency.** It parses a run-log format the service does not document. If that changes, sessions show as `invisible`, not falsely finished, but following breaks until it is updated.
- **Other limits.** It cannot stop a cloud session or show what one cost, and each launch leaves a routine you delete by hand on the web.

**Better fit**

None that I can confirm. The README says Claude Code alone cannot read a cloud session's state from a terminal, citing Claude Code 2.1.332 and an open issue; I could not check that from here. Before installing, run `claude --help` on your current version and check whether cloud sessions can now be followed natively. If they can, use the built-in route and skip the plugin.
