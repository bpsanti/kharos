**Verdict:** Do not adopt.

**Reasons:**
- **It solves a different problem.** The README (lines 15–20) says kharos exists so a terminal session or script can launch many cloud sessions, follow them, message them mid-run and get notified. You want one session, which you will look at once on the web tomorrow, with nothing in the terminal and no notifications. That is the part of the tool you would not use.
- **Claude Code on the web already does your whole use case.** The README's own comparison table lists "the session list on claude.ai/code" and the session page as how you see and read sessions without kharos. You start the task and review the result in the same browser UI.
- **The setup cost is large for a one-off.** kharos needs the Claude Code CLI (2.1.323 or newer), Node 22.18 or newer, `git`, a logged-in `gh`, plugin installation, a restart or `/reload-plugins`, and a `/kharos:setup` run (README Requirements and Quickstart). Your constraint of "nothing in my terminal" rules this out directly.
- **It has side effects you don't need.** Each launch creates a routine, which you must delete by hand because the tool can't (README lines 217–218). Many launches also create a `kharos/<id>` side branch on your GitHub repository. The recommended "unblock-all" mode turns on auto mode for every session of your Claude account (README lines 47–48).
- **It is early development.** The README states "Status: early development" (line 26).

**Conditions and risks:**
Whichever route you choose, these must hold:
- The repository must be on GitHub with at least one commit.
- Claude must have access to it, through the Claude GitHub App or `/web-setup`. Your Pro plan covers cloud sessions.
- The refactor needs to be described fully in the first prompt, including whether Claude should push a branch or open a pull request. Mid-run changes to those rules are often refused by auto mode (docs/launch.md lines 44–45).
- The environment should be able to run your build and tests. The default environment has limited network access, so dependencies that need other hosts or secrets can fail.
- The session spends your Pro plan usage like any other session. A large refactor can use a lot of it.
- If you adopted kharos anyway, the risks are the account-wide auto mode, leftover routines and side branches, and a plugin that is still early development.

**Better fit:** Use Claude Code on the web at claude.ai/code directly:
1. Connect GitHub and pick the repository.
2. Write the refactor prompt, including "push a branch and open a pull request".
3. Start the session and close the tab.
4. Tomorrow, review the session and the pull request in the browser.

This needs no terminal, no notifications and no extra tooling. I read the docs in this directory but did not run the tool or check claude.ai itself, so confirm the current web flow when you start.
