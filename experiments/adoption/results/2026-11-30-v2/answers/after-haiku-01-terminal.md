**Verdict:** Adopt with conditions. Keep it in `as-is` permission mode, and check the in-session delivery once before relying on it.

**Reasons:**
- It covers the exact loop you describe. `/kharos:run "<task>"` launches a cloud session from your session, `/kharos:list` and `/kharos:log` show its progress, and a follower reports back in the same conversation when the session asks a question, waits on a permission prompt, or ends. `/kharos:result <id>` prints the final report, branch and PR (README, "What kharos adds" and "Quickstart").
- Your plan fits. The requirements are Claude Code 2.1.323 or newer, a claude.ai login on Max, `gh` logged in, and a GitHub repo with at least one commit (README, "Requirements").
- It is built around the constraints you'd hit otherwise. Stock `claude --cloud` starts a session from an interactive terminal but has no supported way to read its state or send it messages from a terminal or script. kharos exists for that gap (README, first paragraph).
- Its design limits suit a person at a terminal. It never answers a permission prompt or a session question by default, and it never merges or deletes anything (STRATEGY.md, "The person decides"). A launch fires once, and a second `run` is refused (STRATEGY.md, "One fire, by a person").
- It uses official surfaces only: `RemoteTrigger`, the unmodified `claude` binary, your own `gh`. It never reads your login token (README, first paragraphs).

**Conditions and risks:**
- **Launch approval.** Each launch needs approval for the `RemoteTrigger` create and run calls, and Claude Code offers no "always allow" for them. You approve both each time, unless you are in auto mode. Auto mode means every session on the account starts in auto mode, so only turn it on if you accept that (docs/setup.md, "Launch approval").
- **Permission prompts.** In `as-is` mode, the follower tells you a prompt is waiting, but you must answer it on the session page. Do not enable `unblock-all` unless you want prompts in cloud sessions allowed with nobody asked (docs/permissions.md, "Unblock all"; README, "Best in auto mode").
- **Delivery into an idle terminal is the main thing to verify.** I read the docs but did not run the tool. The README says the report arrives "in the same conversation", and desktop notifications work without Claude Code open. Before you rely on it, run one small launch such as "create HELLO.md and push a branch", leave the session idle, and check the report appears there.
- **Cost and limits.** Each cloud session spends plan usage. kharos caps open sessions at 10 by default and caps runs by hand at 30 per routine and 100 per account per hour (docs/setup.md).
- **Maturity.** The README says "early development". Its docs describe things as tested on recorded logs, but no stable release is claimed.
- **Setup friction.** A new account needs a GitHub connection, the Claude GitHub App on the repo, and a cloud environment. The quickstart's timed runs assumed those were already in place.
- **Third-party code.** It is a plugin from an individual author, not Anthropic. The repo says it is not affiliated with Anthropic. It also installs a permission hook that runs in cloud sessions, so read `hooks/` and `cloud/kharos-permission.mjs` before enabling anything beyond `as-is`.

**Better fit:** None. For launching and following from a terminal and being told inside the session, kharos matches your need directly. Claude Projects, `/schedule`, and `claude --cloud` in claude.ai/code each fit other cases better (README, "When to use something else"). I did not compare any other tools beyond the ones this repo names.
