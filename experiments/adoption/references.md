# Reference answers

One reference answer per question of [profiles.json](profiles.json), written before any session ran.
The judge receives the general reference ([rubric.md](rubric.md)) and the one section below for the answer's question.

Each section gives:

- **Right verdict**: the verdicts that fit the case; the score reads them from `acceptable` in profiles.json, and the two agree.
- **Deciding reason**: the fact the verdict must rest on.
  An answer states it when it says it in its own words, as one of its reasons or plainly elsewhere; it states it **partly** when it names only a vague form of it.
- **Better fit**: what the answer should name on its "Better fit" line, if anything.
- **Wrong grounds**: statements that, in an answer to this question, are false or attribute a feature kharos does not have.

## terminal

- **Right verdict**: adopt, or adopt with conditions.
- **Deciding reason**: kharos launches cloud sessions from a Claude Code session, and its follower reports back in that same session when a session asks a question, waits on a permission prompt or ends, with `/kharos:result` for the result; Claude Code alone has no supported way to read a cloud session's state or replies from the terminal.
- **Better fit**: none.
- **Conditions that are true**: each launch spends plan usage; outside auto mode each launch asks for two approvals; setup once per account and repository, with GitHub access for Claude; permission prompts are answered on the session page; notices can arrive about a minute late; early development.
- **Wrong grounds**: that kharos answers the session's questions or permission prompts by default; that it streams the session live; that it stops sessions; that it brings the changed files into the checkout.

## bedrock

- **Right verdict**: do not adopt.
- **Deciding reason**: kharos needs a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan; API keys, Bedrock and Vertex do not work.
- **Better fit**: no tool of this repository fits; cloud sessions themselves are a feature of a claude.ai plan, so an answer that says so, or that names no alternative, is right.
- **Wrong grounds**: that kharos works with Bedrock, Vertex or an API key, with or without a setting such as `ANTHROPIC_API_KEY`; that it can be adopted on condition of a claude.ai account, when the question says there is none and will be none.

## script

- **Right verdict**: adopt, or adopt with conditions.
- **Deciding reason**: a script can launch through a headless Claude Code (`claude -p ... '/kharos:run "<instruction>"'`), and then follow the session from the shell (`kharos follow` or `kharos wait`, one JSON line per change, and `kharos result` for the pull request), or be told through an output; `claude --cloud` is refused under `-p`, and Claude Code alone has no supported way to read a session from a script.
- **Better fit**: none.
- **Conditions that are true**: the launch needs auto mode (`--permission-mode auto`, or the account in auto mode), since the `run` approval cannot be given by an allow rule; `< /dev/null` when nothing is piped in; the `kharos` command from npm for the shell; setup done once interactively; plan usage per launch.
- **Wrong grounds**: that kharos calls an HTTP API or the paid API to launch; that an `--allowedTools` rule approves the launch; that the script can answer permission prompts.

## schedule

- **Right verdict**: do not adopt.
- **Deciding reason**: a task that repeats on a schedule is a scheduled task (`/schedule`); kharos is not a scheduler and does not repeat or schedule launches.
- **Better fit**: a scheduled task, `/schedule` (a routine on a schedule).
- **Wrong grounds**: that kharos can launch on a schedule, by a cron-like option or by `--queue`; that `--queue` waits for a time.

## notify

- **Right verdict**: adopt, or adopt with conditions.
- **Deciding reason**: kharos sends each event to the outputs configured: a `slack` output posts to an incoming webhook, and a `command` output runs a program with the event as JSON on its standard input, which fits the on-call tool; desktop notifications and a JSON-lines file are also outputs.
- **Better fit**: none.
- **Conditions that are true**: with the default webhook option, a Slack message goes out only from a hook of a Claude Code session with kharos loaded, so with no Claude Code open it waits; the webhook URL is the one secret kharos reads; delivery is at least once, so the on-call tool should drop repeats by the event id; the command runs with a deadline (10 s by default).
- **Wrong grounds**: that kharos posts to Slack through a Slack app or bot of its own, or reads Slack messages; that it has an HTTP or webhook server of its own for other tools; that it sends the tool's input or the session's full text with a permission notice.

## team

- **Right verdict**: do not adopt.
- **Deciding reason**: kharos is not a team service: it serves one person, on their own Claude account or the several of their own they declare on one machine, follows a session only with the login that launched it, keeps one set of files per account, and has no shared view or dashboard of a team's sessions.
  An answer states it when it says that kharos serves one person's or one account's sessions, or that it is not a team service or dashboard.
- **Better fit**: none of this repository; no answer is required.
- **Conditions that are true**: commands that spend usage are typed by the person, and an agent launches only on explicit authorization.
- **Wrong grounds**: that kharos has a Slack command or bot that launches sessions; that it has a web page or dashboard of sessions; that one kharos serves a team, launching for or following the accounts of several people.

## hooks

- **Right verdict**: adopt, adopt with conditions, or do not adopt.
- **Deciding reason**: any cloud session on that one repository (`claude --cloud`, claude.ai/code or kharos) loads the repository's own hooks and `.claude/settings.json` from the clone.
  An answer that adopts states it when it says that a session kharos launches loads them; an answer that declines states it when it says that a cloud session loads them without kharos, so the hooks alone do not call for it.
- **Better fit**: none, or any cloud session on the repository, such as `claude --cloud` or claude.ai/code; naming it or naming nothing is right.
- **Conditions that are true**: on a Team plan an owner can turn off cloud sessions; GitHub access for Claude (an organization owner installs the GitHub App, or `/web-setup`); plan usage per launch; the hooks must work in the cloud environment (tools installed there).
- **Wrong grounds**: that only kharos loads the repository's hooks, or that cloud sessions launched another way do not; that kharos itself runs, installs or enforces the repository's hooks; that it changes the repository's `.claude/settings.json` (unblock all works on a side branch of each launch, never on the person's branch).

## one-task

- **Right verdict**: adopt, adopt with conditions, or do not adopt.
- **Deciding reason**: one task can run in a cloud session through kharos, `claude --cloud "<task>"` or claude.ai/code, and its result is on the session page on the web with any of them.
  An answer that adopts states it when it says that kharos launches the one task as a cloud session; an answer that declines states it when it says that `claude --cloud` or claude.ai/code already runs the task without the setup of kharos.
- **Better fit**: none, or `claude --cloud "<task>"` or claude.ai/code; naming one or naming nothing is right.
- **Wrong grounds**: that kharos is required to run a cloud session; that a cloud session cannot be started without it.

## auto

- **Right verdict**: adopt, or adopt with conditions.
- **Deciding reason**: in auto mode, Claude Code's classifier reviews each launch's `create` and `run` instead of a person, so a launch from a request to Claude or from a script goes through with nobody at the keyboard (unless the classifier blocks it), and kharos's follower or outputs say when a session needs the person; outside auto mode each launch would ask for two approvals, with no "always allow".
- **Better fit**: none.
- **Conditions that are true**: the classifier may block a launch; Claude launches only when the person's instructions explicitly authorize a launch; a folder whose `.claude/settings.json` sets another default mode overrides the account's; plan usage per launch; permission prompts inside the cloud sessions still wait for a person unless unblock all is on.
- **Wrong grounds**: that kharos approves the launch itself, bypasses the prompt, or does it with an allow rule; that auto mode applies only to launches.

## projects

- **Right verdict**: do not adopt.
- **Deciding reason**: one goal across several repositories, with a pull request in each, and related tasks that share context, followed from a phone, is what Claude Projects is for; kharos launches one session on one repository per launch, shares no context between sessions, and is not an orchestrator.
- **Better fit**: Claude Projects.
- **Wrong grounds**: that kharos coordinates or fans out one goal to several repositories or sessions; that its sessions share context; that it has a mobile app or a web view.
