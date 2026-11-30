**Verdict:** adopt with conditions. kharos is a compatible way to launch cloud sessions from your terminal, but it is not what makes your hooks run and it cannot guarantee "every session".

**Reasons:**
- **The hooks load because of the platform, not kharos.** The README lists your case as a kharos fit, but its own explanation is "a session on one repository loads them". `docs/permissions.md` says why: `.claude/settings.json` is part of the clone, so any single-repository cloud session reads it.
- **It does fit how you work.** It launches and follows cloud sessions from a terminal session, supports Team plans, and each kharos profile is one repository, so its sessions stay in the case where your settings load.
- **It leaves your settings alone by default.** In the default `as-is` permission mode it never changes the repository's `.claude/settings.json` or any branch you work on.
- **It only covers its own launches.** Sessions someone starts on claude.ai or by other means are outside it, so it enforces nothing across "every session".
- **It is young and third-party.** The README says "Status: early development" and that it is not affiliated with Anthropic.

I only read the repository's docs; I did not run anything or check its claims about Claude Code against the official documentation.

**Conditions and risks:**
- **Organisation settings can switch your hooks off.** If your Team's managed settings set `allowManagedHooksOnly`, no repository hook runs in any session, with or without kharos. `/kharos:doctor` warns about this.
- **A Team owner can disable cloud sessions or scheduled tasks.** Then the `RemoteTrigger` tool kharos depends on does not appear.
- **The linters must exist in the cloud environment.** The environment's setup script has to install them, and its network access has to allow that; otherwise the hooks fire but have nothing to run. Test this with one small launch.
- **Hooks come from the branch the session starts on.** A branch that edits `.claude/settings.json` changes what runs, so the hooks are a guard, not enforcement.
- **Stay on `as-is`, not `unblock-all`.** `unblock-all` starts each session on a side branch with an added commit that edits `.claude/settings.json` (the docs say other hooks stay). It also adds a hook that approves every permission prompt, can allow any `git push`, and sets your whole account to auto mode. Whether your push-refusal hook still wins against that is something I could not confirm from the docs.
- **Requirements.** It needs Claude Code 2.1.323+, Node 22.18+, `gh` logged in, and the Claude GitHub App or `/web-setup` for repository access. Each launch spends plan usage and returns a branch or pull request, not local files.

**Better fit:**
- **For launching:** none, if you want terminal launch plus follow-up notices. If you only need one-off tasks, the README itself points to plain `claude --cloud "<task>"`, which loads the same repository settings.
- **For the "must run in every session" guarantee:** not kharos, but two things alongside it:
  - **Organisation-managed settings on your Team plan.** Put the hooks there, since those reach every cloud session and no repository setting outranks them.
  - **GitHub branch protection on main.** This refuses pushes to main no matter what any session's hooks do.
