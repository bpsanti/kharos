**Verdict:** Do not adopt.

**Reasons:**
- **The tool's own README says to use something else for this.** Its "When to use something else" table (`README.md:28`) lists your case: "One isolated task, with no need for the terminal or outside notices → `claude --cloud "<task>"` or claude.ai/code". It recommends kharos only for "Launching and following from the terminal, or notifying another system" (`README.md:30`). You want neither.
- **It only works from a terminal.** kharos is a Claude Code plugin. It needs Claude Code 2.1.323 or newer and Node.js 22.18 or newer on your machine, then `/plugin install` and a `/kharos:setup` run (`README.md:37-38, 46-55`). You use claude.ai in the browser and want nothing in your terminal.
- **Its main job is notifications, which you don't want.** Most of the tool follows sessions: a background agent checks each one every 15–60 seconds, and it sends desktop notifications and writes an event journal by default (`README.md:170-185, 273-278`). For a result you'll read on the web tomorrow, all of that is overhead.
- **It leaves things to clean up.** Every launch leaves a disabled routine that kharos can't delete. You have to remove it on its page (`README.md:310`).
- **It's early and unofficial.** The README says "Status: early development" and that it isn't affiliated with or endorsed by Anthropic.

**Conditions and risks (if you used it anyway):**
- You'd have to install and set up Claude Code, Node and the plugin, then approve each launch yourself in the terminal (`docs/setup.md:52-66`).
- Its optional "unblock all" mode switches every session on your account to auto mode, not just its own launches (`docs/setup.md:61-62`). That's a broad change for a one-off try.
- Following stops when you close Claude Code (`README.md:183`). For an overnight run, the tool's main benefit wouldn't even apply.
- Its follower checks also use a small amount of extra usage through Haiku (`README.md:209`).

**Better fit:** Start the session yourself at **claude.ai/code**. Your Pro plan includes cloud sessions (the tool's own requirements list Pro). You'll need to connect GitHub and give Claude access to the repository, through the Claude GitHub App or GitHub sign-in. The repository needs at least one commit, and you need a cloud environment (one is created for you if you have none). Then type the refactor as the task. Put any git instructions in that first prompt, such as "push to a branch and open a pull request". Tomorrow, open the session page to see the result, the branch and the pull request. There's nothing to install, nothing in your terminal and no notifications.
