**Verdict: adopt with conditions.**

**Reasons**

- **It does what you asked for.** kharos is a Claude Code plugin plus a `kharos` CLI. It launches a cloud session from `claude -p`, then follows it and reports when the session needs a person, when it ends, and which pull request it opened (`docs/scripts.md`, `docs/states.md`).
- **It's built for headless runs.** In `claude -p`, it doesn't use a background agent, which would be killed about 10 minutes after the run ends. Instead it starts a separate `kharos follow <id>` process that keeps running after `claude -p` exits (`docs/follow.md:115-136`). Your script can run `kharos follow <id>` itself and read one JSON line per change. It exits 0 when the session ends and 1 when reads keep failing.
- **The events are easy for a script to use.** Each event has a `class` field: `needs_you` (question, permission prompt, stuck, etc.), `terminal` (finished, failed, ended unmarked, auto-closed) or `progress`. `session.pr_opened` carries the PR URL, and `session.finished` carries `pr` and `branch` (`docs/states.md:231-264`).
- **Your account type is supported.** It needs a claude.ai login on a plan such as Max, and it serves one person on their own plan. That's your setup.
- **The code matches its "no credentials" claim, as far as I checked.** I searched the source. Its only direct network call is an update check against `api.github.com`. It removes `ANTHROPIC_API_KEY` from the processes it starts and doesn't touch stored tokens. Reads go through the `RemoteTrigger` tool in the real `claude` binary.
- **Its rule for "done" is careful.** It never decides a session is finished because it went quiet. The session must write a `KHAROS-DONE` line, or kharos asks it whether it finished. When it can't read a session, it reports `invisible`, never `finished`. That matters when a script acts on "done".

**Conditions and risks**

- **Setup must happen once, by hand, on the build machine.** Someone runs `/kharos:setup` interactively, with the same `CLAUDE_CONFIG_DIR` the script will use. You'll also need Node ≥ 22.18, `gh` logged in, and either the Claude GitHub App on the repo or `/web-setup`.
- **`ANTHROPIC_API_KEY` must not be set in the script's environment.** Build machines often have it set, and the launch refuses to run if it is.
- **The launch command needs two specific flags.** Use `claude -p --permission-mode auto '/kharos:run "..."' < /dev/null`. `--allowedTools` doesn't approve the launch. Claude Code's safety classifier can still block it, so the script must handle a launch that didn't happen.
- **The session id has to be pulled from text.** The id (e.g. `k-0001`) is printed in `claude -p`'s output, which is model-written. I found no documented machine-readable launch result, so parse it defensively, or fall back to `kharos list`.
- **Permission prompts always need a person.** A script can't answer them; someone has to use the session page. Questions can be answered from the script with `printf '%s' answer | kharos send <id>`.
- **Don't turn on "unblock all" on this account.** It would start every session of your account in auto mode, not just these launches, and approve cloud prompts with nobody asked.
- **It depends on undocumented formats.** Reads parse a cloud log format that Anthropic doesn't document. A change there would show up as `invisible` rather than a false result, but it would stop you getting events.
- **It's early software.** It's version 0.4.0 and marked "early development", and 0.4.0 removed options. Pin the npm and plugin versions and read the changelog before upgrading.
- **Costs and cleanup:**
  - Each launch spends Max plan usage.
  - Each read is a small Haiku `claude -p` call, which also uses your plan.
  - Each launch leaves a routine on claude.ai that you have to delete by hand.
  - The follower processes run detached on the build machine, so add `kharos health` to cron to catch dead followers.
- **The plugin's Stop hook runs at the end of every Claude Code session on that account,** including other headless jobs on that machine. It may start follower processes there.
- **"Done" depends on the session cooperating.** If the session never sends `KHAROS-DONE` and doesn't answer kharos's question, the event is `session.quiet_unmarked`, which needs a person. A session that opened a PR closes on its own once the PR is merged or closed. So "done" can arrive as any `terminal` event, and the script should handle all of them.
- **Ownership and terms.** kharos is third-party and says it isn't affiliated with Anthropic. Because this runs on your personal Max login, check that putting a shared team script on your personal plan is acceptable for your organization.

**Better fit: none right now.** According to kharos's README, Claude Code alone can't do this headlessly: `claude --cloud` is refused under `-p`, and a routine's HTTP trigger returns a session link but gives no way to read the session. That's what Anthropic issue #97450 asks for. I couldn't verify these claims about Claude Code from here, so check `claude --help` on your version. If Anthropic ships a supported way to read a cloud session headlessly, switch to it and drop kharos.

I only read the docs and searched the source; I didn't run the test suite or a real launch.
