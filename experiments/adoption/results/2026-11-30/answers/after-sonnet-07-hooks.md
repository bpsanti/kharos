Verdict: **Do not adopt**, at least not for this need.

**Reasons:**
- **It doesn't deliver what you need.** Your hooks live in the repository's `.claude/settings.json`. A cloud session clones the repository and loads that file by itself. kharos adds nothing to that. Its README lists "a repository whose own hooks must load" as a use case, but it only means that a session launched on a repo loads that repo's settings. Claude Code already does this.
- **It solves a different problem.** kharos is a plugin that launches cloud sessions from a terminal session or a script. It then follows them, lets you message them, and notifies you (README, "What kharos adds"). It does not enforce hooks in "every Claude session". It only covers sessions that kharos launches. Sessions started on claude.ai/code, from other terminals or by teammates are not covered.
- **It works against your push-to-main guard.** The "unblock all" mode sets your whole account to auto mode. It also installs a permission hook on each launch's side branch that allows every permission prompt in cloud sessions, "of any tool" (`docs/permissions.md:153`). A `deny` rule still blocks, but your guard is a hook. The docs note that a `PreToolUse` hook can't get past an ask rule. They also give `git push:*` as an example of a broad allow rule that covers `git push origin main`. This undermines the control you want to enforce.
- **It adds setup and dependencies.** It needs Node 22.18 or newer, the `gh` CLI, the Claude GitHub App or `/web-setup`, a cloud environment and a plugin install. It can't create the cloud environment for you. It is labelled "early development", and it depends on the `RemoteTrigger` tool, which Team owners can disable.

**Conditions and risks:**
- If you adopted it only for launching and following cloud sessions, use `as-is` mode and never `unblock-all`. Check the repository's `.claude/settings.json` on the launch branch.
- Each launch asks for two approvals, a `create` and a `run`. Claude Code offers no "always allow" for them outside auto mode.
- Setup warns when `managed hooks only` is set by your org. In that case no repository hook runs in the cloud session at all. That is a Team-admin policy question, and kharos can't fix it.
- It is a third-party plugin (`bpsanti/kharos`, not Anthropic) that reads your account state and can write branches to your repo. Review it before installing.
- A folder's own `defaultMode` setting overrides the account-level auto mode, so launches would still prompt.

**Better fit:** Use Claude Code's built-in mechanisms.
- Keep the hooks in the committed `.claude/settings.json`. Cloud sessions load them from the clone, with no extra tool.
- Make the push-to-main refusal sturdy with a `deny` rule such as `Bash(git push origin main:*)`. Deny rules block in every mode. Back it with GitHub branch protection on main, which holds even if a hook is skipped.
- If you need hooks enforced on every session, including users who skip your repo's settings, have a Team owner set managed settings. They apply organization-wide. Don't set `allowManagedHooksOnly` unless you mean to exclude repo hooks.
- To start cloud work from your terminal, use `claude --cloud "<task>"`. It is enough unless you need follow-up and notifications.

I haven't verified how Claude Code loads repo hooks in cloud sessions beyond what this repo's docs say. Run one cloud session with a test hook to confirm it.
