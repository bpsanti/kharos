Verdict: **Adopt with conditions.**

**Reasons**
- **It does the loop you described.** `/kharos:run` launches a cloud session and starts a background follower agent in your Claude Code session. The follower reports back in that same session when the cloud session asks a question, waits on a permission prompt, or ends. `/kharos:result <id>` then shows the final report, branch and PR (`docs/follow.md`, README).
- **It fits your plan and workflow.** It needs a claude.ai login on Pro, Max, Ultra, Team or Enterprise, and you're on Max. It runs only inside Claude Code and the terminal.
- **It stays on official surfaces.** It uses the `RemoteTrigger` tool and the unmodified `claude` binary. It says it never reads or stores your tokens. The only secret it reads is an optional Slack webhook. That is the main safety point for something running all day.
- **It is conservative by design.** The design (`STRATEGY.md`) fires each launch once and never answers a session's question or permission prompt. It never merges anything and treats remote text as data. A session's state comes from tested code, not from a model's reading of the log. A read it can't parse shows as "invisible", never as "finished".
- **It is cheap to run.** Each follower makes small Haiku reads every 15–60 seconds, and followers share reads, so the README's "fraction of a cent per read" claim is plausible. I haven't measured it.
- **I read the docs, not the code.** There is a large test suite with recorded log fixtures, but I haven't run it.

**Conditions and risks**
- **Maturity.** The README says "early development", and it depends on an undocumented cloud log format that can change. The README cites an open Claude Code issue (#97450) saying there is no supported way to read cloud sessions from a terminal. If Anthropic ships that, kharos may become redundant or break.
- **Launch approvals.** `RemoteTrigger` asks you to approve every `create` and `run`, with no "always allow". Outside auto mode you approve two prompts per launch.
  - The fix it offers, "unblock all", has a large blast radius. It puts every session on your account in auto mode, and it adds a permission hook that auto-allows prompts inside cloud sessions.
  - Pick `as-is` first. Use unblock all only if you accept that trade-off.
- **Latency.** Reports arrive up to about a minute after the event, and only when your session takes its next turn. An idle terminal won't interrupt you. Desktop notifications can cover that gap.
- **Permission prompts need you.** By default you answer them on the claude.ai session page, not in the terminal. Questions you can answer with `/kharos:send`.
- **Follower lifetime.** Followers die when you close Claude Code. A Stop hook restarts them at the next turn end, and the cloud session keeps running meanwhile.
- **Repository and environment.**
  - You need a GitHub repository with at least one commit.
  - You need the Claude GitHub App installed or `/web-setup` run (this sends your `gh` token to your Claude account).
  - You need a cloud environment.
  - Work comes back as a branch or PR, not as local file changes.
- **Environment.** You need Node 22.18 or newer, `gh`, and Claude Code 2.1.323 or newer. `ANTHROPIC_API_KEY` must be unset.
- **Cost.** Each launch spends plan usage, and kharos can't show what a session cost. It also can't stop a running cloud session; use the session page for that.
- **Account trust.** On Team or Enterprise, an owner may have disabled cloud sessions, and managed settings can block parts of this.
- **Third-party plugin.** It is unaffiliated with Anthropic, and I haven't audited the code. Skim `hooks/hooks.json`, `scripts/kharos` and `cloud/kharos-permission.mjs` before installing. Try it on a throwaway repo first, using the README's HELLO.md quickstart.

**Better fit**
None that I can confirm for your stated need, which is to launch from the terminal and get notified and read results in the same session.
- The README's own alternatives (`claude --cloud`, claude.ai/code, Claude Projects) don't deliver status or replies back into a terminal session.
- Claude Projects is aimed at the web, desktop and phone.
- If you only need to hand off a task and check on it later, plain `claude --cloud "<task>"` has no extra dependency.
- That comparison comes from the README's claims about Claude Code 2.1.332, so check `claude --help` on your version for anything newer.
