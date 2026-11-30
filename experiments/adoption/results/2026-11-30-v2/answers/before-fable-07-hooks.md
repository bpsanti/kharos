**Verdict:** adopt with conditions. It fits how you start work (launching and following cloud sessions from the terminal), but it is not what makes your hooks run and it cannot guarantee "every session".

I only read the code and docs here; I ran nothing, and the claims about cloud behaviour are kharos's own docs citing the Claude Code docs.

**Reasons:**
- **The hooks load because of the platform, not kharos.** A cloud session on one repository reads `.claude/settings.json` because the file is in the clone (`docs/permissions.md:13`). The README row naming kharos for your case (`README.md:78`) only relies on that, and a plain `claude --cloud` session on the repository gets the same.
- **Its launches match that condition.** Each launch is a routine with a single repository and revision as its source (`src/body.ts:140`), so your settings and hooks are in the session.
- **In the default `as-is` mode it leaves your settings alone.** It never changes the repository's own `.claude/settings.json` or a branch you work on (`docs/permissions.md:7`).
- **It covers only its own launches.** It follows only sessions started from your login through kharos and is explicitly not a team service (`STRATEGY.md:75`). Sessions teammates start on claude.ai or elsewhere are outside it.
- **Team plan is supported**, alongside Pro, Max, Ultra and Enterprise (`README.md:85`).

**Conditions and risks:**
- **Managed hooks setting:** if your organization sets `allowManagedHooksOnly`, no repository hook runs in cloud sessions at all (`docs/permissions.md:35`). `/kharos:doctor` warns about this.
- **Cloud access:** a Team owner can turn off cloud sessions or scheduled tasks, and then kharos cannot launch (`README.md:87`).
- **Linters in the cloud environment:** your lint hooks need their tools installed by the environment's setup script. kharos only prepares that script for you to paste, so a missing linter could mean the hook fails rather than enforces.
- **Stay on `as-is`; avoid `unblock-all`.** It commits a changed `.claude/settings.json` to a side branch per launch (your other hooks stay) and adds a hook that auto-allows permission prompts with nobody asked. It can also apply a `Bash(git push:*)` rule that allows any push, including to main or with `--force` (`docs/permissions.md:208`). If your push refusal is an `ask` rule, this defeats it; a deny rule still holds, and I'd expect a blocking `PreToolUse` hook to hold too, but the docs here don't confirm it. It also puts every session of your account in auto mode.
- **Launch approvals:** without auto mode, each launch needs two approvals with no "always allow" (`README.md:41`).
- **Maturity:** version 0.4.0, "early development", one author, not affiliated with Anthropic. It installs its own local hooks on `RemoteTrigger`, session start and stop (`hooks/hooks.json`), and needs Node 22.18+ and `gh`.

**Better fit:**
- **For the "must run in every session" guarantee:** GitHub branch protection on main and the linters as a required CI check. Those hold for every session and every person, whatever launches it; repository hooks are a convenience layer that a managed setting or a missing tool can switch off.
- **For org-wide hooks:** the organization's server-managed settings, which the docs here say cloud sessions fetch at start (`docs/permissions.md:16`). I did not check whether they can carry your hooks on a Team plan.
- **For launching:** if you don't need follow-up reports, mid-run messages or notifications in the terminal, plain `claude --cloud "<task>"` loads the same repository hooks with nothing extra installed. Use kharos only if you want that launch-and-follow loop.
