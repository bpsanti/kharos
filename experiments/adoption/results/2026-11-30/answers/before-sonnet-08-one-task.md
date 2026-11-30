Verdict: do not adopt.

**Reasons:**
- **It is a terminal tool, and you want none.** kharos is a Claude Code plugin. It launches cloud sessions from a terminal session, follows them and notifies you (README lines 13–14). You said you need nothing in your terminal and no notifications, so its whole purpose (launch-and-follow, events, a follower) goes unused.
- **The README says this case belongs elsewhere.** Its "When to use something else" table (line 37) lists "One isolated task, with no need for the terminal or outside notices" and points to `claude --cloud "<task>"` or claude.ai/code. That is your case.
- **The setup cost is large for a single try.** You would need Claude Code 2.1.323 or newer, Node 22.18 or newer, `git` and a logged-in `gh`. You would also need the plugin installed, `/kharos:setup` run, and about 10 minutes of Quickstart (README lines 44–61). You would do all of that just to run one session.
- **The tool adds nothing you would use.** You will read the result on the web tomorrow, which is the one thing it leaves to the web. The README states that the work comes back as a branch or a pull request either way (line 42).
- **The strategy rules out your case.** STRATEGY.md says the tool exists so a person can learn "without watching" when a session needs them, is stuck or is done. You are not asking for that.

**Conditions and risks:**
- The cloud session itself needs the following, with or without kharos:
  - a GitHub repository with at least one commit;
  - the Claude GitHub App installed on it, or `/web-setup`;
  - a cloud environment on claude.ai/code.
- Cloud sessions spend your Pro plan usage, and the result is a branch or pull request, not changes in your checkout. A large refactor on Pro could hit usage limits, so pick a well-scoped one.
- Permission prompts stay on by default. A session that stops on one waits for you, and nothing alerts you. Write the task so it needs few approvals, and tell it to push a branch.
- kharos is marked "early development". It adds a failure surface (Node version, `gh` login, plugin state) that has nothing to do with whether your refactor works.
- I only read the README and STRATEGY.md. I did not read the source or run anything.

**Better fit:** Start the session directly on claude.ai/code in your browser. Pick the repository, paste the refactor instruction and ask it to push a branch, then review the result tomorrow. The README also names `claude --cloud "<task>"` for the terminal. You said you don't want that, so the browser is the better fit. It needs no plugin, Node or `gh`, and it matches your plan and your use of claude.ai.
