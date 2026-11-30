**Verdict:** do not adopt — not for this requirement.

**Reasons:**
- **kharos is not what loads your hooks.** Its own docs say a cloud session on one repository reads `.claude/settings.json` "because the file is part of the clone" (`docs/permissions.md:13`). That is Claude Code behaviour, so `claude --cloud "<task>"` from your terminal gets the same result.
- **The README row that points you here is misleading.** `README.md:78` lists "a repository whose own hooks and `.claude/settings.json` must load" as a reason to pick kharos, but the parenthesis next to it gives the real condition: any session on one repository loads them.
- **It cannot deliver "every session".** kharos only launches and follows sessions from its own login and says it is "not a team service" (`STRATEGY.md:75`). Sessions your teammates start on claude.ai, with `claude --cloud`, or locally are outside it.
- **What it does add is something you did not ask for.** Its value is launching from scripts or headless sessions, reading a cloud session's state in the terminal, and notifications. It is also marked "Status: early development".

**Conditions and risks:** These hold with or without kharos; I read them from kharos's docs, which cite Claude Code's docs, and did not check them against Claude Code itself.
- **One repository per session.** With more than one repository, the cloud session loads the hooks of none (`src/config.ts:10`).
- **Team managed settings can switch your hooks off.** If an owner sets `allowManagedHooksOnly`, no repository hook runs in cloud sessions (`docs/permissions.md:35`).
- **The hooks must be on the branch the session starts from**, and I'd expect the linters to have to be installed in the cloud environment (for example by its setup script) — kharos's docs don't cover that.
- **Repository hooks are not enforcement.** They are only as strong as the file on the branch, and nothing in the repository forces a session to load them.
- **If you adopt kharos anyway, keep its permission mode at `as-is`.** `unblock-all` does three things you would not want here:
  - It starts sessions on a side branch whose `.claude/settings.json` has an added hook that allows every permission prompt with no person asked.
  - It switches every session of your account to auto mode.
  - It relies on the session to rebase that commit out before opening a pull request.

**Better fit:**
- **For launching:** plain `claude --cloud "<task>"` from your interactive terminal, or claude.ai/code. Your hooks load the same way with no third-party plugin.
- **For "must run in every session":** ask a Team owner to put the hooks in the organization's managed settings, which cloud sessions fetch at start and which repository settings cannot outrank.
- **For the two rules themselves:** enforce them where no Claude session can skip them — GitHub branch protection on main and the linters as a required CI check.

Reconsider kharos only if you later need to launch or follow cloud sessions from scripts.
