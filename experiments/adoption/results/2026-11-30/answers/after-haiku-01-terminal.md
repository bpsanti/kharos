**Verdict: adopt with conditions.** I read the README, STRATEGY, and the docs on states, follow, and permissions. I did not install the plugin or run its tests, so this rests on the documentation.

**Reasons**

- It covers the workflow you described. `/kharos:run` launches a cloud session and starts a background follower in your current Claude Code session. The follower reports back there when the session asks a question, waits on a permission prompt, or ends. You then read the result with `/kharos:result <id>` and answer questions with `/kharos:send`.
- Your plan fits. The requirements list a claude.ai login on Max, and it rejects API keys, so the launches use your plan rather than API billing.
- It uses only official surfaces: the `RemoteTrigger` tool and the unmodified `claude` binary. It does not read or store your token. Its design also keeps a launch to one paid fire, with no automatic retries.
- Claude Code alone cannot do this. Its docs say `claude --cloud` only starts a session, and `-p` is refused. The project's own issue reference (anthropics/claude-code#97450) is the open request for headless start, read and stop of cloud sessions.

**Conditions and risks**

- **The reports arrive only when your session takes a turn.** The docs say a change reaches you within about a minute and then only "when your session takes its next turn." If you sit idle in the terminal, you will not see a notice until you type something. Plan on that.
- **Closing the Claude Code session stops the followers.** The cloud session keeps running, but nobody reads it until your next turn ends or you run `kharos follow <id> --detach`. A Stop hook restarts the followers at your next turn, and those restarts notify through the desktop, a file or a command, not in-session.
- **Permission prompts are not answered by kharos by default.** It alerts with the tool name and a link, and you answer on the session page. That is a break from "keep working" if the task hits a prompt.
- **Unblock all is account-wide.** It makes the hook allow prompts inside cloud sessions, and it sets every session of your account to start in auto mode, not just launches. It needs one confirmation and can be undone with `/kharos:permissions off`. Do not turn it on casually.
- **Outside auto mode, each launch needs two approvals** (`create` and `run`), and Claude Code offers no "always allow" for them. Expect to approve both each time unless your account is in auto mode.
- **Maturity.** The README says "early development," and the Requirements list a minimum Claude Code version (2.1.323). Check `claude --version` first. Keep one-off tasks in mind as well: each launch spends plan usage.
- **Scope limits.** It follows only sessions launched from the same login, it cannot stop a cloud session, and the work returns as a branch or pull request, not as files in your checkout.

To try it, run `/plugin marketplace add bpsanti/kharos` and `/plugin install kharos@kharos`, restart Claude Code, then run `/kharos:setup`. Keep the permission mode at `as-is` for the first run. Then launch one small task, such as the `HELLO.md` example in the README, and check that the report reaches your session.

**Better fit**

None, for this case. You want launch, follow and result in the same terminal session, and nothing else in the docs provides that. If you only need fire-and-forget, `claude --cloud "<task>"` is simpler, but it gives you no follow-up.
