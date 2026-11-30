**Verdict:** Don't adopt it, at least not for this purpose.

**Reasons:**

- **kharos doesn't make your hooks load. Claude Code already does that.** kharos's own docs say so (`docs/permissions.md:13`): "A cloud session on one repository reads the repository's `.claude/settings.json`, because the file is part of the clone." That's true of every cloud session on your repo, however it starts: `claude --cloud "<task>"` from your terminal, claude.ai/code, or a kharos launch. Local sessions in a trusted checkout load the file too. The README's table row that suggests kharos for "a repository whose own hooks and `.claude/settings.json` must load" (`README.md:78`) is misleading. kharos adds nothing to that guarantee.
- **What kharos actually adds is something you didn't ask for.** It launches cloud sessions from scripts or headless sessions, follows their state, sends messages mid-run, and notifies you (`README.md:56-64`). You start from an interactive terminal, so `claude --cloud` already covers you.
- **Its main convenience feature works against your push-to-main guard.** "Unblock all" adds a `PermissionRequest` hook to a side branch of each launch. That hook approves cloud permission prompts with nobody asked (`docs/permissions.md:120`, `README.md:42-43`). It also starts *every* session on your account in auto mode. If your rule against pushing to main is an `ask` rule or a prompt someone is supposed to answer, this removes it. The docs do say such a hook "cannot approve what a deny rule refuses" (`docs/permissions.md:34`), so deny rules would still hold.
- **It changes which branch sessions start from.** With automatic preflight, sessions start on a side branch kharos creates, not your launch branch (`docs/permissions.md:228`). That's an extra commit to the settings file you're trying to keep authoritative.
- **It doesn't cover your team.** By its own scope it's "not a team service" and follows only sessions launched from its user's login (`STRATEGY.md:75`). On a Team plan, "every Claude session" includes your teammates' sessions, which it never touches.
- **It's early.** It's a third-party plugin marked "Status: early development" (`README.md:22`). It isn't affiliated with Anthropic.

**Conditions and risks** (whether or not you use kharos, these decide whether your hooks actually run):

- **The file has to be on the branch the session clones.** Your `.claude/settings.json` must be committed on that branch. Uncommitted or `.claude/settings.local.json` changes don't reach the cloud (`docs/permissions.md:14`).
- **A Team owner can switch repository hooks off.** If your Team's managed settings set `allowManagedHooksOnly`, no repository hook runs at all (`docs/permissions.md:178`). Check this with your owner.
- **The linters must exist in the cloud environment.** Install them in the environment's setup script or a `SessionStart` hook. Otherwise the lint hooks fail or do nothing.
- **Use deny rules or blocking hooks, not ask rules.** For the push-to-main guard, use a deny rule (for example on `git push` to `main`) or a `PreToolUse` hook that blocks. An `ask` rule can be approved by a person or by an auto-approving hook like kharos's.
- **Hooks only govern Claude.** Someone with push access can still push to `main` outside Claude, and a session could reach `main` by a route your hook pattern doesn't match.
- **If you adopt kharos later for its follow and notify features,** keep it in the default `as-is` mode and never turn on unblock all.

**Better fit:** What you already have. Keep `.claude/settings.json` committed in the repo, and start cloud sessions from the terminal with `claude --cloud "<task>"`. Both local and cloud sessions load the file with no plugin. To make "no pushes to main" actually hold, add a GitHub branch protection rule or ruleset on `main`. That works no matter which client, session or person pushes, and it's the real guarantee behind your hook.
