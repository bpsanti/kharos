**Verdict: do not adopt.** Kharos doesn't do what you need, and you already have what you need without it.

**Reasons**
- **Your settings already load without it.** Kharos's own README, in its "When to use something else" table (`README.md:79`), covers your exact case: "A repository whose own hooks and `.claude/settings.json` must load in the session → Any cloud session on that one repository: `claude --cloud`, claude.ai/code or kharos, since all of them load what is in the clone." `docs/permissions.md:13` says the same: a cloud session reads the repository's `.claude/settings.json` because the file is part of the clone. Kharos adds nothing to whether your hooks run.
- **It solves a different problem.** Kharos launches cloud sessions from inside a Claude session or a script, follows them, and tells you when one needs you or is done (`STRATEGY.md:7-9`). You start work from a terminal, where `claude --cloud "<task>"` already works.
- **It adds cost and risk for no benefit here.** It's an early-development plugin (`README.md:22`) that needs Node 22.18+ and `gh`, keeps its own state files, and creates a disabled routine for each launch, which you then have to delete by hand.
- **One of its modes works against your goal.** "Unblock all" puts a `PermissionRequest` hook on a side branch of each launch. That hook approves permission prompts inside cloud sessions with nobody asked (`README.md:43-44`, `docs/permissions.md:86,120`). It also switches every session on your account to auto mode. If your push-to-main protection depends on a prompt rather than a hard deny, that protection would be bypassed. A `PermissionRequest` hook can't override a deny rule (`docs/permissions.md:34`), but it can approve anything that only asks.

**Conditions and risks** (these apply whether or not you use kharos)
- `.claude/settings.json` and every script its hooks call must be committed on the branch the cloud session clones. Local-only files are not read in the cloud: `.claude/settings.local.json` and `~/.claude/settings.json` (`docs/permissions.md:14`).
- On a Team plan, an organization setting can stop your hooks from running. If the managed settings set `allowManagedHooksOnly`, no repository hook runs (`docs/permissions.md:178`, `docs/setup.md:133`). Ask an owner to check this.
- Your linters must be installed in the cloud environment, or the hooks will fail there. Configure the environment on claude.ai/code to install them.
- Make the push block a real refusal: a `PreToolUse` hook that blocks the push, or a `deny` rule, not an `ask` rule that some other tool or mode could approve.
- Locally, the project settings load only after you trust the folder.
- Hooks are a convenience, not a guarantee. Add GitHub branch protection on `main` as the actual backstop, since it applies to every pusher, Claude or not.

**Better fit:** your committed `.claude/settings.json` together with `claude --cloud "<task>"` from your terminal, or claude.ai/code. Both load the clone's settings and hooks with no extra tool. Add GitHub branch protection on `main` so that even a session whose hooks didn't run can't push there.
