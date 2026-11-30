**Verdict:** adopt with conditions.

I read the docs and spot-checked the source; I did not run the tool or its tests, and its claims about Claude Code's own behaviour are the README's, not something I verified.

**Reasons:**
- **Your account is the case it is built for.** With sessions already in auto mode, Claude Code's classifier reviews each launch's two calls (`create` and `run`) instead of asking you. Outside auto mode every launch needs two approvals with no "always allow".
- **Both launch paths exist.** Ask Claude in plain words, with the request explicitly authorising a launch, or from a script: `claude -p '/kharos:run "<task>"' < /dev/null`. You do not need `--permission-mode auto` since the account is already in it.
- **It tells you when a session needs you.** A detached follower process outlives the headless launch and raises events when the session asks a question, waits on a permission prompt, stalls or ends. These go to a desktop notification, a JSON-lines file, any command, or Slack, and repeat every 120 minutes while it waits.
- **Max is a supported plan, and it stays on official surfaces.** It uses the `RemoteTrigger` tool and the unmodified `claude` binary. The only outbound call in its own source is a release check, and I found no token or credential handling.
- **You do not need its riskiest feature.** "Unblock all" exists mainly to turn on auto mode for the account, which you already have. Choose `as-is` in setup.

**Conditions and risks:**
- **Unattended is not guaranteed.** The classifier decides each launch and can block one. A blocked launch stops and reports why; only queued launches retry (three times, ten minutes apart), then wait for you.
- **A folder can override auto mode.** If the folder you launch from sets another `permissions.defaultMode`, launches there ask for approval again.
- **Cloud permission prompts still wait for you.** Under `as-is`, kharos only alerts; you answer on the session page. Unblock all removes that wait by allowing every prompt in cloud sessions with no person asked, so leave it off unless you accept that.
- **Notices depend on your machine.** The follower is a local process, so a sleeping or powered-off machine means no notices. Run `kharos health` from cron or launchd to catch a dead follower.
- **Slack needs a tweak.** With the default webhook option, Slack messages only go out from inside a Claude Code session. Set `webhook_env` or use a `command` output for truly unattended alerts.
- **It spends plan usage beyond the sessions.** Each state read is a small headless Haiku call every 15 to 60 seconds per open session.
- **It cannot stop a session or delete a routine.** Every launch leaves a routine you delete by hand on its page.
- **It is early.** Version 0.4.0, one author, "early development", and each minor release so far removed commands or config keys. It reads log formats the service does not document; a format change shows as `invisible` rather than a false "finished".
- **Setup is interactive and has prerequisites.** Once per account and repository: Node 22.18+, `gh` logged in, GitHub connected on the Claude side, and `ANTHROPIC_API_KEY` unset.

**Better fit:** none for launching unattended and being told when a session needs you. The README's comparison is against Claude Code 2.1.332, where `claude --cloud` is refused with `-p` and a routine's HTTP trigger returns a link but no way to read the session. Before installing, check whether your current Claude Code has since added a native headless start and read (the README cites an open request, anthropics/claude-code#97450); if it has, use that instead.
