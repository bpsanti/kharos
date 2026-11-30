Verdict: do not adopt.

**Reasons:**
- **It solves a problem you don't have.** kharos exists so a terminal or script can launch a cloud session and then read its state, replies and end (README, "What kharos adds"). You want to hand off one refactor, look at it on the web tomorrow, and use no terminal and no notifications. The session page on claude.ai/code already shows the status, the log and the result.
- **The part you'd rely on isn't kharos's.** The README's own table says claude.ai/code or `claude --cloud "<task>"` fits "one isolated task, with no need for the terminal or outside notices." That is your case, and the README points elsewhere for it.
- **The setup is far heavier than one task justifies.**
  - It needs Claude Code 2.1.323 or newer, Node 22.18 or newer, `git` and a logged-in `gh`.
  - It needs the plugin installed and `/kharos:setup` run once per account and repository.
  - It needs a GitHub repository with at least one commit.
  - Its quickstart timings (6 to 8 minutes) were measured only on an account that already had GitHub, an environment and auto mode set up.
- **Its default launch flow means approving prompts at the keyboard.** Each launch makes two `RemoteTrigger` calls, `create` and `run`, and Claude Code asks you to approve both with no "always allow". The follower also runs a Bash command that may need approval. The README's fix is auto mode for the whole account ("unblock all"), which changes how every session on your account starts. That is a large change for a one-off trial.
- **Its main output is aimed at your terminal.** The follower reports back inside your Claude Code session. You said you don't want that.

**Conditions and risks:**
- The cloud session itself needs the same things with or without kharos:
  - a GitHub repository with a commit;
  - GitHub access for Claude, through the Claude GitHub App or `/web-setup`;
  - a cloud environment on claude.ai/code.
- Whichever route you take, the cloud session spends your Pro plan usage, and its work comes back as a branch or pull request, not as files in your checkout. A large refactor may use a lot of your allowance.
- If you adopted kharos anyway:
  - Choose `as-is` at the permission question and do not pick `unblock-all`. The latter switches every account session to auto mode and allows cloud permission prompts with nobody asked.
  - Without auto mode, expect to approve the prompts when you launch.
  - Prompts inside the cloud session would still wait for you on the session page.
- The project says it is in early development, and its README notes some setup paths haven't been timed, such as a new account that has to connect GitHub and create an environment.
- I read the docs only. I did not run the tool or check its claims against Claude Code's current behaviour.

**Better fit:** Use claude.ai/code directly, or `claude --cloud "<task>"` if you ever do have a terminal. Both come from the README's own "one isolated task" row. In your browser you pick the repository and environment, describe the refactor, and check the session and any pull request tomorrow. Nothing extra to install, no plugin, no auto-mode change.
