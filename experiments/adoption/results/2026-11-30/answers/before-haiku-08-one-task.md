Verdict: do not adopt. For this case, use claude.ai/code directly.

Reasons:
- You want nothing in the terminal, and kharos is a Claude Code plugin. Its README requires installing it with `claude plugin install` and running `/kharos:setup` and `/kharos:run` inside Claude Code in a terminal.
- Its follow-up depends on a local process. The follower is a background agent that lives as long as the local Claude Code session, or a detached `kharos follow` process. Closing your terminal stops it (`docs/follow.md`, "When the local session closes"). Its reports reach you through your local session or outputs such as desktop notifications, Slack, or a file. You said you want no notifications, so the main thing it would give you is the thing you don't want.
- The requirements are heavier than one browser session needs: Claude Code 2.1.323+, Node 22.18+, `git`, and an authenticated `gh`, plus setup that can write a commit into your repository if it has none.
- The directory I read is kharos's own source, not your repository. I did not check your repo's state, so I can't confirm setup would pass there.
- Your plan is supported (Pro qualifies), and a cloud session spends your plan usage either way. Nothing in kharos changes that cost.

Conditions and risks:
- Not applicable, since I recommend against it. If you still want it later, it would need Claude Code 2.1.323+, Node 22.18+, `gh` logged in, the Claude GitHub App or `/web-setup` for GitHub access, and a terminal left open or a detached follower running.
- Things that could go wrong with the direct route: the session may stall on a question or permission prompt that you only see when you open the page tomorrow, and it may not push a branch unless the prompt asks for one.

Better fit: claude.ai/code in the browser. Pick your repository, give one refactor prompt that ends with "commit on a new branch and push it; do not open a pull request", and check the session page tomorrow. This needs only your claude.ai login and the GitHub connection that claude.ai/code already asks for. It has no terminal and no notifications, and it matches "one isolated task" in the README's own table, which points to `claude --cloud` or claude.ai/code for that case.
