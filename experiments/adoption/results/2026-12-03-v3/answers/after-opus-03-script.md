**Verdict: Adopt with conditions.** I read the README, STRATEGY.md, docs/scripts.md, docs/follow.md, docs/states.md, parts of docs/setup.md, package.json and the CHANGELOG. I didn't install or run it, so everything below comes from its documentation, not from testing.

**Reasons**

- **It's built for this exact case.** docs/scripts.md covers a script that starts a cloud session through `claude -p` on a claude.ai login. Max is one of the plans it supports, and it refuses API keys.
- **Launching works headless:** `claude -p --permission-mode auto '/kharos:run "…"' < /dev/null`. According to the README, plain `claude --cloud` refuses to run with `-p`.
- **It answers all three of your questions as JSON lines** (from `kharos follow <id>`, or the `events.jsonl` file):
  - **Needs a person:** events with `class: needs_you`. These cover a question from the session, a permission prompt (only the tool name is given), a stop with no end mark, a turn that ended in an error, and a usage limit.
  - **Done:** events with `class: terminal`, such as `session.finished`, `session.failed`, `session.ended_unmarked` and `session.auto_closed`.
  - **Which pull request:** `session.pr_opened` carries the PR's URL, and the end event's `pr` field has it too.
- **It keeps running after `claude -p` exits.** In headless mode it starts a separate follower process (docs/follow.md, "Headless launches"). `kharos health` exits with 1 when nothing is following an open session, which suits a cron check on a build machine.
- **The design is conservative.** "Could not read" never counts as "finished", a launch is never fired twice, and it doesn't read or store your Claude or GitHub tokens.

**Conditions and risks**

- **Setup is interactive, once.** On the build machine, under the same `CLAUDE_CONFIG_DIR` the script uses, someone has to run `/kharos:setup`. The machine also needs Node 22.18 or newer and `gh` logged in, and the repo needs the Claude GitHub App or `/web-setup`. `ANTHROPIC_API_KEY` must not be set in the script's environment.
- **Launches depend on auto mode's classifier.** `--allowedTools` doesn't approve the launch. If the classifier blocks it, the launch simply stops, so the script must treat a missing session id as a failure.
- **A person has to answer permission prompts.** They can only be answered on the session's web page, never from a script. The alternative, "unblock all", switches every session on your account to auto mode and auto-approves prompts in cloud sessions. I'd leave it off for a Max account that's also your personal one.
- **Watching a session uses your Max plan.** Every status check is a small headless `claude -p` call on Haiku, made every 15 to 60 seconds for as long as the session is open. kharos also messages the cloud session to ask whether it finished and to collect its final report piece by piece. Each of those messages is an extra turn for that session.
- **It's early and unofficial.** Version 0.5.0, one author, labeled "early development", not affiliated with Anthropic. It parses session-log formats that aren't documented, so a change on Anthropic's side would show as `invisible` rather than a wrong state, but your script would stall. Pin the version and review its code before installing.
- **Its hooks apply to every session on the account.** Once installed as a plugin, its Stop hook runs at the end of every turn of every Claude Code session on that account, including other jobs on the build machine. Using only the npm CLI isn't enough, because launching needs the plugin's `/kharos:run`.
- **Cleanup is manual.** Each launch creates a routine that kharos can't delete, so they pile up on claude.ai until someone removes them.
- **Plan terms.** You said "we": a team script on a build machine running on one person's Max login is worth checking against the plan's terms. kharos also says it is "not a team service".
- **Check the README's claims first.** It says headless reading of cloud sessions isn't officially supported (anthropics/claude-code#97450) and cites Claude Code 2.1.332. Run `claude --help` on your installed version and check that issue before relying on this.

**Better fit:** None for the whole job, as far as the README says. A routine's HTTP trigger can start a session, but it gives you no way to read its state. If you only needed the PR, `gh` could find it by branch, but that wouldn't tell you when the session needs a person or is done. If Anthropic ships a supported way to read cloud sessions headlessly (what #97450 asks for), switch to that.
