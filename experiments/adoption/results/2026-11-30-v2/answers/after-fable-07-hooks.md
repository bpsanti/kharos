**Verdict:** do not adopt, at least not for this requirement.

**Reasons:**
- **The tool says it is not needed for this.** Its README (`README.md:79`) says a repository's own hooks and `.claude/settings.json` load in any cloud session on that repository, whether started with `claude --cloud`, claude.ai/code or kharos, because the file is part of the clone. Its agent guide (`skills/kharos-guide/SKILL.md:17`) adds that "this alone does not call for kharos."
- **It does something else.** kharos launches cloud sessions, follows them, and reports back to your terminal when one needs you or ends. It neither loads nor enforces repository hooks.
- **It adds overhead for no gain here.** It is a third-party plugin marked "early development", needs Node 22.18+ and `gh`, and has a per-account setup.
- **Its headline option works against your goal.** "Unblock all" starts each launch on a side branch with an added hook that approves permission prompts in cloud sessions with no person asked, and switches every session of your account to auto mode. Your own hooks stay in the file, but its suggested rules can be as wide as `Bash(git push:*)`, which allows any push, including to main or with `--force`.

**Conditions and risks:** these apply with or without kharos, and I took them from the tool's docs rather than testing them.
- **Committed file:** the hooks must be in `.claude/settings.json` on the branch the session starts from. `~/.claude/settings.json` and `.claude/settings.local.json` do not reach cloud sessions.
- **Team plan setting:** if an owner sets `allowManagedHooksOnly` in the managed settings, no repository hook runs in any session. An owner can also turn cloud sessions off entirely.
- **Linters in the cloud:** the linters your hooks call must be installed in the cloud environment through its setup script, or the hooks will fail there.
- **Hooks are not hard enforcement:** they only bind Claude sessions that load that file, and a session can edit it on its own branch.
- **If you adopt kharos anyway:** keep the permission mode `as-is` and never turn on unblock all.

**Better fit:** commit `.claude/settings.json` and start cloud sessions with plain `claude --cloud "<task>"` from your terminal, which loads the same hooks with nothing to install. Add GitHub branch protection on main, because it refuses the push on the server for every client and does not depend on a hook running. kharos becomes worth another look only if you later need to follow cloud sessions from the terminal or from scripts.
