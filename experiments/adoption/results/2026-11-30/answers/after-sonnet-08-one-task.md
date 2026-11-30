Verdict: do not adopt.

**Reasons:**
- **It adds nothing you need.** kharos launches cloud sessions from a Claude Code terminal session and follows them from there. That covers starting them from the terminal or a script, reading their state, and sending notifications. You said you need nothing in your terminal and no notifications. Its own README (`README.md`, "When to use something else") sends this case elsewhere: "One isolated task, with no need for the terminal or outside notices" goes to `claude --cloud "<task>"` or claude.ai/code.
- **It is more work than your task.** You want one refactor, checked on the web tomorrow. kharos needs a plugin install, Node 22.18 or newer, a logged-in `gh`, a `/kharos:setup` run, and a cloud environment. Its quickstart took 6–8 minutes on an account that was already set up. It has not been timed on a fresh account.
- **It needs Claude Code in a terminal.** Everything runs through `/kharos:*` commands. You use claude.ai in the browser, so you would be installing a CLI and a plugin only to reach what the browser already gives you.
- **Its safest settings are the ones you don't want.** Without auto mode, each launch asks for two approvals, and Claude Code offers no "always allow" for them. Its fix, "unblock all", puts every session on your account into auto mode and lets cloud sessions' permission prompts through with nobody asked. That is a lot to change for a single trial.
- **It is early.** The README says "Status: early development".

**Conditions and risks:** I recommend against it, but if you adopted it anyway:
- You would need Claude Code 2.1.323 or newer, `ANTHROPIC_API_KEY` unset, a claude.ai Pro login, Node, `gh`, and a GitHub repository with at least one commit.
- Claude would need access to the repository, through the Claude GitHub App or `/web-setup`.
- The risks are the two approvals per launch, the account-wide auto mode if you choose unblock all, and the extra setup.

The risks below apply to any cloud session, not only kharos:
- The refactor comes back as a branch or pull request on GitHub, not as files in your checkout.
- It uses your plan usage.
- The repository must be on GitHub, and a cloud environment must exist. Claude Code creates a first one if you have none.

**Better fit:** Start the session at claude.ai/code. Pick the repository, give it the refactor, and look at the branch or pull request tomorrow. This is the route the README itself names for this case. I did not check whether the web flow works the same way on a Pro plan, but the README lists Pro as supported. If you later want one stream of related tasks followed on the web, the README points to Claude Projects.
