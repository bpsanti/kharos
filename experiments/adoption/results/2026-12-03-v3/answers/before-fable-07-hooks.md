**Verdict:** Do not adopt, at least not for this purpose.

**Reasons:**
- **It does not make your hooks load.** kharos launches and follows cloud sessions; the README's "When to use something else" table says a repository's own hooks and `.claude/settings.json` load in any cloud session on that one repository, whether started by `claude --cloud`, claude.ai/code or kharos, because the file is part of the clone.
- **It cannot cover "every session".** It only affects sessions launched through it, so a teammate starting one from claude.ai/code gets nothing from kharos.
- **Its headline permission feature works against a guardrail.** "Unblock all" adds a hook that auto-approves permission prompts in cloud sessions and can add rules such as `Bash(git push:*)`, which allows any push. It also switches every session on your account to auto mode.
- **It adds cost and risk you don't need.** It is a third-party plugin marked "early development". Each launch needs two approvals unless you run in auto mode. On a Team plan it only works if an owner has left cloud sessions and scheduled tasks enabled.
- **Your terminal workflow is already covered.** `claude --cloud "<task>"` works from an interactive terminal.

**Conditions and risks:**

These hold with or without kharos, and they are what decides whether your requirement is met:
- **Committed files:** the hooks and the scripts they call must be committed on the branch the session starts from. `.claude/settings.local.json` and `~/.claude/settings.json` never reach the cloud.
- **Team managed settings:** if they set `allowManagedHooksOnly`, no repository hook runs in the cloud; only an owner can change that.
- **Linters in the cloud environment:** they must be installed there through its setup script, or the lint hooks will fail or silently do nothing.
- **Single-repository sessions:** the docs only claim the settings load for a session on one repository.
- **Push refusal is not enforcement:** a hook only binds Claude sessions that load it.

If you adopt kharos anyway for its launch-and-follow features, keep the permission mode at `as-is` and never turn on unblock all. The docs say it leaves your other hooks in place and cannot override deny rules. If your push refusal is an `ask` rule or otherwise relies on a prompt, the preset would approve it with nobody asked.

I read only kharos's own docs. I have not seen your repository's settings, and I did not check its claims about Claude Code's behaviour against Anthropic's documentation.

**Better fit:** Plain `claude --cloud` from your terminal (or claude.ai/code), with three things in place:
- the hooks and their scripts committed to the repository;
- a cloud environment whose setup script installs the linters, shared with the organisation by an owner;
- GitHub branch protection on `main`, which holds for every session and every person, where a hook holds only for sessions that load it.

kharos becomes worth a second look only if you later need to launch cloud sessions from scripts or headless runs, or to be notified in the terminal or Slack when a session needs you.
