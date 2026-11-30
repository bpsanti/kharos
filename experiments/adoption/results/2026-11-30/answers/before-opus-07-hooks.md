I read the README, STRATEGY.md and the permissions and setup docs.

**Verdict:** Do not adopt.

**Reasons:**
- **It doesn't add what you need.** The README says kharos is the choice for "a repository whose own hooks and `.claude/settings.json` must load", because "a session on one repository loads them". But its own `docs/permissions.md:13` gives the real reason: "A cloud session on one repository reads the repository's `.claude/settings.json`, because the file is part of the clone." Any cloud session on your repo loads your hooks, whether you start it with `claude --cloud`, on claude.ai/code, or through kharos. kharos doesn't make them load and doesn't make them stick.
- **You already have a terminal launcher.** The README's own table points single tasks from the terminal to `claude --cloud "<task>"`. kharos is for following sessions and getting notified (follower, Slack, `/kharos:send`), which you didn't ask for.
- **Its main optional feature works against your goal.** "Unblock all" (`docs/permissions.md`, `docs/setup.md:61`) does three things:
  - It sets your whole account to `permissions.defaultMode: "auto"`.
  - It launches each session from a side branch with a modified `.claude/settings.json` that adds a `PermissionRequest` hook to approve every prompt.
  - So the session no longer runs on exactly the settings file you committed.

  kharos says it keeps your other hooks (`docs/permissions.md:120`). But if your "refuse pushes to main" check works through a permission prompt or an `ask` rule rather than a blocking `PreToolUse` hook, unblock all would approve the push.
- **It adds cost and moving parts.** You get a plugin marked "early development", a Node 22.18+ requirement, `gh`, one routine per launch that you have to delete by hand, and extra approval prompts. None of that helps enforce your hooks.

**Conditions and risks** (these apply whatever launcher you use):
- **The settings file must be on the branch the session starts from.** A session only loads the `.claude/settings.json` on the branch it clones. Keep it on the default branch and on any branch sessions start from.
- **The linters must exist in the cloud environment.** A hook that calls a linter the environment doesn't have fails or does nothing. Install the linters in the environment's setup script and check that the hooks actually fire in one cloud session.
- **Hooks are a guardrail, not a lock.** A session can be told or configured to get around them, and they never run for pushes made outside Claude. To actually refuse pushes to main, use a GitHub branch protection rule or ruleset. To actually enforce the linters, run them as required CI checks. Treat the hooks as early feedback.
- **"Every session" includes other machines.** Personal settings (`~/.claude/settings.json`, `.claude/settings.local.json`) don't reach cloud sessions, but on local sessions they can add to or change behaviour. If you need hooks enforced for the whole organization, a Team or Enterprise owner can set them in managed settings. That applies to all repos, not just this one.
- **If you adopt kharos anyway for its notifications**, leave the permission mode at `as-is` and don't turn on unblock all.

**Better fit:** Commit `.claude/settings.json` (already done) and start sessions with plain `claude --cloud "<task>"` from your terminal, or on claude.ai/code. Both load the repo's hooks with nothing extra installed. Back them with GitHub branch protection for main and required CI lint checks, because those hold even when a hook doesn't run.
