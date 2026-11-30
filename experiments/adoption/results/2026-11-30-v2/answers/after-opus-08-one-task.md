**Verdict: do not adopt.**

**Reasons:**
- **The tool's own README says you don't need it.** Its "When to use something else" table (`README.md:76`) says: "One isolated task, with no need for the terminal or outside notices → `claude --cloud "<task>"` or claude.ai/code." That's your situation: one refactor, no terminal, no notifications. The project's strategy also says that "When another tool fits better, kharos says so first" (`STRATEGY.md:81`).
- **It covers the part you don't want.** kharos is a Claude Code plugin. Its whole purpose is to launch cloud sessions from a terminal or script, follow them, and send alerts (`README.md:14-16`, `STRATEGY.md:7-11`). You'll check the result on the web tomorrow, and the session page on claude.ai/code already shows that. Nothing kharos adds is useful to you.
- **The setup costs a lot for one try.** You'd need the Claude Code CLI 2.1.323+, Node.js 22.18+, `git`, the `gh` CLI logged in, a plugin install, and `/kharos:setup` (`README.md:83-97`). All of it runs in a terminal, which you said you don't want. The project is also labelled "Status: early development."
- **It adds approvals, not fewer.** Unless your account starts sessions in auto mode, every launch asks you to approve twice (`create` and `run`), and following the session may ask for a third, for a Bash command (`README.md:42, 169-170`). The option that removes those prompts ("unblock all") puts every session on your account in auto mode and lets prompts inside cloud sessions through without asking anyone (`README.md:43-44`). That's a big tradeoff for one refactor.

**Conditions and risks:** This part is about doing it directly on claude.ai/code, because I don't recommend kharos here.
- Your Pro plan supports cloud sessions (`README.md:86`). The session uses your plan's usage like any other session, and a large refactor can use a lot.
- Claude needs GitHub access to the repository: either the Claude GitHub App installed on it, or GitHub connected through claude.ai. The repository needs at least one commit, and you need a cloud environment, which claude.ai/code creates if you don't have one.
- The result arrives as a branch or pull request on GitHub, not as changed files on your machine (`README.md:81`). Review it there before you merge.
- Risks: the session may stop to ask a question or wait on a permission prompt overnight. You'd find it waiting tomorrow rather than finished, and you'd answer on the session page. To make that less likely, give it a self-contained task and say how it should end, for example "commit to a new branch, push, and open a pull request."
- If your repository's own hooks or `.claude/settings.json` must load in the session, they load in any cloud session on that repository, whichever way you start it (`README.md:79`).

**Better fit:** Start the session yourself at claude.ai/code in your browser. Pick the repository, describe the refactor, and come back to the session page tomorrow for the summary, branch and pull request. It needs no install, no terminal and no notifications, and it's exactly what the kharos README recommends for this case.
