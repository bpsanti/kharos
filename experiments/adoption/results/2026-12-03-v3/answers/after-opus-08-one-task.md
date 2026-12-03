**Verdict:** Do not adopt.

**Reasons:**
- **It's built for the terminal, and you don't want anything there.** kharos is a Claude Code plugin that launches cloud sessions from a local terminal or script (`README.md:13-20`). Using it means installing Claude Code, Node.js 22.18+, `git` and the GitHub CLI, then adding the plugin and running `/kharos:setup` (`README.md:86-168`). You'd be setting up a whole local toolchain to do something the browser already does.
- **Its main value is notifications, which you've said you don't want.** Per its own comparison table (`README.md:59-69`), it adds four things: launching from a script, reading a session's state from a terminal, being told when a session needs you or finishes, and queuing many sessions. You want none of these. For your use, "see the sessions you launched" and "read what a session did" are both handled by claude.ai/code.
- **Its own docs point elsewhere.** The README's "When to use something else" table (`README.md:74-82`) lists kharos only for "launching and following from the terminal, or notifying another system". Its strategy file says, "When another tool fits better, kharos says so first" (`STRATEGY.md:82`).
- **It's an early, third-party tool.** The README says "Status: early development" and that it's not affiliated with Anthropic (`README.md:26`, `:336`). That's a poor trade for one try-out.
- **It wouldn't change where you read the result.** The work still comes back as a branch or pull request, and the session still lives on claude.ai/code (`README.md:84`). You'd end up on the same web page tomorrow.

**Conditions and risks (if you used it anyway):**
- Everything in the requirements list must hold: Claude Code 2.1.323+, a claude.ai login with no `ANTHROPIC_API_KEY` set, Node, a logged-in `gh`, GitHub access for Claude, and a cloud environment (`README.md:86-99`).
- Setup recommends "unblock-all" (`README.md:151`). That puts every session on your account into auto mode and approves permission prompts in cloud sessions without asking anyone (`README.md:47-48`). That's a big account-wide change for a single trial.
- If you don't turn on unblock-all, every launch needs two manual approvals in the terminal (`README.md:183`).
- Each launch creates a routine that the tool can't delete, so you'd have to delete it yourself on the web (`README.md:218`).

**Better fit:** Use Claude Code on the web directly at https://claude.ai/code, which your Pro plan includes:
1. Connect GitHub. The page prompts you, or you can install the Claude GitHub App on the repository.
2. Pick the repository, describe the refactor, and ask it to push a branch or open a pull request.
3. Close the tab. Tomorrow, open claude.ai/code to read the session, then review the branch or pull request on GitHub.

This needs nothing installed, sends no notifications and changes no account-wide permission settings, which matches what you asked for.
