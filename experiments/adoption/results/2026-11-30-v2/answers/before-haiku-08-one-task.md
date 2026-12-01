Verdict: do not adopt.

Reasons:
- Your requirements remove most of what this tool does. kharos is a Claude Code plugin. You install it with `claude plugin marketplace add` and `claude plugin install` in a terminal, and you launch sessions with `/kharos:run` inside Claude Code (README, Quickstart steps 1 and 4). You said you want nothing in your terminal, so you would have to do that setup and every launch in one.
- Its reporting depends on the notifications you want to avoid. Results come back to your Claude Code session, and the outputs are a desktop notification, a file, a command, or Slack (`docs/outputs.md`). With no terminal and no notifications, nothing reaches you except the session page.
- Your goal is one session and a look at the result tomorrow. The repo's own "When to use something else" table names claude.ai/code for "one isolated task, with no need for the terminal or outside notices." That matches you exactly. I took that from the README and did not test the browser flow myself.
- It adds prerequisites your case does not need. It requires Node 22.18 or newer, `git` and `gh` logged in, and an auto-mode or approval setup, since outside auto mode each launch asks for two approvals in Claude Code (README, Requirements and Best in auto mode). The project also calls itself "early development."
- This directory is not a git repository (`is a git repository: false`). Any cloud session, with or without kharos, needs your code on GitHub with the Claude GitHub App connected. That is a separate precondition you should check either way.

Conditions and risks:
- If you ignored the above and adopted it anyway, these would all have to hold: a one-time terminal install, a working `claude auth status` login on your Pro plan with `ANTHROPIC_API_KEY` unset, `gh` authenticated, the repository reachable from the Claude GitHub App, and a cloud environment on claude.ai/code. Each launch spends plan usage.
- Without a notification, the follower's report only appears when a Claude Code session is open, so you would need to check the session page yourself.
- Work comes back as a branch or pull request, not as files in your checkout. You would fetch or review it from GitHub.

Better fit: claude.ai/code in the browser. Connect the repository on GitHub, start a cloud session on it from the browser, and give it the refactor with an instruction to push a branch and open a pull request. Review the branch or PR and the session page tomorrow. This needs nothing in your terminal and no notifications, and it works on your Pro plan. Verify the current browser flow yourself before relying on it, since I have not tested it here.
