**Verdict: Do not adopt** for this need. Your requirement is that the repository's hooks run in every session, and the repository already gets that without this tool.

**Reasons**
- This directory is kharos itself, a Claude Code plugin that launches cloud sessions from the terminal, follows them, and reports back. It is not a hook or linter tool. It has no `.claude/settings.json` of its own, and this directory is not your repository.
- Per its own `docs/permissions.md:13`, a cloud session on a repository reads that repository's `.claude/settings.json` because the file is part of the clone. So your committed hooks already load in cloud sessions. kharos adds launch and follow, which you did not ask for. I took that claim from its docs and did not test it against Claude Code.
- Its README (line 78) says a repository's hooks load in its sessions. That is the same mechanism, not something kharos adds.
- Its headline extra, unblock all, turns on auto mode for every session of your account and allows permission prompts in cloud sessions with no person asked (`README.md:42-43`). That cuts against a repository whose point is refusing pushes to main.
- It is marked "early development," and this checkout is not a git repository, so I cannot confirm what version you would install.
- It requires a claude.ai login on Team with cloud sessions enabled by your owner. If your owner has turned them off, the `RemoteTrigger` tool does not appear and it cannot run at all (`README.md:87`).

**Conditions and risks**
If you adopt it anyway, all of these have to hold:
- `.claude/settings.json` and the hook scripts are committed to the branch the session launches from. Uncommitted hooks will not load in a cloud session.
- Your Team owner allows cloud sessions and nothing in managed settings overrides your hooks.
- You leave unblock all off (`as-is`), so the account's permission behavior does not change.
- Risks: a hook that fails to load is silent in the cloud, so a push to main could go through with no error. Hooks are client-side guardrails, not a security boundary. Installing the plugin also changes how every session on your account behaves, not just this repository's.

**Better fit**
- Commit the `.claude/settings.json` hooks to the repository, and launch cloud sessions with `claude --cloud "<task>"` from your interactive terminal or from claude.ai/code. Both load the repository's hooks with no extra plugin.
- Enforce "no pushes to main" on GitHub with a branch protection or repository ruleset that blocks direct pushes to main. Hooks can be skipped or fail to load, and a server-side rule cannot be.
- To check the setup, run one throwaway cloud session on a test repository that tries to push to main and confirm the hook blocks it. I have not run this.
- Consider kharos later only if you want terminal launch and follow notifications, and then with unblock all off.
