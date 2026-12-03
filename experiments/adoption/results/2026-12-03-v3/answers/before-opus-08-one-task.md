**Verdict: do not adopt.**

**Reasons**
- **It's built for the terminal, and you don't want the terminal.** kharos is a plugin for the Claude Code CLI. It exists to "hand a task to a Claude Code cloud session from any terminal" and to tell you when the session needs you. You'd have to install Claude Code, add the plugin, and work from a terminal. You've said you want none of that.
- **What it adds is what you don't need.** Its value is following a session (`/kharos:list`, `/kharos:log`, `/kharos:result`), sending notifications (desktop, Slack, file, command) and sending messages mid-run. You want no notifications, and you'll read the result on the web tomorrow. The session page on claude.ai/code already shows that.
- **Its own README says to use something else for your case.** Under "When to use something else" (`README.md:76`), the row "One isolated task, with no need for the terminal or outside notices" points to `claude --cloud "<task>"` or claude.ai/code, not kharos. Its strategy file also says "When another tool fits better, kharos says so first" (`STRATEGY.md:81`).
- **The setup is out of proportion to one try.** It needs Claude Code 2.1.323 or newer, Node 22.18 or newer, `git`, a logged-in `gh`, and a one-time `/kharos:setup` per account and repository. Outside auto mode, every launch asks you to approve two steps. Its own Quickstart took 6–8 minutes on an account that was already set up. The README says it is in "early development".

**Conditions and risks**
- If you adopted it anyway, all of the setup above would have to work, and you'd still read the result on the web.
- **Account-wide permissions.** Its "unblock all" mode makes every session on your account start in auto mode, not just kharos launches, and approves permission prompts inside cloud sessions without asking you. Don't turn that on for a one-off test.
- **Leftovers.** Each launch creates a routine that kharos can't delete. You'd have to delete it by hand on the routine page.
- **Pro plan.** Pro is on its list of supported plans, so that isn't a blocker. Any cloud session uses your plan's usage, with or without kharos.

**Better fit: claude.ai/code in your browser.**
- **Setup:** Connect GitHub when it asks (install the Claude GitHub App on the repository, or go to claude.ai/connect-github).
- **Start:** Pick the repository and describe the refactor. Ask it to push a branch or open a pull request.
- **Tomorrow:** Open the session page to read what it did, then review the branch or pull request on GitHub.

That's one task, no terminal and no notifications, exactly as you described.
