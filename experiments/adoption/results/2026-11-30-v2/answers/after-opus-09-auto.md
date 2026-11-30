I read the README, STRATEGY.md, docs/scripts.md, the launch-approval section of docs/setup.md, hooks/hooks.json and package.json. I did not run the tool or its tests.

**Verdict: adopt with conditions.**

**Reasons**
- **It does the part Claude Code can't do on its own.** `claude --cloud` won't run with `-p`, and a routine's HTTP trigger gives you a link but no way to read the session. kharos lets a script or a headless `claude -p` launch a session and then hear back when it asks a question, waits on a permission prompt, or ends. It reports this through `kharos follow` / `kharos wait` (JSON lines), a file, a desktop notification or a command (`docs/scripts.md`).
- **Your account is already set up the way it needs.** Each launch makes two `RemoteTrigger` calls (create and run), and Claude Code asks about both every time with no "always allow". In auto mode, the classifier approves them instead of a person (`docs/setup.md:55-69`). Since your sessions already start in auto mode, launches can go through with nobody at the keyboard, and you don't need `--permission-mode auto` or anything else extra.
- **A Max plan is supported**, and it only uses official tools (`RemoteTrigger`, the normal `claude` binary, your `git`/`gh`). The README says it never stores your login token.
- **Its rules match what you asked for.** A launch fires only once. Claude may launch only when your instructions explicitly allow it. By default it tells you about permission prompts and questions but never answers them for you (STRATEGY.md, "The person decides").

**Conditions and risks**
- **In setup, choose permission mode `as-is`, not `unblock-all`.** You don't need unblock-all to launch unattended, because your account is already in auto mode. It would also add a hook that auto-approves permission prompts inside the cloud sessions, which means the "this session needs me" alerts you want would mostly never come.
- **The classifier decides each launch.** If it blocks one, that launch stops (`docs/setup.md:60`). A script has to check for that rather than assume the session started.
- **Repo settings can turn approvals back on.** If a repo's `.claude/settings.json` or `settings.local.json` sets a different `permissions.defaultMode`, that overrides your account's auto mode, and launches from that folder will ask for approval again.
- **One-time setup at a keyboard** for each account and repo (`/kharos:setup`). The Claude side also needs GitHub access: either the Claude GitHub App or `/web-setup`. You need Node 22.18+ and `gh` logged in, and `ANTHROPIC_API_KEY` must not be set.
- **You still answer at the session page.** Prompts and questions are reported to you but answered on the session page or with `kharos send`. A script can't answer a permission prompt.
- **Cleanup is manual.** Each launch leaves behind a disabled routine that kharos can't delete. You delete it on claude.ai/code from the link `/kharos:close` prints.
- **Costs:** each launch uses plan usage. Following a session runs small `claude -p` calls on Haiku (the docs say a fraction of a cent each).
- **It's early software.** Version 0.4.0, "early development", one outside author, not made or endorsed by Anthropic. It reads cloud session logs in a format Anthropic doesn't document, so a change on Anthropic's side would make sessions show as "invisible" rather than wrongly "finished". Pin a version and run `/kharos:doctor` after Claude Code updates.
- **Its hooks run in every Claude Code session**, not just launches. The plugin adds hooks for `SessionStart` and `Stop` in every session, plus hooks on `RemoteTrigger` calls. Read `scripts/kharos hook` before installing if that matters to you.
- **Slack alerts only work while a Claude Code session is open.** The desktop, file and command outputs work without one.

**Better fit:** none for your case, since you want scripts or Claude to launch sessions and get told when one needs you. If you'd be happy following sessions on the web or your phone without a terminal or script, Claude Projects, plain `claude --cloud`, or claude.ai/code would be simpler, and kharos's own README says the same. For tasks that repeat on a schedule, `/schedule` fits better.
