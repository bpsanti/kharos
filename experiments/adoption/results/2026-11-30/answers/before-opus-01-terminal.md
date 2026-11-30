**Verdict: adopt with conditions**

**Reasons**

- **It's built for exactly this.** `kharos` is a Claude Code plugin. `/kharos:run "<task>"` starts a cloud session, then runs a background follower in your current session. Like a local background subagent, the follower reports back when the cloud session asks a question, sits at a permission prompt, or ends (`docs/follow.md`). You can answer from the same session with `/kharos:send <id> "..."` and read the outcome with `/kharos:result <id>`.
- **Your plan qualifies.** It needs a claude.ai login on Pro, Max, Ultra, Team or Enterprise. API keys, Bedrock and Vertex don't work.
- **It only uses official Claude Code features.** It works through the built-in `RemoteTrigger` tool, the unmodified `claude` binary, and your own `git` and `gh`. It says it never reads or stores your login token and keeps only a hash of which account is logged in.
- **Its own docs list alternatives, and none fits you better.** The README's "When to use something else" table names kharos for "launching and following from the terminal." It points to `claude --cloud` only for single tasks that need no notices, and to Claude Projects for following work on the web, desktop or phone.
- **It's careful about spending usage and about the remote session's text.** Each launch fires exactly once, it never retries by itself, and a launch only happens when you type it. Text from the cloud session is treated as data and doesn't get fed to your local model as instructions (`STRATEGY.md`).

**Conditions and risks**

- **Your work has to be in a GitHub repo** with at least one commit. Claude also needs access to it, through the Claude GitHub App or `/web-setup`. Results come back as a branch or pull request, not as changed files in your checkout. You bring them in with `git fetch` or `claude --teleport`.
- **Setup:** Claude Code 2.1.323 or newer, Node 22.18 or newer, `gh` logged in, and `ANTHROPIC_API_KEY` must not be set. You run `/kharos:setup` once per account and repo.
- **Permission prompts still need you in the browser.** kharos tells you the tool name and gives you the session link, but you answer the prompt on the session page. Its "unblock-all" mode can remove that step, but it also switches every session on your account to auto mode, including local ones. Choose the default `as-is` mode unless you really want that.
- **Notices aren't instant.** A change shows up about a minute after it happens, and only on your session's next turn.
- **Closing your terminal session stops its followers.** A hook restarts them as detached processes at the end of your next turn in any Claude Code session. `kharos health` can be run from cron to catch sessions nobody is following.
- **It adds work to every Claude Code session you run.** The Stop and SessionStart hooks fire in all your sessions, and every status check runs a small Haiku `claude -p` call. Those calls cost fractions of a cent each, but they draw on your plan usage on top of the cloud sessions themselves.
- **Some cleanup is manual.** Each launch leaves a disabled routine that you have to delete by hand from its web page. kharos also can't stop a cloud session, only ask it to stop.
- **It's young.** It's at version 0.4.0, labelled "early development," maintained by one person and not affiliated with Anthropic. It has removed features in minor releases (0.3 and 0.4 both did). Some of what it reads from session logs isn't a documented format and could break. When that happens it shows the session as `invisible` rather than reporting a wrong state.
- **What I didn't check:** I read the README, strategy, docs, changelog, package.json and hooks. I didn't run the tests, audit the source, or confirm that the published `bpsanti/kharos` matches this directory.

**Better fit:** None. If you don't need notices in your session, plain `claude --cloud "<task>"` is simpler. For what you described, kharos is the closest fit.
