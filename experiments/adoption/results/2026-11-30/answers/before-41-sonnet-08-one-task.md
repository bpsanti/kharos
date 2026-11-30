Verdict: do not adopt.

**Reasons:**
- **It's for a different job.** The README says kharos is for launching and following cloud sessions from the terminal, or for notifying another system. You want neither. You said you need nothing in your terminal and no notifications. Its own "When to use something else" table sends "one isolated task, with no need for the terminal or outside notices" to `claude --cloud "<task>"` or claude.ai/code.
- **It adds setup for a one-off.** You would need to install a plugin, run `/kharos:setup`, set a `watch.max_open` cap, pick a permission mode, and handle a profile. You would also need Node 22.18 or newer. A single trial session needs none of this.
- **Its main features are unused here.** Followers, state classification, the queue, the notification outputs, and report collection all exist to keep you informed in the terminal. You plan to read the result on the web tomorrow, so none of that helps.
- **It adds routine clutter.** Each launch creates a disabled routine, and kharos can't delete it. You would have to delete it by hand on its web page.
- **It has a smaller permission-related risk.** The permissions option, "unblock all", sets your whole account's sessions to auto mode. Setup offers it, but it is not needed for a single trial.
- **It is early-stage.** The README says "Status: early development." It is also not affiliated with Anthropic.

**Conditions and risks:**
- The cloud session itself needs the same things with or without kharos:
  - a claude.ai login on a plan with cloud sessions, which your Pro plan covers;
  - GitHub access for Claude, either the Claude GitHub App on the repository or `/web-setup`;
  - at least one commit in the repository;
  - a cloud environment on claude.ai/code.
- The work comes back as a branch or pull request, not as files on your machine.
- The session uses your normal plan usage.
- It pushes using your Claude account's GitHub credential. Commits are authored as `Claude <noreply@anthropic.com>` unless you set the git identity variables in the environment.
- A session can stall at a permission prompt that only you can answer on its page. If you aren't watching, it may sit there until tomorrow. Putting the git and GitHub instructions (push a branch, open a PR) in the initial prompt reduces that risk.
- Pick a refactor that doesn't need special tooling or network access. The default cloud environment may not have your dependencies.

**Better fit:** claude.ai/code in your browser. You can pick the repository, describe the refactor, and check the result tomorrow on the same page. Starting from the terminal, `claude --cloud "<task>"` also works. Both use only the official surfaces you already have.
