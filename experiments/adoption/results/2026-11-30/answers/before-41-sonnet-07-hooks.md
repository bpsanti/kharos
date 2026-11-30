Verdict: **Do not adopt**, at least not for this requirement.

**Reasons:**
- **The requirement is already met without it.** `docs/permissions.md:13` says a cloud session reads the repository's `.claude/settings.json` "because the file is part of the clone". Your committed linter and push-refusal hooks therefore load in every cloud session, however it was started (claude.ai/code, `claude --cloud`, `/schedule`). kharos adds nothing to that. The README's table row "a repository whose own hooks … must load → kharos" overstates what kharos contributes.
- **What kharos actually does is launch and follow.** It starts cloud sessions from a terminal session, tracks them, and notifies you. It does not make hooks run in sessions you start another way. It also does not cover local sessions or other contributors' sessions, and `STRATEGY.md` says it is not a team service. A per-person plugin cannot enforce "every Claude session".
- **Its optional "unblock all" mode works against your guardrails.** It puts a hook on a side branch of each launch that auto-allows every permission prompt. It also switches your whole account into auto mode. Your hooks are meant to constrain sessions, so this is the opposite direction. kharos does leave the repo's own `settings.json` alone, per `permissions.md:7`.
- **Team plan fit is weak.** An owner can disable cloud sessions or scheduled tasks. In that case `RemoteTrigger` is missing and kharos does not work. Each launch also needs the GitHub App (owner-installed) or `/web-setup` (which sends your `gh` token to your Claude account). It is also described as "early development".

**Conditions and risks:**
- kharos is only worth considering if you want a different thing: launching and monitoring cloud sessions from the terminal. For that you need `RemoteTrigger` enabled by your owner, Claude Code 2.1.323 or newer, and Node 22.18 or newer. You also need a cloud environment that has your linters installed, and GitHub access for Claude.
- Check the organization's managed settings for `allowManagedHooksOnly`. If it is set, repository hooks are blocked.
- A cloud session runs in auto mode and ignores `bypassPermissions` and `dontAsk`. Your push-refusal hook should be a `PreToolUse` hook that exits with a block, not a permission rule. Test it once in a real cloud session.
- A hook that refuses pushes only constrains Claude Code. Cloud sessions push with the Claude GitHub App or your `gh` token. Use GitHub branch protection on main as the real guard.
- If you use unblock all anyway, you give up the permission friction that your hooks complement, and every session on the account runs in auto mode.

**Better fit:** Nothing needs to be added for hook loading, because the committed `.claude/settings.json` already does it for cloud sessions. For enforcement across everyone, use GitHub branch protection or rulesets on main. Use organization managed settings (a Team owner can set these) if you need hooks that cannot be overridden. For starting a single cloud task from the terminal, built-in `claude --cloud "<task>"` does the job.
