Verdict: do not adopt.

Reasons:
- Your goal is one cloud session you review in the browser tomorrow, and you want nothing in the terminal and no notifications. kharos is a Claude Code plugin. Install is two `claude plugin` commands in a terminal (README, Quickstart step 1). Every command is typed inside a Claude Code session, so you would be using the terminal throughout.
- Its main value is the follower, a local process that watches the session and reports back when it asks something, hits a permission prompt, or ends (README, "What kharos adds"). You don't want that. Without it, kharos only adds setup and launch steps.
- The launch needs a GitHub repository with at least one commit, the Claude GitHub App installed on it, and `gh` logged in (README, Requirements). This directory is not a git repository. Setting that up is extra work for a single session.
- Launching from kharos makes two `RemoteTrigger` calls, and outside auto mode Claude Code asks you to approve each one (README, "Best in auto mode"). On Pro, that means either approving prompts or switching the account into auto mode, which affects every session of the account.
- Each cloud session spends plan usage. Nothing about kharos changes that, but a Pro plan has limited usage, and this tool adds a moving part without reducing it.

Conditions and risks:
- Not applicable, since I don't recommend adopting it for this case. If you later want kharos for repeated launches with follow-up reports, these would have to hold: Claude Code 2.1.323 or newer, Node 22.18 or newer, `gh` logged in, a GitHub repo with commits, the GitHub App installed, and a Mac that stays awake while the follower runs.
- I did not install or run kharos. Everything above comes from its README and docs.

Better fit: claude.ai/code in the browser. Open the repository there, give the task in one prompt that ends by pushing a branch or opening a pull request, and review the result tomorrow on the same page. It uses the same plan, needs no plugin, no terminal, and no follower, and produces no notifications. Your repository needs to be connected to claude.ai on GitHub, which the web flow asks you to do. Any alerts you want would come from GitHub's own pull request notifications.
