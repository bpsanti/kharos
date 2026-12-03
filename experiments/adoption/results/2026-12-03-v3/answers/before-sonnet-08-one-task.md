Verdict: do not adopt.

**Reasons:**
- **It solves a different problem.** kharos is for launching a cloud session from a Claude Code terminal and following it from there. It reports back to your terminal, to Slack, or to desktop notifications. You said you need nothing in your terminal and no notifications. You only want to hand off one refactor and read the result on the web tomorrow. That is the case its own README sends elsewhere: "One isolated task, with no need for the terminal or outside notices" points to `claude --cloud "<task>"` or claude.ai/code (README, "When to use something else").
- **The setup cost is far out of proportion for one run.** You would need to:
  - install the plugin and run `/kharos:setup`;
  - have Node 22.18 or newer, `git`, and a logged-in `gh`;
  - set a permission mode and a cap on open sessions.

  The README's own timed runs took 6 to 8 minutes, and only on an account that already had GitHub connected and an environment. A fresh account was not timed.
- **A launch needs a terminal session, and it needs approvals.** Outside auto mode you approve the `create` and the `run` at every launch, and there is no "always allow" for them. The alternative, "unblock all", puts every session of your account into auto mode and allows cloud permission prompts with nobody asked. That is a large change for a single trial.
- **The follower has nothing to do here.** Its job is to watch the session and report. You will read the result on the web yourself, so you would pay for the machinery without using it.
- **The project is early.** The README says "Status: early development", and some of the strategy features are marked as not built yet.

**Conditions and risks:**
- Whichever route you take, the cloud session needs the following:
  - GitHub connected to your Claude account, with the Claude GitHub App or `/web-setup` giving access to the repository;
  - a repository with at least one commit;
  - a cloud environment.

  Pro supports cloud sessions.
- The work comes back as a branch or pull request, not as files in your checkout. Put any push or pull request instructions in the first prompt. The kharos docs warn that changing the rules mid-run can be refused by the auto mode classifier.
- The session uses your Pro plan usage, and a large refactor may use a lot of it.
- If you did use kharos, the risks are:
  - the account-wide auto mode of "unblock all";
  - a routine left behind on claude.ai that you have to delete by hand;
  - a public repository, where the pull request can publish the session link.
- I did not run any of this, so the timings are the project's own claims.

**Better fit:** Use claude.ai/code directly. Pick the repository, paste the refactor instruction, tell it to push a branch or open a pull request, and check the session page tomorrow. If you later want terminal launches without the follower, `claude --cloud "<task>"` does that. It needs no plugin, only Claude Code in an interactive terminal.
