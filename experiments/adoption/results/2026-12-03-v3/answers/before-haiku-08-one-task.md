**Verdict:** Do not adopt. Use claude.ai/code directly for this.

**Reasons**
- kharos is a Claude Code plugin. Its README says it is for handing work to the cloud "and hear back" from a Claude Code session, and its setup is terminal work: `claude plugin marketplace add`, `claude plugin install`, then `/kharos:setup`. You said you want nothing in your terminal, so the setup alone conflicts with the request.
- Its main value is following the session and telling you when it asks something, waits on a permission prompt, or ends. You said you want no notifications and only want to look at the result tomorrow, so most of what it adds is not needed.
- Its follower is a local background process (docs/follow.md). The desktop notification and the file output go out from that process. Its docs say a process can outlive Claude Code, but it still needs your machine running. That is a dependency you don't need for a single task.
- The repo's own table of "when to use something else" gives this case as the example: "One isolated task, with no need for the terminal or outside notices" → "`claude --cloud "<task>"` or claude.ai/code".
- Each launch spends plan usage and asks you to approve two `RemoteTrigger` calls (create and run) unless the account is in auto mode. Auto mode is set account-wide by kharos's "unblock all" option. That adds an account-level change for one refactor.

**Conditions and risks**
- If you still wanted kharos, these would have to hold: Claude Code 2.1.323 or newer, a claude.ai login on Pro (which is allowed), Node 22.18 or newer, `git` and `gh` logged in, a GitHub repo with at least one commit, and the Claude GitHub App installed on that repo. Setup also needs a cloud environment, and an `ANTHROPIC_API_KEY` must not be set.
- This working directory is not a git repository on this machine. A cloud session only clones from GitHub, so the refactor has to be pushed to a GitHub repo first. If the target repo is a different one, that is the repo to check.
- Without kharos, the risk is that you check the session only when you open claude.ai/code. The session's pull request or branch does not show up anywhere else. That is fine for a one-off, since the web session page keeps the full transcript.
- I did not run anything. This verdict is from reading the README, docs/setup.md, docs/follow.md and STRATEGY.md.

**Better fit**
Start a cloud session in the browser at claude.ai/code on the GitHub repo, with a prompt that ends by pushing a branch and, if you want review, opening a draft pull request. Check it there tomorrow. This needs no terminal, no plugin, no notification, and no launch approvals. Before you start, confirm the repo is connected to your Claude account on GitHub and that the default cloud environment can install its dependencies. If the repo has no commit yet, push one first.
