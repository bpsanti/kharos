Verdict: do not adopt.

Reasons:
- The hooks you need are already defined in your repository's `.claude/settings.json`. kharos's own README says a session on a repository loads that repository's hooks and settings (`README.md:40`). That comes from the session cloning the repo, not from kharos, so kharos adds nothing to that part.
- kharos's own hooks (`hooks/hooks.json`) only fire on `RemoteTrigger` calls, session start, and stop, to manage its launches and follow-up. They run no linters and do not check pushes, so they do not cover your requirement.
- kharos launches and follows sessions. It does not enforce anything on sessions you or others start elsewhere, such as `claude --cloud` or claude.ai/code. Your requirement is that the hooks run in every session, so kharos can't meet it.
- Its permission features (`docs/setup.md`, "unblock all") change behavior for the whole Claude account: every session starts in auto mode. That's a much wider change than you need, and the project is labelled "early development" (`README.md:20`).

I could not read your repository's `.claude/settings.json` or its linter setup. The directory I was given is the kharos source itself, and it is not a git checkout. The verdict rests on what kharos does, not on your hook definitions.

Conditions and risks:
- If you adopted it anyway, the hooks would still only help where the session actually clones the committed repo. Uncommitted local settings won't reach cloud sessions.
- Cloud sessions need the linters installed. That means the environment's setup script (`tools/cloud/bootstrap.sh` or the environment config on claude.ai/code) must install them.
- kharos needs a Team owner to allow cloud sessions, `ANTHROPIC_API_KEY` unset, and Node.js 22.18 or newer on your machine.
- Sessions not launched by kharos are outside its reach, so "every session" would still not hold.
- Avoid `unblock all` unless you have read `docs/permissions.md`, since it changes account-wide behavior.

Better fit:
- Commit `.claude/settings.json` and its hook scripts to the default branch, and check with a test cloud session on the repo that the linters run and a push to main is refused. This is the lowest-effort fix, and it covers local and cloud sessions alike.
- Enforce "no pushes to main" on GitHub with branch protection or a ruleset on `main` that requires pull requests. A hook only runs when Claude Code runs it, but GitHub's ruleset applies to every client and session, so a missing or bypassed hook cannot push to main.
- Put the linter installs in the cloud environment's setup script, so the hooks have what they call.
- If you need the hooks enforced across the whole organization, look at managed settings, which Claude Code applies to every session on the machines it manages. I haven't verified their availability on your Team plan, so check the admin documentation first.
