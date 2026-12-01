**Verdict:** Adopt with conditions.

**Reasons:**
- **It covers the part Claude Code doesn't.** Claude Code can already start a cloud session without you: `claude --cloud` in a terminal, or an HTTP trigger on a routine. What it lacks is a supported way for a terminal or script to read the session afterwards, so you can't tell when it needs you. kharos fills that gap. `kharos follow`, `kharos wait` and the outputs (a JSON-lines file, a desktop notification, or any command) report when a session asks a question, sits at a permission prompt, or ends. That is your second requirement.
- **Your auto mode setting is the main thing it needs for unattended launches.** Each launch makes two `RemoteTrigger` calls, `create` and `run`, and Claude Code offers no "always allow" for them. In auto mode, Claude Code's own classifier reviews those calls instead of a person. The docs say a headless launch then needs only `claude -p '/kharos:run "..."' < /dev/null`, with no extra flag (`docs/scripts.md:23-28`, `docs/setup.md:52-62`). On another account, every launch would wait for two approvals.
- **It works through official tools only.** It uses `RemoteTrigger`, the unmodified `claude` binary and your own `git` and `gh`. It never touches your Claude or GitHub tokens, and it never fires a launch twice (`STRATEGY.md`). That matters when nobody is watching the launches.
- **Max is a supported plan.** You also don't need its account-wide "unblock all" mode, because your account is already in auto mode.

**Conditions and risks:**
- **Choose `as-is` at setup, not `unblock-all`.** `unblock-all` adds a hook that answers permission prompts inside cloud sessions with nobody asked. That works against wanting to know when a session needs you. With `as-is`, kharos tells you about the prompt and you answer it on the session page. A script can't answer it.
- **Launches can still be refused.** The classifier decides each launch, so some won't go through. A refused one is reported in `kharos list`, `logs/dispatch.log` and a `session.not_fired` event. Your script should check for that and not assume the launch worked.
- **Claude only launches when told it may.** Its guide lets it launch only when your instructions explicitly allow it, so say so in the prompt or the script.
- **Alerts depend on the follower staying alive.** A headless launch hands following to a separate `kharos follow` process. Run `kharos health` from cron or launchd to catch an open session that has lost its follower. Use the desktop, file or command output for alerts. With the default setup, Slack only sends from inside a Claude Code session.
- **Setup needs:**
  - Node 22.18 or newer
  - `gh` logged in
  - the Claude GitHub App (or `/web-setup`) for each repository
  - a cloud environment
  - an interactive `/kharos:setup` once per repository
  - `ANTHROPIC_API_KEY` not set
- **Costs:** every launch uses plan usage. Each read by the follower is a small headless `claude -p` call on Haiku. A cap of 10 open sessions (`watch.max_open`) limits how many run at once.
- **Maturity:** it says it is in early development, and it is a third-party plugin (not affiliated with Anthropic) that installs hooks. Read `hooks/` and `cloud/kharos-permission.mjs` before installing. It also depends on session log formats the service doesn't document. It handles changes there by reporting the session as `invisible` rather than wrongly as finished, but changes upstream can still break following.
- **Cleanup:** each launch creates its own routine, which kharos can't delete. They pile up on the routines page until you delete them by hand.

**Better fit:** None for what you described. Launching and also being told when a session needs you is exactly the gap kharos fills. If you ever only need to launch, a routine with an HTTP trigger is simpler and needs no third-party plugin.
