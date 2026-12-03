**Verdict:** Do not adopt. kharos doesn't solve this problem, and you don't need it to get your hooks running in cloud sessions.

**Reasons:**
- **Your goal already works without kharos.** A cloud session clones the repository, and Claude Code reads the `.claude/settings.json` in that clone, hooks included. kharos says this itself: its README (`README.md:79`) lists "a repository whose own hooks and `.claude/settings.json` must load in the session" as a case where any cloud session works the same, whether started with `claude --cloud`, claude.ai/code or kharos. `docs/permissions.md:13` and `:35` say the same.
- **kharos solves a different problem.** It launches cloud sessions from a terminal or script, follows their progress, and tells you when one needs you or is done (`STRATEGY.md:7-9`). It adds nothing that makes hooks load or run more reliably.
- **Its main convenience feature works against your guardrail.** "Unblock all" puts a `PermissionRequest` hook on a side branch of each launch. With its preset, that hook approves every permission prompt with nobody asked (`docs/permissions.md:120-130`). If your rule against pushing to main asks for permission rather than flatly denying (an `ask` rule, or a hook that returns "ask"), kharos would approve the push automatically. A `deny` rule, or a hook that blocks outright, would still hold (`docs/permissions.md:34`).
- **Unblock all also changes your whole account.** It sets `permissions.defaultMode: "auto"` in your user settings, so every session you start begins in auto mode, not only kharos launches (`docs/permissions.md:87`).
- **You start from the terminal, so the built-in option is enough.** Running `claude --cloud "<task>"` interactively already starts a cloud session on your repository. kharos only adds value if you need launches from `claude -p` or scripts, or progress reports back in the terminal.

**Conditions and risks** (these apply whatever you choose):
- **Commit the file to the right branch.** `.claude/settings.json` and any hook scripts it calls must be committed on the branch the session starts from. Settings on your own machine (`~/.claude/settings.json` and `.claude/settings.local.json`) are not read in the cloud.
- **Install the linters in the cloud environment.** The cloud environment needs your linters and the runtimes your hooks call. Otherwise the hooks fail or do nothing. Use the environment's setup script for this.
- **Check your Team managed settings.** If an owner has set `allowManagedHooksOnly`, no repository hook runs in any session (`docs/permissions.md:35`, `:178`). An owner can also turn off cloud sessions entirely.
- **Hooks are not a hard guarantee.** Someone who doesn't use Claude, or who changes the settings in their own session, can get around them. They are guardrails, not enforcement.
- **If you adopt kharos anyway:** keep the `as-is` permission mode, never turn on unblock all, and write the main-branch guard as a deny rule or a blocking hook, not an ask.

**Better fit:**
- **For running the hooks:** keep `.claude/settings.json` committed and start sessions with plain `claude --cloud "<task>"` (or claude.ai/code). This needs no new tool.
- **For actually refusing pushes to main:** add a GitHub branch protection rule or ruleset on `main`. It applies to every pusher, cloud sessions included, and doesn't depend on hooks.
- **For hooks that must apply to every session in the organization:** a Team owner can set them in server-managed settings. Cloud sessions fetch those when they start (`docs/permissions.md:16`), and a repository's settings can't override managed permission rules.
