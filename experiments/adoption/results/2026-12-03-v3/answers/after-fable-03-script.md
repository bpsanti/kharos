**Verdict: adopt with conditions.** Pilot it on one repository first. I read the docs, strategy, changelog, hooks and the follower source, but ran nothing, and I could not check its claims about Claude Code or the cited issue from here.

**Reasons**

- **It targets your case.** `docs/scripts.md` describes this setup: a script launches through `claude -p --permission-mode auto '/kharos:run "<task>"' < /dev/null`, on a claude.ai login (Max is listed; API keys are not supported).
- **Your three signals exist as machine-readable events.** `kharos follow <id>` prints one JSON line per change and exits 0 at the end. Events are also appended to `events.jsonl` and can be piped to any command.

  | You want | Event |
  |---|---|
  | Needs a person | class `needs_you` (question, permission prompt, stalled, usage limit) |
  | Done | class `terminal` (`session.finished`, `session.failed`, and others) |
  | Which pull request | `session.pr_opened`, with the URL in `pr`; also in `kharos result <id>` |

- **Headless is handled on purpose.** Under `claude -p` it starts a detached follower process that outlives the launch (`src/follow.ts:216`), instead of a background agent that would be stopped.
- **The gap is real, by its account.** The README says `claude --cloud` is refused with `-p`, and nothing official reads a cloud session's state from a script.
- **Its restraint suits unattended use.** It never fires a launch twice, and treats unreadable state as `invisible`, never as finished. I found no credential reads in `src/`; the only direct network call is a release check.

**Conditions and risks**

- **One-time interactive setup.** Someone must run `/kharos:setup` on the build machine for that account and repository. It needs Node 22.18+, `gh` logged in, and Claude's GitHub access to the repository.
- **`ANTHROPIC_API_KEY` must be unset** in the script's environment, or it overrides the login.
- **Launch approval rests on the auto-mode classifier.** If it blocks the `create` or `run`, the launch stops, so the script must handle that. Confirm auto mode is available on your account.
- **Choose `as-is`, not the recommended `unblock-all`.** `unblock-all` puts every session of your account in auto mode and auto-allows prompts inside cloud sessions.
- **"Needs a person" means you.** Permission prompts can only be answered on the session page under your login; questions can be answered with `kharos send`.
- **The machine must be persistent.** The follower and its state live on the build machine; an ephemeral runner loses both. Run `kharos health` from cron.
- **Take the session id from kharos, not from the `claude -p` text.** That text is model-relayed; use `kharos list` or the `session.opened` event.
- **It spends your Max usage.** Each cloud session counts, and each read every 15–60 seconds is a small Haiku `claude -p` call. A usage limit stalls sessions and competes with your own work.
- **End detection is soft.** It relies on the session writing a `KHAROS-DONE` mark and on an undocumented log format. A Claude Code update can turn sessions `invisible`, so pin both versions.
- **It is young.** Version 0.5.0, "early development", one author, not affiliated with Anthropic; 0.4.0 removed options. It also installs hooks that run in every Claude Code session on that machine.
- **Personal plan, shared automation.** kharos calls itself "not a team service". Check that Anthropic's terms allow your Max subscription to drive a team's unattended script.
- **Public repositories:** the pull request body can publish the session link.

**Better fit**

None for the requirement as stated. Two things to rule out first:

- **Run the task in the `claude -p` you already have.** If the work does not need to run in the cloud, the script gets the end, the output and the pull request directly, with no follower.
- **Check your installed Claude Code.** If it has since shipped a headless read of cloud sessions, use that instead.
