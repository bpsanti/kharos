Verdict: adopt with conditions.

Reasons:
- Your setup matches what it does. You work in the terminal on a Max plan, and kharos is built for that: it launches cloud Claude Code sessions from a terminal, follows them, and reports back in your session when one asks a question, waits on a permission prompt, or ends. The README's "When to use something else" table names launching and following from the terminal as its own use case.
- Notices come back into your session through background follower agents, so you can keep working while it runs. The README says a change reaches you within about a minute, at your next turn.
- It uses only official surfaces (the built-in `RemoteTrigger` tool and the `claude` binary). It does not read or store your login, which matters for a Max account.
- Each launch is created disabled and fired once, and a second run is refused. That guards against paid sessions starting twice, which matters on a plan where every session spends your usage.
- It is a plugin with no build step and no runtime dependency. It needs Node 22.18 or newer and Claude Code 2.1.323 or newer.
- Caveat on my check: I read the docs (README, `STRATEGY.md`, `docs/states.md`, `docs/permissions.md`) but not the source, and I did not run `npm run check`. I also did not check your Claude Code version, Node version, or environment. The README says "Status: early development", so treat it as young software.

Conditions and risks:
- **Requirements:** a claude.ai login on Pro, Max, Team or Enterprise. `ANTHROPIC_API_KEY` must not be set, because it overrides the login. Check your shell profile for it. The repository needs at least one commit, GitHub access for the cloud side (the Claude GitHub App, or `/web-setup`), and a cloud environment on claude.ai/code. Run `/kharos:setup` once per account, then `/kharos:doctor`.
- **Your session has to stay open.** Closing Claude Code stops its follower agents. The cloud session keeps running, but you stop getting notices until a follower restarts. Nothing in kharos can stop a cloud session except its page.
- **Permission prompts mostly need the session page.** By default kharos does not answer them. Prompts come from organization ask rules, repository ask rules, and repeated classifier blocks. If your repository's work hits those, you'll get a notice and then have to go to claude.ai to answer. Tools like `psql` have been seen prompting this way.
- **Unblock all is a separate decision.** It is opt-in and off by default. Turning it on allows every prompt in cloud sessions and sets all sessions on the account to auto mode, not just kharos launches. I would not turn it on until you have run a few launches and understand what it changes.
- **Each launch asks for approval in Claude Code.** Allow rules do not skip it. Auto mode or unblock all removes the prompt.
- **Results come back as a branch or pull request, not as local files.** You pull them yourself. Commits are authored as `Claude <noreply@anthropic.com>` unless the environment sets the `GIT_AUTHOR_*` variables.
- **Mid-run messages that change a rule can be refused.** The auto mode classifier treats them as actions you did not ask for. Put git and GitHub instructions in the launch prompt, not in a later `/kharos:send`.
- **Usage adds up.** Five sessions spend five times your plan usage. The follower reads cost a fraction of a cent each.

Better fit: none for your stated need. `claude --cloud` or claude.ai/code gives you isolated one-off tasks, but no terminal notices. Claude Projects suits shared context across many tasks, and `/schedule` suits recurring jobs. Neither notifies your terminal session.
