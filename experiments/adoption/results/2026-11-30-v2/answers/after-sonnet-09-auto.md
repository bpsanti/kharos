Verdict: adopt with conditions.

**Reasons:**
- **It does what you asked for, and the docs show how.** kharos is a Claude Code plugin. It launches cloud sessions from a Claude Code session or a script, follows them, and reports when one asks a question, waits on a permission prompt, or ends. Claude Code alone has no supported way to read a cloud session's state from a terminal or script (README, "What kharos adds").
- **Your auto-mode account is the setup it is built for.** The README says launches work best when the account starts in auto mode. Claude Code's classifier then reviews the `RemoteTrigger` `create` and `run` calls instead of asking you (`docs/setup.md`, "Launch approval"). Without auto mode you would approve two prompts per launch, and Claude Code offers no "always allow" for them. You already have auto mode, so you get unattended launches without turning on kharos's "unblock all" option.
- **The script path is documented.** `claude -p --permission-mode auto '/kharos:run "..."' < /dev/null` launches headlessly (`docs/scripts.md`). `kharos follow`, `kharos wait` and `kharos health` cover knowing when a session needs you. Outputs include a JSON-lines file, a desktop notification, any command, or Slack.
- **It looks careful about the risky parts.**
  - It claims to use only official surfaces and never to read or store your Claude or GitHub tokens.
  - It refuses a second `run` for the same launch, so a retry should not start a second paid session.
  - It lets an agent launch only when your instructions explicitly authorize it.
  - It has a large test suite and CI. I did not run the tests.

**Conditions and risks:**
- **Maturity.** The README says "Status: early development" and it is a third-party project, not affiliated with Anthropic. It depends on Claude Code internals such as the `RemoteTrigger` tool and the cloud log format. A Claude Code update could break it. Pin a version and run `/kharos:doctor` after updates.
- **The classifier can refuse a launch.** Auto mode is not a guarantee. If it blocks a `create` or `run`, the launch stops. After repeated blocks (3 in a row or 20 in a session), a prompt waits in the session for a person. For a truly unattended script, check the exit and `session.not_fired` events rather than assuming success.
- **A folder-level `permissions.defaultMode` overrides your account's auto mode.** Launches from such a folder will ask for approval again.
- **Cloud sessions can still stall on permission prompts.** These come from organization ask rules, repository ask rules, or tools that always ask. kharos reports the stall, but you answer it on the session page, never from a script.
- **Do not turn on "unblock all" casually.** It allows every prompt inside cloud sessions with no person asked, and starts every session of the account in auto mode. It is opt-in, and you do not need it for your goal. Choose `as-is` in setup.
- **Slack notices are limited.** With the default webhook option, Slack messages go out only from inside a Claude Code session. For notices with nobody at the keyboard, use the desktop notification, file or command outputs.
- **Other requirements.**
  - Claude Code 2.1.323 or newer, Node 22.18 or newer, `git`, and a logged-in `gh`.
  - A GitHub repository with at least one commit.
  - The Claude GitHub App or `/web-setup` for repository access, and a cloud environment on claude.ai/code.
  - `ANTHROPIC_API_KEY` must not be set.
  - On Team or Enterprise plans an owner can disable cloud sessions. You are on Max, so this is probably not an issue.
- **Cost.** Each launch spends plan usage. Follower reads run a small headless Haiku call, about a fraction of a cent each. Set `watch.max_open` to cap concurrent sessions.
- **Trial first.** Run the quickstart's one-line HELLO.md task before pointing a script at it.

**Better fit:** None, for this case. The README's own alternatives do not cover "launch headlessly and be told when a session needs me":
- `claude --cloud` works only in an interactive terminal and cannot read the session back.
- A routine's HTTP trigger launches a session but cannot read it.
- Claude Projects and `/schedule` fit different jobs.

If you only need fire-and-forget launches with no notifications, `claude --cloud` or a routine trigger is simpler and needs no third-party plugin.
