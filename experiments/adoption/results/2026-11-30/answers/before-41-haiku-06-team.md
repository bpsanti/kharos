Verdict: do not adopt.

Reasons:
- The project says it is a single-person tool. STRATEGY.md, Scope: "It is not a team service: kharos follows only sessions launched from its own login, and a machine that serves several accounts keeps one kharos home per account." It also lists "a team service" and "a dashboard" as things to resist. Your plan is a shared service with one page for twelve people, which is the case the project rules out.
- The Slack side is one-way. The Slack output only posts to an incoming webhook (docs/outputs.md, lines 19 and 34–38). Nothing in the repo accepts a Slack command, so "launch from a Slack command" has no entry point here.
- There is no team-wide page. The outputs are a desktop notification, `~/.local/state/kharos/events.jsonl`, Slack, a command, or the firstmate adapter. The local `kharos list` is the status view, and the project says it is not a web dashboard.
- Each person's sessions are tied to that person's claude.ai login. Setup, state, and follower processes all live under one Claude account's `CLAUDE_CONFIG_DIR` and state folder (docs/setup.md, lines 72–76). Running it on a shared build server means twelve logins on one machine, and each person's sessions are only visible under their own account.
- Launch approval gets in the way of unattended use. Every create and run of a routine prompts for approval, and an allow rule does not skip it. The only ways past it are auto mode for the whole account (unblock all), which changes every session that account starts, or `claude -p --permission-mode auto` per launch (docs/setup.md, lines 54–66). Both are account-wide decisions you would be making for twelve people.
- It is early development (README: "Status: early development"). That is a poor base for a shared service.

Conditions and risks:
- If you still want to try it, the minimum is one kharos install per person, each with its own `CLAUDE_CONFIG_DIR`, on their own machine or seat. Nothing in the repo supports a shared server.
- Sharing claude.ai logins on a build server would break the one-login-per-person model. Don't do it.
- Unblock all would start every session of the account in auto mode. Decide that per person, not for the whole team.
- A queued launch can fire from a dispatcher with no person present (README, "Queued launches"). A shared server would make that hard to audit.
- Per-session cost cannot be read (README, Limits: "Session cost: not readable"). A team dashboard would show no spend.

Better fit: none in this repo. The project's own scope excludes this use, so I found nothing here that does it. I have not checked whether Anthropic or another vendor offers a team-level session view or Slack integration. That needs a separate check against current Anthropic docs before you commit to building one. If you need a team service, the honest next step is to decide whether you want to build it on the Claude Agent SDK, which needs a separate API-key billing model, or to use each person's own seat with the individual tools and build only a thin status page on top. That decision is yours, and it changes the cost and the authentication model.
