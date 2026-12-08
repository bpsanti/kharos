**Verdict:** Do not adopt it for this purpose.

**Reasons:**
- **It solves a different problem.** kharos launches cloud sessions from a terminal session, follows them, and reports back (`README.md:13-16`). It doesn't load hooks, and your requirement doesn't need it.
- **Your hooks already load in cloud sessions.** The README says so itself (`README.md:79`). Any cloud session on a repository loads the `.claude/settings.json` and hooks committed in the clone. This holds whether you start it with `claude --cloud`, claude.ai/code or kharos. A committed `.claude/settings.json` already covers every session on the repo.
- **It adds a hook layer you didn't ask for.** Its optional "unblock all" mode puts a permission hook on a side branch of each launch and sets your whole account to auto mode (`README.md:43-44`, `docs/setup.md:64`). That changes permission behavior for every session of your account, not only the ones on this repo, and it works against a repo whose settings are meant to be strict.
- **Its launch approval is awkward from your setup.** Unless the account is in auto mode, each launch needs you to approve two `RemoteTrigger` prompts, and there is no "always allow" (`docs/setup.md:58`). Adopting the tool would push you toward auto mode.
- **It is early development and needs extra setup.** The README says "Status: early development" (`README.md:22`). It also needs Node 22.18+, `gh`, the Claude GitHub App or `/web-setup`, and a cloud environment (`README.md:83-96`).

**Conditions and risks:** These apply only if you want kharos for its real job, launching and following cloud sessions from the terminal.
- **Settings must be on the cloned branch.** Your `.claude/settings.json` has to be committed on the branch the cloud session clones. Uncommitted local edits won't be there.
- **Your hooks must work in the cloud environment.** The linters have to be installed there, through the environment's setup script. A hook that fails because a tool is missing will block or break the session.
- **Auto mode can override your defaults.** If you turn on unblock all, a folder's own `permissions.defaultMode` overrides the account setting (`docs/setup.md:66`). Auto mode also changes how every session of the account starts.
- **Organization settings can disable repo hooks.** If managed settings set `allowManagedHooksOnly`, repo hooks, yours included, won't run (`docs/setup.md:133`). Check with your admin.
- **Hooks are not enforcement.** A hook that refuses pushes to main only governs sessions that load it. It won't stop a push made by someone's local git or a session without the hook.

**Better fit:** Commit `.claude/settings.json` with your hooks to the repo, and start cloud work with `claude --cloud "<task>"` or claude.ai/code. For a hard guarantee that main can't be pushed to, add GitHub branch protection or a ruleset on main. If your organization uses managed settings, you can also enforce hooks there. I haven't confirmed whether the Team plan supports that, so check with your admin.
