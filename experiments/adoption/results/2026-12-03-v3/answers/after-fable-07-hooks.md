**Verdict:** Do not adopt, at least not for this requirement.

**Reasons:**
- **It adds nothing to hook loading.** Your hooks load in a cloud session because `.claude/settings.json` is in the clone, not because of any launcher. kharos's own README says so (`README.md:82`), and its agent guide says "this alone does not call for kharos" (`skills/kharos-guide/SKILL.md:16`).
- **It cannot give you "every session".** kharos only touches sessions it launches itself, under one person's login. Its strategy doc states it is "not a team service" (`STRATEGY.md:78`), so teammates' sessions from claude.ai/code or `claude --cloud` are outside it.
- **Your terminal workflow is already covered.** `claude --cloud "<task>"` starts a cloud session from an interactive terminal. kharos solves a different problem: launching headlessly or from scripts, following sessions, and being notified when they need you.
- **Its recommended setup works against guardrails.** Setup offers "unblock-all" first, labelled recommended. That starts every session on your account in auto mode and adds a hook, on a side branch, that auto-allows every permission prompt in cloud sessions (`docs/permissions.md:79-96`, `153-166`).
- **It is early and third-party.** The README says "Status: early development" and that it is not affiliated with Anthropic.

**Conditions and risks:**
- **Organization settings can disable your hooks.** If a Team owner sets `allowManagedHooksOnly`, no repository hook runs in any session, with or without kharos.
- **The linters must exist in the cloud environment.** The hooks will fail unless the environment's setup script installs them.
- **Hooks are not hard enforcement.** Anyone can edit the file on a branch, or push without Claude at all. Refusing pushes to main needs GitHub branch protection, and linting needs a required CI check.
- **If you adopt kharos anyway:**
  - Choose `as-is`, not `unblock-all`. A push guard written as an `ask` rule, or as a hook that returns "ask", would be answered "allow" with nobody asked. A hook that hard-blocks should still hold, since the permission hook only answers prompts.
  - Expect sessions to start on a `kharos/<id>` side branch with a modified `.claude/settings.json`. The docs say your other keys and hooks stay.
  - Do not rely on its in-session setup to install the linters. It runs in parallel with your own `SessionStart` hooks.

I read kharos's docs, not its source, and did not check its claims about Claude Code against the current official docs.

**Better fit:** Use plain `claude --cloud` (or claude.ai/code) on the repository with the committed `.claude/settings.json`. Add the linters to the cloud environment's setup script, and back the hooks with branch protection on main and a required lint check in CI. If the hooks must be impossible to bypass inside Claude sessions, ask your Team owner to put them in the organization's managed settings, which the kharos docs say cloud sessions fetch at start. kharos becomes worth a second look only if you later need scripted launches or notifications from many cloud sessions.
