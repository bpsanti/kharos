**Verdict: do not adopt** (not for the purpose you describe).

**Reasons**
- This directory is kharos, a Claude Code plugin that launches cloud sessions from your terminal, follows them, and reports back (`README.md`). Its own hooks (`hooks/hooks.json`: `RemoteTrigger`, `SessionStart`, `Stop`) exist to manage those launches. It does not install, run, or enforce your repository's linters or push rules.
- The README's "When to use something else" table says a repository's own hooks and `.claude/settings.json` load in any cloud session on that repository, whether started with `claude --cloud`, claude.ai/code, or kharos, because all of them load what is in the clone. So the requirement you care about is already met by committing the hooks to the repo, with or without kharos.
- Adopting kharos adds setup for something you don't need. Its launch path requires a claude.ai login (not an API key), an owner who has enabled cloud sessions on Team, `gh`, and Node 22.18+. It is also marked "early development."
- I could not check your `.claude/settings.json`. There is no `.claude` folder in this directory, and this is the kharos repo, not yours.

**Conditions and risks**
- If you still want kharos for launching and following sessions, the hooks must be in the committed `.claude/settings.json` on the branch the session launches from. Cloud sessions clone the repo, so `.claude/settings.local.json` and your user-level `~/.claude/settings.json` will not be there.
- kharos's "unblock all" mode turns on auto mode for every session of your Claude account and installs a permission hook on each launch's side branch that answers prompts in cloud sessions with no person asked. The docs do not say how that hook interacts with your repo's deny rules, so do not enable it until you have tested that your push-to-main hook still blocks in a cloud session.
- kharos's `permissions` check reads your repo's `.claude/settings.json` and warns about `ask` rules and `defaultMode` set to `bypassPermissions` or `dontAsk`, which the docs say cloud sessions ignore. Check for those in your file.
- Hooks are a guardrail, not enforcement. A session can still reach `main` if a hook is missing, misconfigured, or bypassed. Enforce the push rule on GitHub itself.

**Better fit**
- Commit the linter and push-guard hooks to `.claude/settings.json` on your default branch. Every cloud session on the repo already loads them from the clone, so this covers the requirement without any extra tool.
- Enforce "no pushes to main" server-side with GitHub branch protection or a repository ruleset, and make the linters required status checks in CI. Hooks only run in Claude Code sessions; branch protection applies to every push.
- Use kharos only if you separately need to launch and monitor many cloud sessions from the terminal. In that case, the conditions above apply.
