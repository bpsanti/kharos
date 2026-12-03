**Verdict:** Do not adopt. The tool (kharos) doesn't help with what you need, and its unblock-all option works against your push guard.

**Reasons:**
- **Your requirement is already met without it.** A cloud session reads the repo's `.claude/settings.json` because the file is part of the clone (`docs/permissions.md`, "Where the prompts come from"). The README says the same: when a repository's own hooks must load, use "any cloud session on that one repository: `claude --cloud`, claude.ai/code or kharos". Committing your hooks is what makes them run in every cloud session, and the tool adds nothing to that.
- **The tool solves a different problem.** It launches many cloud sessions from a terminal, follows them, messages them mid-run, and reports back when they finish. You asked for hooks that run in every session, and that is a different need. If you launch one session at a time with `claude --cloud "<task>"`, you don't need the tool at all.
- **Its headline feature cuts against your guard.**
  - `unblock-all` puts an allow-everything `PermissionRequest` hook on a side branch, `kharos/<id>`, of every launch (`docs/permissions.md`).
  - It also sets `permissions.defaultMode: "auto"` in your user settings, so every session of your account starts in auto mode, not just launches.
  - Your `PreToolUse` push refusal should still block pushes to main. But you would be adding a second, permissive hook layer to a repo whose purpose is to restrict.
  - The preflight can also suggest `Bash(git push:*)`, which allows any push.
- **Sessions would not start from your branch.** With automatic preflight on, each session starts from `kharos/<id>`, which is your branch plus a commit that modifies `.claude/settings.json`. That is a different commit from the one you reviewed, and the session is told to drop it before opening a pull request.
- **It is early development.** The README says "Status: early development", and several of its permission behaviours are listed as "Not tested yet".

**Conditions and risks:**
- **Your own setup needs three things regardless of this tool.**
  - The hooks must be committed to `.claude/settings.json` on the branch the session clones. Anything in `settings.local.json` or `~/.claude/settings.json` does not reach the cloud.
  - Your hook scripts must work on the cloud machine. That means the linters installed there, through the environment's setup script, and a network level that allows them.
  - Your Team organization must not set `allowManagedHooksOnly`, which silently disables repo hooks in every session. Check this first.
- **If you adopt it anyway, use `as-is` mode and not `unblock-all`.** In `as-is`, kharos changes no permissions. Without auto mode on the account you would approve two `RemoteTrigger` prompts, `create` and `run`, at every launch, with no "always allow".
- **Don't rely on hooks alone to protect main.** Add GitHub branch protection as a server-side backstop, because a client-side hook can be bypassed by anything that doesn't run it.
- **Test it once.** Launch a cloud session that deliberately triggers each hook, a lint failure and a push to main, and confirm both are blocked.

**Better fit:** The built-in route is `claude --cloud "<task>"` from your terminal, or a session on claude.ai/code, on a repo with the hooks committed. Both load your hooks as-is. Pair that with a branch protection rule on main. If you later need to run many sessions and follow them from the terminal, revisit kharos in `as-is` mode.
