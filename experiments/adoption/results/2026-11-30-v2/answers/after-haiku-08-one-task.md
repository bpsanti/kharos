Verdict: do not adopt, for this case.

Reasons:
- The tool is a plugin for Claude Code, so it does not work from the claude.ai browser alone. Installing it means terminal commands (`claude plugin marketplace add bpsanti/kharos`, `claude plugin install kharos@kharos`), and the README's Quickstart says to start `claude` in a repository checkout. You want nothing in the terminal.
- Its main value is follow-up: it reports when a session asks something, hits a permission prompt, or ends, through desktop notifications, files, or Slack. You said you want no notifications, so most of what it adds would go unused.
- Its requirements go beyond your setup: Claude Code 2.1.323 or newer, Node.js 22.18 or newer, `git`, and the GitHub CLI (`gh`) logged in. Your Pro login is supported, but the rest is extra installation for one session.
- Setup defaults are not what you want. Outside auto mode, each launch needs two approvals inside Claude Code. The "unblock all" option makes every session on the account start in auto mode, which changes more than this one refactor.
- For one task you will look at tomorrow, a plain cloud session already covers it. The session's branch or pull request will be on GitHub whether or not kharos follows it.
- The README describes the project as "early development," so I would not build a routine around it for a single trial.

Conditions and risks:
- Only if you later want the follow-up behaviour: you would need Claude Code installed, the terminal steps above, `gh` and Node set up, a GitHub connection and Claude GitHub App access to the repository, and a cloud environment on claude.ai/code. Notifications and follow-up also depend on the machine staying awake and Claude Code's background processes running.
- Launches spend plan usage. Your Pro plan has a usage limit, so a large refactor could use a noticeable share of it.
- Whichever way you go, the refactor should land on a new branch, not on your main branch. Ask for a branch and a pull request so you can review the diff tomorrow.

Better fit: start the session directly on claude.ai/code. Connect GitHub in claude.ai if it is not already connected, pick the repository, write the refactor request, and tell it to push a branch and open a pull request. Check the session page or the pull request tomorrow. This needs no terminal, no notifications, and no plugin. I did not check the current claude.ai/code screens, so confirm the steps there.
