**Verdict:** Do not adopt.

**Reasons:**
- **You don't want what this tool does.** kharos (an early-development Claude Code plugin) is built to launch cloud sessions from a terminal, follow them, and alert you when one needs you or finishes. You want nothing in your terminal and no notifications. Without those, kharos adds nothing to your case.
- **Its own README points you elsewhere.** The "When to use something else" table in `README.md` names your exact case: "One isolated task, with no need for the terminal or outside notices" → use `claude --cloud "<task>"` or claude.ai/code. `STRATEGY.md` also says that "when another tool fits better, kharos says so first."
- **The setup is too heavy for one try.** Its requirements include Claude Code 2.1.323 or newer, Node.js 22.18 or newer, `git`, a logged-in `gh`, installing the plugin, and running `/kharos:setup`. The quickstart takes about 10 minutes and has you approve `RemoteTrigger` calls. All of that is terminal work you said you don't want, for a single refactor.
- **It leaves cleanup behind.** Each launch creates its own routine, which you have to delete by hand on the routine page. It also keeps profile files locally. That's leftover state from a one-time experiment.
- **It wouldn't change the result.** With or without kharos, the work comes back the same way: a branch or pull request on GitHub, viewable on the session page. Going straight to the web gives you exactly that.

**Conditions and risks** (for the direct web route, and for kharos if you ever revisit it):
- Your Pro plan qualifies. The refactor uses your plan's usage like any other session, and a big refactor could hit your usage limit partway through.
- The repository must be on GitHub with at least one commit. Claude needs access to it, either through the Claude GitHub App or by connecting GitHub at claude.ai/code. If the repo belongs to an organization, only an owner can install the App.
- The session may stop on a question or a permission prompt while you're away. Without notifications, you'll only find out tomorrow, when you might see a paused session instead of a finished one. To reduce this, write a self-contained instruction, for example: "make reasonable choices, commit, push a branch, and open a PR."
- The result is a branch or PR, not files on your machine. You review it on GitHub or the session page.
- One edge case: kharos's README says a launch through kharos loads the repository's own hooks and `.claude/settings.json`. If your refactor depends on those, test whether a plain web session picks them up before reaching for kharos. For an ordinary refactor this shouldn't matter.

**Better fit:** Start the session directly at claude.ai/code in your browser. Connect GitHub, pick the repository, describe the refactor, and close the tab. Tomorrow, open the same page to see the session's summary and the branch or PR it pushed. This matches what you asked for exactly: browser only, no terminal, no notifications, no install, and nothing to clean up afterward.
