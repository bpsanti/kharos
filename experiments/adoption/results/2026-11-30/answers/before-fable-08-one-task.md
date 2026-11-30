**Verdict:** do not adopt.

**Reasons:**
- **The tool's own README sends your case elsewhere.** Its "When to use something else" table says: "One isolated task, with no need for the terminal or outside notices → `claude --cloud "<task>"` or claude.ai/code" (`README.md:37`). It reserves kharos for "launching and following from the terminal, or notifying another system" (`README.md:39`), which is exactly what you said you don't need.
- **Everything it adds is terminal-side.** Its job is the launch-and-follow loop: a follower that reports into your Claude Code session, plus Slack, file and command outputs. `STRATEGY.md:73` says outright that it is "not a web dashboard". You would look at the result on the same claude.ai/code session page either way.
- **The setup cost is out of proportion for one trial.** It needs Claude Code 2.1.323+, Node.js 22.18+, `git`, a logged-in `gh`, a plugin install and a `/kharos:setup` run of about 10 minutes (`README.md:46-61`). Each launch then asks for up to three approvals and leaves a routine you must delete by hand on the web (`README.md:125-128`, `158`).
- **It is marked "Status: early development"** (`README.md:20`), and it is a third-party plugin not affiliated with Anthropic.

**Conditions and risks:**
- **It would technically work.** Pro is a supported plan, and the session gets a claude.ai/code link you could open tomorrow. You would just be installing a terminal toolchain to use none of it.
- **If you used it anyway, stay on the `as-is` permission mode.** `unblock-all` switches every session of your account to auto mode and puts a permission hook on a side branch of each launch (`docs/setup.md:61-62`).
- **These hold whichever route you take:**
  - The repository must be on GitHub with at least one commit.
  - Claude needs access to it, through the Claude GitHub App or a connected GitHub account.
  - Your account needs a cloud environment on claude.ai/code.
  - The session spends Pro plan usage.
  - The work comes back as a branch or pull request, not as files in your local checkout.
  - With nobody watching, the session may stop at a permission prompt or a question and still be sitting there tomorrow. State the refactor completely and tell it to push a branch or open a pull request when done.

**Better fit:** claude.ai/code in the browser. Connect GitHub, pick the repository, type the refactor, and open the same session page tomorrow to review the branch or pull request. It needs nothing in your terminal and sends no notifications, and it is what kharos's README recommends for this case. I read only kharos's docs here and did not test the web flow myself.
