**Verdict: adopt with conditions.**

I based this on the docs and a little of the source in this directory; I ran nothing, so the tool's claims about its own behaviour and about Claude Code are untested by me.

**Reasons**

- **It covers the launch from `claude -p`.** The documented path is `claude -p --permission-mode auto '/kharos:run "<task>"' < /dev/null`. Its README says `claude --cloud` is refused with `-p`, and that a routine's HTTP trigger returns a session link but no way to read the session.
- **It covers all three signals, machine-readable.** `kharos follow <id>` prints one JSON line per change and exits 0 at the end. Events carry a class: `needs_you` (question, permission prompt, stalled), `terminal` (finished, failed, archived), and `session.pr_opened` with the pull request URL in `pr`.
- **It is built for headless use.** It detects `claude -p` and follows the session with a detached process instead of a background agent, which would die 10 minutes after the run ends.
- **It fits your login.** Max is a supported plan, and it uses the existing `claude` login without reading or storing a token.
- **It is young.** It is third-party, single-author, version 0.4.0 and marked "early development". Versions 0.3.0 and 0.4.0 both removed commands, events and options.

**Conditions and risks**

- **One-time interactive setup:** someone must run `/kharos:setup` by hand on the build machine, per account and repository. The machine also needs Node 22.18+, `git`, a logged-in `gh`, and Claude Code 2.1.323+.
- **No `ANTHROPIC_API_KEY`:** it must not be set in the script's environment, because it overrides the login and the launch is refused.
- **Launch approval:** auto mode must be available, since `--allowedTools` does not approve the launch. The classifier can still refuse it, so the script must handle a launch that did not fire.
- **Launch-time question:** if the permission preflight suggests rules, the run step asks a person whether to launch now. Nobody can answer that headless, so settle the rules or the permission mode at setup.
- **Permission prompts:** the script can detect one but not answer it; a person answers on the session page. The alternative, "unblock all", auto-allows prompts in cloud sessions and starts every session of your account in auto mode.
- **No time-based end:** a session ends only on a declaration, so one that stops silently waits on a person indefinitely. The script needs its own timeout, and kharos cannot stop a cloud session, only ask it to.
- **Several end states:** handle `failed`, `ended_unmarked`, `auto_closed` and `session.unfollowed`, not only `finished`. Delivery is at least once, so de-duplicate on the event `id`.
- **Session id:** I found no JSON output for the launch itself, so the id comes from text printed through the model. Reading `session.opened` from `events.jsonl` or a `file`/`command` output is safer.
- **Plan usage:** each session spends your Max usage, and each read is a small Haiku `claude -p` every 15–60 seconds for the session's life.
- **Leftovers:** every launch leaves a disabled routine that can only be deleted by hand on its web page. The docs list a service cap of 100 hand-started runs per account per hour.
- **Fragility:** state is parsed from a run-log format the service does not document. The docs say a format change shows as `invisible` rather than a false "finished", but following would stop working until a fix.
- **Single account:** it is explicitly not a team service. Everything runs on your login, and only sessions launched from it are followed.
- **Outputs on a build machine:** use `kharos follow`, a `file` or a `command` output. Desktop notifications are useless there, and the default Slack option only sends from inside a Claude Code session.
- **Upkeep:** pin the version and re-test on each upgrade. The README cites an open request for native headless read of cloud sessions (anthropics/claude-code#97450); if that ships, revisit.

**Better fit:** none. The alternatives its README names each miss a requirement: `claude --cloud` is refused under `-p`, a routine's HTTP trigger cannot be read back, and Claude Projects and `/schedule` do not report to a script. Polling GitHub with `gh` would find the pull request but not tell you when the session needs a person.
