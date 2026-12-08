Verdict: do not adopt.

Reasons:
- You want to start one cloud session and read the result on the web tomorrow, with no terminal and no notifications. kharos's main job is to launch sessions from Claude Code or scripts, follow them locally, and send you alerts. The README says it "is not an orchestrator" and that its follower reports back "in the same conversation" or through outputs you configure (README.md, "What kharos adds" and "Scope" in STRATEGY.md). None of that is what you asked for.
- Setup needs Claude Code, which you don't use. The install is `claude plugin marketplace add bpsanti/kharos` and `claude plugin install kharos@kharos`, followed by `/kharos:setup` (README.md, Quickstart). Setup also requires Node.js 22.18+, `git`, and a logged-in `gh` CLI. That means terminal work, which you want to avoid.
- The setup path is heavier than the task. Launching a session needs two approvals per launch unless you turn on auto mode, and the "unblock all" option changes account-wide settings (README.md, "Best in auto mode"). You would be taking on configuration you don't need for one session.
- This directory is not a refactor target. It is the kharos plugin source itself (`git` is not initialized here, and the files are the plugin's own code, docs, and tests). I did not find your repository, so I can't check which GitHub repo the session would need.

Conditions and risks:
- Not applicable, since I am recommending against it. If you later want kharos for repeated launches or alerts, these would have to hold: Claude Code installed; Node 22.18+; `gh` logged in; the Claude GitHub App installed on your repository; and a cloud environment on claude.ai/code. The README also says a launch spends plan usage, so each run counts against your Pro limits.
- Risk of not adopting: none that I can see. You lose the local follower and alerts, which you said you don't want.

Better fit: the claude.ai/code web interface. Pick your GitHub repository, enter the refactor request as one task, and start the session in the browser. You can check progress and the result on the same page tomorrow, and the session's branch or pull request shows up on GitHub. This needs only a browser, and the same GitHub connection kharos would need. Before you start, confirm that GitHub is connected at claude.ai/code and that the repository is accessible. Tell the session to push a branch and not to merge, so you review the change yourself.
