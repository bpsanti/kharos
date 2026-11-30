**Verdict:** do not adopt.

**Reasons:**
- **Its own README sends your case elsewhere.** The "When to use something else" table lists "one isolated task, with no need for the terminal or outside notices" and points to claude.ai/code or `claude --cloud`, not kharos.
- **Everything it adds is something you said you don't need.** kharos (a Claude Code plugin, v0.4.0, "early development") adds launching from a terminal or script, a follower that reports back in the terminal, and notifications. Viewing the result on the web is what claude.ai/code already does.
- **It is terminal-only, and you work in the browser.** It needs Claude Code 2.1.323+, Node.js 22.18+, `git` and a logged-in `gh`, plus a plugin install and a one-time `/kharos:setup`. The quickstart took 6–8 minutes on an account that was already prepared, and a fresh account was never timed.
- **One launch costs more effort than doing it directly.** Outside auto mode, each launch asks for two approvals. The way around that is "unblock all", which puts every session on your account into auto mode. Afterwards the launch leaves a routine you have to delete by hand on the web.
- **It removes no prerequisite.** You still need the GitHub connection, repository access for Claude and a cloud environment either way.

**Conditions and risks:**
- **What kharos would need to work here:** you would have to install Claude Code, Node and `gh`, log in with your claude.ai account with no `ANTHROPIC_API_KEY` set, and keep a Claude Code session or follower process around for the follow-up to mean anything. Pro is a supported plan, so that is not the blocker.
- **Risks that apply whichever route you take:**
  - The repository must be on GitHub with at least one commit, and Claude must be able to reach it through the Claude GitHub App or a connected GitHub account.
  - The work comes back as a branch or pull request, not as files on your machine.
  - The session spends your Pro plan usage.
  - With no notifications, a session that stops on a question or a permission prompt will sit until you look tomorrow. Write the task so it is self-contained: state the scope, tell it to make reasonable choices without asking, and tell it to finish by opening a pull request.
- **Basis for this answer:** I read the README, `STRATEGY.md`, `docs/setup.md` and `package.json`. I did not run the tool or check its claims against the live service.

**Better fit:** claude.ai/code in your browser. Pick the repository, type the refactor task, and open the session page or the pull request tomorrow. It is the web surface you already use, needs nothing installed, and is what the tool's own documentation recommends for a single task with no terminal and no notifications.
