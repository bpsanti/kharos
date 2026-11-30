**Verdict:** Do not adopt, at least not for this need.

**Reasons:**
- **It solves a different problem.** kharos launches cloud sessions from the terminal, follows them, and notifies you (`README.md:13-16`). It does not make a repository's hooks run. A cloud session clones the repository, so it loads the committed `.claude/settings.json` with or without kharos. I'm going by Claude Code's documented behavior here and did not test it.
- **The README row doesn't support adopting it for this.** It lists "a repository whose own hooks and `.claude/settings.json` must load in the session" under kharos (`README.md:78`). That is true of any cloud session, including plain `claude --cloud` and claude.ai/code. It isn't something kharos adds.
- **It can't make hooks run in every session.** kharos only covers sessions it launches itself (`STRATEGY.md:75`). Sessions started from the web, desktop, phone, a teammate's terminal, or `claude --cloud` are outside it. Your requirement covers all of them.
- **It doesn't enforce the "refuse pushes to main" rule.** The hook does that, and kharos neither strengthens nor checks it. A hook in the repository also doesn't stop someone who bypasses it or works in a session where it isn't loaded.
- **Its main feature works against your setup.** "Unblock all" sets `permissions.defaultMode: "auto"` for the whole account and adds a permission hook on a side branch of each launch that allows prompts in cloud sessions (`README.md:42-43`, `docs/setup.md:61-65`). That loosens exactly the guardrails you want to keep. It is opt-in, and `as-is` leaves things alone, but then the tool does little for you.
- **It is early development** (`README.md:22`), and its own docs show friction on your plan. Each launch needs two manual approvals unless the account is in auto mode (`docs/setup.md:52-57`). A Team owner can also disable cloud sessions, which removes the `RemoteTrigger` tool kharos depends on (`README.md:87`).

**Conditions and risks:**
- kharos would only make sense if you separately want to launch and follow cloud sessions from the terminal and be notified. It would be a convenience for that, not a policy mechanism.
- If you try it, keep the permission mode at `as-is`. Check `/kharos:doctor` for the `permissions` and `managed hooks only` warnings (`docs/setup.md:127,130`).
- If your organization sets `allowManagedHooksOnly`, no repository hook runs in any session, kharos or not.
- A folder's `.claude/settings.json` that sets its own `defaultMode` overrides the account-level auto mode (`docs/setup.md:63`). Combined with unblock all, this makes the effective permission mode hard to predict.
- I did not read `docs/permissions.md` to see how the side-branch hook is merged with a repository that already has its own `.claude/settings.json` hooks. Read it before any trial.

**Better fit:** What you need is enforcement that doesn't depend on any one client:
- Keep the hooks committed in `.claude/settings.json`. Cloud sessions load them from the clone.
- Make "no pushes to main" a server-side GitHub rule (branch protection or a ruleset). A hook can be skipped, a GitHub rule can't.
- If you need hooks to apply to every session regardless of repository, use Claude Code's managed settings, which are available to Team/Enterprise organizations. Check the current docs for your plan.
- Run the same linters in CI as a backstop.
