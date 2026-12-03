**Verdict: do not adopt** (for this purpose).

**Reasons**

- **It doesn't do what you need.** You want your repo's `.claude/settings.json` hooks to run in every session, including cloud ones. kharos's own README says that already happens without it. Its "When to use something else" table (`README.md:82`) says that for "a repository whose own hooks and `.claude/settings.json` must load in the session", any cloud session on that repo works (`claude --cloud`, claude.ai/code or kharos), "since all of them load what is in the clone". `docs/permissions.md:13` says the same: a cloud session reads the repo's `.claude/settings.json` because the file is part of the clone. kharos adds nothing to hook loading.
- **What it does add, you didn't ask for.** kharos launches cloud sessions from a terminal or script, follows them, messages them mid-run and notifies you. It's a launch-and-follow tool, not a settings or enforcement tool (`STRATEGY.md:9`). You start from the terminal, and `claude --cloud "<task>"` already covers that.
- **One of its modes works against your push guard.** "Unblock all" (`README.md:47-48`, `docs/permissions.md`) puts a `PermissionRequest` hook on each launch's side branch that approves prompts in cloud sessions with no person asked. It also switches every session on your account to auto mode. If any of your protection depends on an `ask` prompt, that mode removes it. It can't override `deny` rules or a hook that blocks outright, but it moves your setup away from enforcement.
- **Launches run on its own branch.** kharos says it never edits your branch's `.claude/settings.json` (`docs/permissions.md:7`). But with unblock all or in-session setup on, a session starts on a side branch `kharos/<id>` with a kharos commit that adds hooks to the settings (`docs/permissions.md:122`, `docs/setup.md:327`). You'd then be checking a settings file you don't fully own.
- **It's early.** The README says "Status: early development", and it relies on behaviour the docs call undocumented formats.

**Conditions and risks** (these apply whatever you choose, kharos included)

- **Commit the file.** `.claude/settings.json` must be committed on the branch the session starts from. `.claude/settings.local.json` and `~/.claude/settings.json` never reach the cloud (`docs/permissions.md:14`).
- **Make the hooks portable.** No absolute paths from your machine; use `$CLAUDE_PROJECT_DIR`. The linters must be installed in the cloud environment, through its setup script on claude.ai/code. If a linter is missing, the hook fails, and depending on how it's written it may fail open.
- **Check your org's managed settings.** On Team, if they set `allowManagedHooksOnly`, no repo hook runs at all (`docs/permissions.md:180`). If that's set, an admin has to put the hooks in managed settings instead.
- **Block, don't ask.** The "no push to main" guard should be a blocking `PreToolUse` hook or a `deny` rule, not an `ask` rule. Otherwise auto mode or any auto-approve hook can let it through.
- **Back it up on GitHub.** Client-side hooks are a convenience. The real guarantee against pushes to main is a GitHub branch protection rule or ruleset, which holds even if a hook is skipped or edited on a branch.

**Better fit:** commit the hooks in `.claude/settings.json` and start cloud sessions with `claude --cloud "<task>"` from your terminal (or claude.ai/code). Install the linters in the cloud environment's setup script, and turn on branch protection for `main` on GitHub. That covers every session with no extra tool. kharos only makes sense later if you also need to follow or notify on cloud sessions from a terminal or script, and then without unblock all.
