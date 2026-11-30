**Verdict: adopt with conditions.**

**Reasons**

- **It's built for this exact job.** kharos launches a cloud session from a terminal and tells you when it needs a person, is stuck, or is done. Its own "When to use something else" table recommends it for "Launching and following from the terminal, or notifying another system". It points one-off jobs that need no outside notices to `claude --cloud`. Your script needs those notices, so it's the case kharos targets.
- **It supports headless `claude -p` launches.** A headless launch starts a separate `kharos follow <id>` process that keeps running after `claude -p` exits. Without this, Claude Code would stop a background follower 10 minutes after the last turn (README "Headless launches", `docs/follow.md:117-128`).
- **Your script can get all three signals without a model:**
  - **Needs a person:** `waiting_answer`, `waiting_permission` and `quiet_unmarked` events.
  - **Done:** `session.finished`, `failed`, `ended_unmarked` or `auto_closed`.
  - **Pull request:** a `pr_opened` event, plus the PR in the finished event and in `kharos result <id>`.
  - **How the script receives them:** a `command` output that gets each event as JSON on stdin, the `events.jsonl` journal, or `kharos follow <id>`, which prints one JSON line per change (`docs/outputs.md`). Delivery is at-least-once with an event `id` for dropping repeats.
- **It works with your login.** It needs a claude.ai login on Pro, Max, Team or Enterprise and uses only `RemoteTrigger` and the normal `claude` binary. It never handles your token. A Max plan qualifies.
- **It won't spend usage twice.** A launch fires once, a second `run` is refused, and nothing retries a paid fire by itself (outside the opt-in `--queue`). That matters for an unattended script.

**Conditions and risks**

What has to be true:
- **Launch command:** start it as `claude -p --permission-mode auto "/kharos:run ..." < /dev/null`. Without auto mode, the `run` step waits for an approval nobody can give. Without `/dev/null`, `claude -p` waits for input.
- **Build machine:** `ANTHROPIC_API_KEY` must not be set (it overrides the login), plus Node ≥ 22.18 and Claude Code ≥ 2.1.323.
- **One-time setup:** someone runs `/kharos:setup` on that machine under that account. It needs the Claude GitHub App on the repo (or `/web-setup`) and a cloud environment.
- **The follower must stay alive.** A runner that tears down its processes or home directory after each job will kill it. The machine needs a persistent state folder and a long-lived process. Add `kharos health` to cron, which exits 1 when a session has no follower.
- **The script can only report, not answer.** Permission prompts are answered by a person on the session page. Questions are answered with `claude -p '/kharos:send <id> "<answer>"'`.

What could go wrong:
- **Maturity:** it's v0.4.0, "early development", from one third-party author, and not affiliated with Anthropic. It reads log formats the service doesn't document. A format change shows up as `invisible`, not a false "finished", but your script still has to handle that state. Pin a version and review updates before installing them.
- **It runs as you.** It follows only sessions launched from its own login and is explicitly "not a team service". Every session uses your Max plan, pushes with your GitHub credential, and commits as `Claude <noreply@anthropic.com>` unless the environment sets the git identity variables. If several people or jobs trigger the script, check that this fits your plan's terms and your team's policies.
- **Don't turn on "unblock all" casually.** It puts every session of your account in auto mode, including your interactive ones, and auto-allows prompts in cloud sessions.
- **Cleanup and cost:** each launch leaves a disabled routine that you delete by hand on its page. Reads cost a small amount of Haiku usage. Manual runs are limited to 30 per hour per routine and 100 per hour per account.
- **"Done" needs a declaration.** A session counts as done only when it writes its end mark, when someone closes it, or when its PRs are merged or closed. Your script must not treat "no news" as finished, and should handle the end-report collection phase.

**Better fit: none.** `claude --cloud "<task>"` is the official way to launch, but it gives the script no notices about the session's state. You'd only switch to it if you dropped the "needs a person / done / which PR" requirement. If this becomes a shared team pipeline rather than your own automation, the tool's single-person design no longer fits. In that case, look at a dedicated account on a Team or Enterprise plan rather than stretching kharos.
