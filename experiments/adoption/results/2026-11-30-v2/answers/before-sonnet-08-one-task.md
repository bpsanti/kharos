Verdict: do not adopt.

**Reasons:**
- **It solves a problem you don't have.** The README says kharos is for launching a cloud session from a terminal or script and getting its state and replies back. Its own table (README, "What kharos adds") says the extra value is `/kharos:list`, `/kharos:log`, `/kharos:result`, `/kharos:send`, queueing and follower notifications. You want none of those: no terminal, no notifications, and you'll read the result on the web.
- **Your goal is already covered by a built-in route.** The README's "When to use something else" table lists "One isolated task, with no need for the terminal or outside notices" and points to `claude --cloud "<task>"` or claude.ai/code. That matches your case exactly. kharos adds nothing to that path.
- **It is a Claude Code plugin, so it needs the terminal you want to avoid.** Install is `claude plugin marketplace add bpsanti/kharos`. Setup is `/kharos:setup` and launching is `/kharos:run`, all typed inside Claude Code. It also needs Node 22.18+, `git`, and a logged-in `gh`.
- **It adds setup and risk for a one-off.** The Quickstart mentions the Claude GitHub App or `/web-setup`, and an optional "unblock all" mode. The docs say unblock all switches every session of your account to auto mode and lets cloud prompts through with nobody asked. Without it, each launch needs two approvals that can't be made permanent (`docs/setup.md`, "Launch approval"). That is a lot of overhead for one trial.
- **The project says it is early.** The README says "Status: early development", and STRATEGY.md lists some behaviour as "accepted direction, not built yet".

**Conditions and risks:**
Your goal needs no kharos conditions. What your cloud session needs, with or without kharos:
- The repository is on GitHub with at least one commit.
- Claude can reach it through the Claude GitHub App or `/web-setup`.
- You have a cloud environment on claude.ai/code.
- The refactor can be checked in the cloud environment. Its dependencies must install there, and its tests must run if you want them to.

Risks:
- The session spends your Pro plan usage.
- The result comes back as a branch or pull request, not as changes in your checkout.
- Commits are authored as `Claude <noreply@anthropic.com>` unless you set the environment variables for it.
- If you did install kharos, don't pick `unblock-all` for a one-off. It changes your account-wide settings.

**Better fit:** Start the session from claude.ai/code in the browser. Pick the repository, describe the refactor, and check the branch or pull request tomorrow. This needs no terminal and no extra tooling. The README's `claude --cloud` route is the alternative if you ever do use a terminal.

I judged this from the README, STRATEGY.md and `docs/setup.md`. I did not read the source code or run anything.
