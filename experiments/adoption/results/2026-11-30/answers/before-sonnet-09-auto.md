**Verdict:** Adopt with conditions.

**Reasons:**
- **Both of your needs are in scope.** The README describes kharos as a plugin that launches cloud Claude Code sessions, follows them, and tells you when one asks something, waits on a permission prompt, or ends. A script can call it. `docs/scripts.md` gives the recipe: `claude -p --permission-mode auto '/kharos:run "..."' < /dev/null`. Then `kharos follow`, `kharos wait`, or an output (Slack, a JSON-lines file, a desktop notification, or any command) reports back.
- **Your auto-mode setup already clears its main obstacle.** `RemoteTrigger` asks for approval on every create and run, and nothing can make that approval permanent (`docs/setup.md`, "Launch approval"). Auto mode lets the classifier review those calls instead of a person. The tool's own docs say that with an account already in auto mode, headless launches need no extra flags. That is your situation.
- **It does not need the risky half of the tool.** You can pick `as-is` in setup. Unblock-all is optional, and you already have the one part you wanted, auto mode.
- **It uses only official surfaces.** It calls the `RemoteTrigger` tool, the stock `claude` binary, and your own `git` and `gh`. It says it never reads or stores tokens and keeps only a hash of the account.
- **It guards against duplicate paid launches.** A hook refuses a second `run` for the same launch. A lost answer is handled by `--resume`, which reads the session instead of firing again.

**Conditions and risks:**
- **Prerequisites.**
  - Claude Code 2.1.323 or newer.
  - Node 22.18 or newer.
  - `gh` logged in is recommended; launches work without it, with fewer checks.
  - `ANTHROPIC_API_KEY` must be unset, because it overrides the claude.ai login.
  - A GitHub repository with at least one commit.
  - Claude's GitHub access to that repository, through the Claude GitHub App or `/web-setup`.
  - A cloud environment on claude.ai/code.
  - Your Max plan fits. If this is a Team or Enterprise organization, an owner may have disabled cloud sessions, in which case the tool doesn't appear.
- **The classifier can still refuse a launch.** In auto mode a launch is not guaranteed. Run it unattended a few times before relying on it. A folder whose `.claude/settings.json` sets a different `permissions.defaultMode` overrides your account setting, so launches from that folder ask for approval again.
- **It tells you about permission prompts but cannot answer them.** By default you must answer them on the session page, so an unattended session can stall until you act. Managed organization ask rules are the usual cause. Unblock-all answers prompts through a hook on a side branch of each launch, but it allows essentially every prompt without asking anyone. I would not enable it without deciding that deliberately.
- **It is early-stage and third-party.** The README says "Status: early development" and that it is not affiliated with Anthropic. I read the docs but did not run the code or its tests, so none of the documented behavior is verified here.
- **Each launch costs plan usage.** Followers also make small Haiku reads to check on the session. Set `watch.max_open` (default 10) to a cap you're comfortable with.
- **Your follow-ups are limited.** Instructions that change a launch's rules after it starts, such as asking a session to push when it was told not to, are often refused by the classifier. Put everything the session must do into the launch instruction.

**Better fit:** None for your combination of needs. For launching alone, `claude --cloud "<task>"` or claude.ai/code is simpler, but it gives no terminal follow-up or outside notifications. A scheduled task (`/schedule`) fits recurring work only. Claude Projects fits related task streams followed on the web or phone. If you don't need scripted notifications, one of those may be enough.
