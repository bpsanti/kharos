**Verdict:** adopt with conditions.

I read the docs, skill definitions and strategy file in this directory. I did not run the tool or its tests, so everything below is what kharos documents, not behaviour I observed.

**Reasons:**
- **Unattended launch from a script is a documented path.** A script runs `claude -p '/kharos:run "<task>"' < /dev/null`. Because your account already starts in auto mode, the classifier reviews the two `RemoteTrigger` calls instead of a person, and you need no extra flag (`docs/scripts.md`, `docs/setup.md` "Launch approval").
- **You do not need its riskiest feature.** "Unblock all" exists partly to switch the account to auto mode, which you already have. You can pick `as-is` at setup and skip the hook that auto-allows every permission prompt inside cloud sessions.
- **"Tell me when a session needs me" is its core job.** A headless launch starts a detached follower process that survives `claude -p`. It sends `needs_you` events (question, permission prompt, stuck, not fired) to a desktop notification, Slack, a file or any command, and repeats them every 120 minutes by default.
- **"Ask Claude to launch" works, but only indirectly.** Every slash command is marked `disable-model-invocation: true`, so Claude cannot call `/kharos:run` itself. The `kharos-guide` skill lets an agent do the same steps by hand, only "when your instructions explicitly authorize launching one".
- **Max is a supported plan**, and it uses only the `claude` binary, `RemoteTrigger` and your `gh`, with no tokens stored.

**Conditions and risks:**
- **Setup is interactive, once.** You need Claude Code 2.1.323+, Node 22.18+, `gh` logged in, a GitHub repository Claude can reach and a cloud environment. `ANTHROPIC_API_KEY` must be unset, including in the cron or script environment.
- **Standing authorization for Claude.** Put an explicit "you may launch kharos cloud sessions" in your prompt or CLAUDE.md, or Claude should decline.
- **Auto mode is not a guarantee.** The classifier decides each `create` and `run` and can refuse; the launch then stops until `/kharos:run --resume <id>`. A folder whose `.claude/settings.json` sets another `defaultMode` brings the approval prompt back.
- **Some things still need you in a browser.** Under `as-is`, permission prompts in the cloud session can only be answered on the session page. Questions can be answered with `kharos send`. kharos cannot stop a session.
- **Configure the outputs or you will not hear anything.** With nobody at the keyboard, events only reach you through an output. Slack with the default webhook option only sends from hooks, so use `webhook_env` or a `command` output for scripts. Run `kharos health` from cron to catch a dead follower.
- **Unattended spend.** Each launch uses plan usage, and each follower read is a small Haiku call. The only brake is `watch.max_open` (default 10), plus the service's caps of 30 runs per routine and 100 per account per hour.
- **Leftovers.** Every launch creates a routine that kharos cannot delete; you remove them by hand on the routine page.
- **Maturity.** It is version 0.4.0, "early development", single author, and 0.4.0 removed options that 0.3.x had. Log reading depends on formats the service does not document; a change shows as `invisible`.
- **Scope.** One repository per profile, no fan-out across sessions, no recurring launches.

**Better fit:** none for the case as you describe it. Two narrower cases go elsewhere, by kharos's own account:
- **Launches on a timetable:** use `/schedule`.
- **A one-off task where you do not need a notice:** use `claude --cloud "<task>"`.
