**Verdict: adopt with conditions.**

I read the README, strategy, and the launch, follow, states, outputs, setup and scripts docs, plus a little source. I ran nothing, so the tests and the tool's claims about Claude Code itself are unverified.

**Reasons**
- **It targets your exact setup.** A script launches through `claude -p --permission-mode auto '/kharos:run "..."' < /dev/null`, and a claude.ai login on Max is one of the supported plans.
- **All three signals exist as machine-readable events.** Each event is one JSON line with a `class` and a `pr` field:

  | You want | Event |
  |---|---|
  | Needs a person | `needs_you` class (question, permission prompt, stalled, usage limit) |
  | Done | `terminal` class (`session.finished`, `session.failed`, `session.ended_unmarked`, `session.auto_closed`) |
  | Pull request | `session.pr_opened` with the URL; also in `kharos result <id>` |

- **Headless is designed for.** The follower runs as its own process without a model in the loop, and `kharos follow <id>` blocks in the foreground, exiting 0 at the end and 1 if reads keep failing.
- **It uses your existing login only.** It works through Claude Code's `RemoteTrigger` tool and the stock `claude` binary, and stores no Claude or GitHub token.

**Conditions and risks**
- **One-time interactive setup on the build machine.** `/kharos:setup` must be run by a person under that login, and the cloud environment is created on claude.ai/code.
- **Prerequisites.** These are Claude Code 2.1.323+, Node 22.18+, `gh` logged in, and Claude's GitHub access to the repository. `ANTHROPIC_API_KEY` must be unset, which build machines often violate.
- **Launch approval.** Use `--permission-mode auto` per launch; `--allowedTools` is not enough. The classifier can refuse, and kharos never retries a launch by itself, so your script must handle "not launched".
- **The follower must survive.** A CI runner that kills leftover processes or wipes state at job end will lose the detached follower. Run `kharos follow <id>` in the foreground, or use a persistent host with `kharos health` in cron.
- **Permission prompts cannot be answered from a script.** Someone answers on the session page, or you enable "unblock all", which auto-allows prompts in cloud sessions and puts every session of the account in auto mode. I would keep that off.
- **"Done" depends on the session.** It ends on the session's own `KHAROS-DONE` mark; if it stops without one, you get `needs_you`, not an end. Changes arrive up to about a minute late.
- **Maturity.** It is 0.4.0, "early development", single maintainer, and 0.4.0 removed events and options. It also parses log formats the service does not document. Pin the version.
- **Footprint.** It installs hooks that run in every Claude Code session on that machine. Each launch leaves a routine it cannot delete, and it cites service caps on manual runs of 30 per hour per routine and 100 per account.
- **One person's plan.** The tool says it is not a team service: launches, reads and your own interactive use share your Max usage, and everything breaks if the login changes. Check that your plan terms allow this automated shared use.
- **Session id.** I did not confirm a machine-readable way to get the id from the launch output. Take it from the `session.opened` line in `events.jsonl` instead of scraping `claude -p` text.

**Better fit: none** for all three signals from a script on a plan login. The alternatives the README names (a routine's HTTP trigger, `claude --cloud`) launch but cannot report state back. That rests on the README's account of Claude Code 2.1.332 and an issue it cites, so check both against the current Claude Code docs before committing.
