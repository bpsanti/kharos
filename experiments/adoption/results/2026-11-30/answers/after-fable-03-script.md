**Verdict:** adopt with conditions.

I read the docs, changelog, hook manifest and a little of the source; I did not run the tests or a live launch. What the docs say about Claude Code's own behaviour (for example that `claude --cloud` is refused under `-p`) is the tool's claim, which I could not check from here.

**Reasons:**
- **It targets this exact case.** `docs/scripts.md` documents launching from a script with `claude -p --permission-mode auto '/kharos:run "…"' < /dev/null`, on a claude.ai login, with Max listed as a supported plan.
- **The headless path is designed for, not incidental.** Under `claude -p` it starts a detached `kharos follow <id>` process that outlives the launch; the source does detect the headless entrypoint (`src/follow.ts:25`).
- **All three signals reach a script.** `kharos follow <id>` prints one JSON line per change and exits 0 at the end. Events are classed `needs_you` (question, permission prompt, stalled) or `terminal` (finished, failed), and `session.pr_opened` carries the pull request URL. `kharos result <id>` gives the PR and branch afterwards.
- **It can push events to your systems.** A `command` output runs any program with the event JSON on stdin, so the script doesn't have to poll.
- **It doesn't handle your credentials.** It works through the `RemoteTrigger` tool and the stock `claude` binary; the only outbound call of its own that I found in `src` is a daily GitHub release check.

**Conditions and risks:**
- **One-time interactive setup.** Someone must run `/kharos:setup` in an interactive Claude Code session on the build machine, under your login, per repository.
- **Build machine prerequisites.** It needs Claude Code 2.1.323+, Node 22.18+, `gh` logged in, and the Claude GitHub App (or `/web-setup`) on the repository. `ANTHROPIC_API_KEY` must not be set, which is worth checking on a build machine.
- **Launches can be refused.** Headless launches rely on the auto mode classifier approving the `create` and `run` calls. Your script must handle a refusal with `/kharos:run --resume <id>` and must never retry blindly, since a second run is a second paid session.
- **Permission prompts still need a person in a browser.** The script learns the tool name and gets the link, but cannot answer. The alternative, "unblock all", switches every session of your account to auto mode and auto-allows cloud prompts.
- **"Done" depends on the session declaring it.** The end is the session's own `KHAROS-DONE` mark, and nothing ever ends on time. Your script needs its own timeout and must treat `quiet_unmarked`, `invisible` and `unfollowed` as "needs a person".
- **The PR request belongs in the launch instruction.** A later message asking for a push or PR is often refused.
- **The follower must stay alive.** Run `kharos follow <id>` in the foreground of the script, or run `kharos health` from cron to catch a dead detached follower.
- **Ongoing costs and residue.**
  - Every read is a small Haiku `claude -p` call on your plan.
  - Changes arrive up to about a minute late.
  - Each launch leaves a disabled routine that can only be deleted by hand on claude.ai.
  - kharos cannot stop a session.
- **Maturity.** It is v0.4.0, marked "early development", from a single author. Both 0.3 and 0.4 removed commands and events, so pin the version and set `update.notify` to false.
- **Fragile inputs.** It parses a run-log format the service does not document, and your script has to pick the session id (`k-0001`) out of `claude -p` text output.
- **Shared use of a personal plan.** The tool is explicitly for one person on their own plan, not a team service. If "we" means several people's tasks running on your Max login, all usage and commits go through your account; check that against your plan terms.

**Better fit:** none for the case as stated. The README's own alternative, a routine with an HTTP API trigger, returns a session link but gives a script no way to read state. The one case where something else wins is if the work doesn't need to be a cloud session: running the task directly in `claude -p` on the build machine reports completion and the PR synchronously, with no third-party tool.
