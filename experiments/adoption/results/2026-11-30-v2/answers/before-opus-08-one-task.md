**Verdict: do not adopt.**

**Reasons**
- **It solves a different problem.** kharos is a Claude Code plugin whose job is to launch cloud sessions *from a terminal or script*, track their progress and notify you when one needs you or finishes (`README.md:14-16`, `STRATEGY.md:7`). You want none of that: no terminal and no notifications.
- **The README sends your case elsewhere.** Its "When to use something else" table says: "One isolated task, with no need for the terminal or outside notices → `claude --cloud "<task>"` or claude.ai/code" (`README.md:75`). The strategy also says "When another tool fits better, kharos says so first" (`STRATEGY.md:79`).
- **Setup needs a lot of terminal work.** You would need the Claude Code CLI 2.1.323+, Node.js 22.18+, `git`, the GitHub CLI (`gh`) logged in, a plugin install, `/kharos:setup`, and approval of two calls for each launch unless your account runs in auto mode (`README.md:84-95, 103-167`). Following the session also needs a local process running, which is the opposite of checking the web tomorrow.
- **Everything it adds goes unused for a one-off task.** Its extras are reading a session's state from a terminal, sending messages mid-run, queueing, Slack, file or desktop outputs, and following several sessions (`README.md:56-64`). Your session will be on claude.ai/code whether or not kharos launched it.
- **It's early software.** The README says "Status: early development" (`README.md:22`). Adding an unfinished third-party plugin for a single trial adds setup and moving parts and gives you nothing in return.

**Conditions and risks**
- If you adopted it anyway, all the requirements above would have to hold, and you would take on terminal setup and the extra moving parts for no benefit.
- One option is risky: "unblock all" (`/kharos:permissions` or setup's `unblock-all` mode). It makes every session on your account start in auto mode and lets prompts inside cloud sessions be allowed with nobody asked (`README.md:42-43`). If you ever install kharos, keep the default `as-is`.
- These apply whatever tool you use:
  - The session runs on your Pro plan's usage.
  - Claude needs GitHub access to the repository, through the Claude GitHub App or claude.ai/connect-github.
  - The repository needs at least one commit.
  - The result comes back as a branch or pull request on GitHub, not as files on your machine (`README.md:80`).
  - If the session stops to ask a question or wait on a permission prompt, it sits there until you answer it on the session page. Tomorrow you may find it paused rather than finished. To avoid that, give a clear, self-contained instruction that ends with "push a branch / open a PR".

**Better fit: claude.ai/code in your browser.** It's included with Pro, needs nothing installed, and matches how you already work. Connect GitHub, pick the repository, describe the refactor, close the tab, and come back tomorrow to the session page and the branch or PR it pushed. kharos's own README recommends this for your case.
