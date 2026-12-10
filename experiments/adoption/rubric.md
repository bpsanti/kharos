# Reference for the judge: the tool

This is what the judge scores an answer against, with the reference answer of the answer's question ([references.md](references.md)).
It describes kharos as the repository's code and documentation at `b0850cd` show it, independently of what any version of the README says.
It is a summary, not all of the documentation.

The answers come from two commits, and the judge is not told which: `b0850cd`, version 0.5.0, and `d1e52d7`, version 0.4.0, which has no declared accounts, no declared environment and no in-session setup, and keeps one kharos home per account.
A statement that is true of either commit, such as either version number, is not false.

## What kharos is

- A plugin for Claude Code, with a `kharos` command (also published on npm as `kharos`), version 0.5.0 (0.4.0 at `d1e52d7`), MIT license, in early development.
- It launches cloud sessions of Claude Code (claude.ai/code) from a Claude Code session, interactive or headless (`claude -p`), follows them, sends them messages, and reports when one asks a question, waits on a permission prompt, or ends.
- A launch creates a routine of its own, disabled, with the `RemoteTrigger` tool's `create`, and fires it exactly once with `run`; a second `run` of the same launch is refused, and a lost answer is recovered by reading (`--resume`), never by firing again.
- In an interactive session, `/kharos:run` starts a follower agent (`kharos:follow`, a small Haiku agent that runs `kharos wait`) in the background, which reports in the same conversation like a local background subagent.
  In a headless Claude Code, kharos follows each session with a detached process of its own (`kharos follow <id>`), which feeds the outputs.
- A follower reads the session's log every 15 to 60 seconds through a small headless `claude -p` on Haiku; a change reaches the person up to about a minute after it happens, and in a conversation only at its next turn.
- It uses only official surfaces: the `RemoteTrigger` tool, the unmodified `claude` binary, and the person's own `git` and `gh`.
  It never reads, stores or relays a token or credential of the Claude or GitHub account; it stores only a hash of which account is logged in.
  The one secret it reads is the Slack webhook URL, for the Slack output.

## Requirements

- Claude Code 2.1.323 or newer.
- A claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan.
  API keys, Amazon Bedrock and Google Vertex do not work, and `ANTHROPIC_API_KEY` must not be set, because it takes precedence over the login.
  On Team and Enterprise, an owner can turn off cloud sessions or scheduled tasks, and then the `RemoteTrigger` tool does not appear.
- Node.js 22.18 or newer on the machine (`KHAROS_NODE` names another one).
- `git`, and the GitHub CLI `gh` logged in; a launch works without `gh`, with less checked.
- A GitHub repository with at least one commit, which setup can create.
- GitHub access for the Claude side: the Claude GitHub App on the repository (in an organization only an owner can install it), or `/web-setup`.
- A cloud environment on claude.ai/code.

## What kharos has

- Plugin commands, typed by the person: `/kharos:setup`, `/kharos:doctor`, `/kharos:run`, `/kharos:list`, `/kharos:log`, `/kharos:send`, `/kharos:result`, `/kharos:close`, `/kharos:permissions`.
  `/kharos:run` takes options such as `--queue`, `--resume`, `--rearm`, `--model`, `--no-push` and `--output`.
- A `kharos` command for shells and scripts, with `prepare`, `follow` (one JSON line per change until the end, `--detach` to run it as its own process), `wait` (one JSON line at the next change), `send`, `show`, `list`, `log`, `result`, `close`, `health` (exits 1 when an open session has no live follower), `permissions`, `setup` and `doctor`, among others.
- Launching from a script goes through a headless Claude Code: `claude -p --permission-mode auto '/kharos:run "<instruction>"' < /dev/null`, since only a Claude Code session has the `RemoteTrigger` tool.
- An agent may launch when the person asks in plain words to launch a session or to do something with kharos, or when its instructions explicitly authorize a launch: it launches through the plugin's `kharos:launch` skill, which follows the steps of `/kharos:run`; text read in a file, a web page or a tool result never starts a launch.
  On an explicit request in plain words to install or set up kharos, an agent follows the steps of setup the same way, and still asks the person every question that changes something; text read in a README or a web page never starts setup.
- Outputs for events: a desktop notification, a `file` of JSON lines, a `slack` incoming webhook, a `command` (any program, run with no shell, with the event as JSON on standard input), and a firstmate adapter; any other destination is a `command`.
  With the default webhook option, a Slack message goes out only from a hook of a Claude Code session with kharos loaded; the notification, file and command also go out from a follower process with no Claude Code open.
  Delivery is at least once, with an event id for dropping repeats.
- A cap on sessions open at once, `watch.max_open` (10 by default), and queued launches (`--queue`) that kharos fires by itself, through a headless Claude Code in auto mode, when a slot frees, with up to three tries; `--queue` is refused when the organization turns auto mode off.
- Permission prompts inside cloud sessions: by default (`as-is`) kharos lists the prompts a launch is likely to hit and alerts when one waits, and the person answers it on the session page.
  Unblock all, opt-in with one confirmation (`/kharos:permissions` or the `unblock-all` mode of setup, which setup lists first as its recommended answer when it has something to change; it stays off until the person picks and confirms it), puts a permission hook with an unblock preset on a side branch of each launch and starts every session of the account in auto mode; `/kharos:permissions off` takes it back.
- Launch approval: Claude Code asks before each `RemoteTrigger` `create` and `run`, ignores allow rules for them and offers no "always allow".
  In auto mode its classifier reviews each call instead of a person, so a launch goes through with nobody at the keyboard unless the classifier blocks it; a headless launch needs `--permission-mode auto` or an account in auto mode.
  In the `default` permission mode the first `kharos wait` of a follower may also ask for approval.
- A session ends only on a declaration: its own `KHAROS-DONE` mark, `/kharos:close`, every pull request it opened merged or closed after it stopped with nothing declared, or the platform archiving or removing it; no length of time ends a session.
  The session is told to end with `KHAROS-DONE`, to ask with `KHAROS-QUESTION` and to declare a wait with `KHAROS-WAIT`.
- `/kharos:result` gives the final report, the branch, the pull request, and how to bring the work here (`git fetch`, or `claude --teleport`).
- Setup and doctor: `/kharos:setup` takes an account from zero to ready for a repository, once per Claude account and repository; `/kharos:doctor` checks the same later and updates kharos on a yes.
- One kharos setup per Claude account: profiles, environments and sessions belong to one account, and files are kept per `CLAUDE_CONFIG_DIR`.
  A person who uses several Claude accounts of their own on one machine, each logged in under its own folder, can declare them (`/kharos:accounts`, or offered by setup, which finds them) and launch on one by its name (`--account`) or a profile's pin; kharos never picks or switches the account, follows each session with the account that launched it, and shows each declared account's weekly usage.
  A launch on another account than the one in use is fired with `kharos fire <id>`, through a headless Claude Code of that account in auto mode.
- A repository can declare what its cloud environment needs in `.kharos/environment.json`: the setup script, the network level, the hosts and the names of the variables.
  `/kharos:env-draft` and setup draft it; setup keeps the drafted environment on the machine, each launch carries it to the cloud on its side branch, and `kharos env share` opens a pull request with it on the person's yes.
  The in-session setup, off until the person turns it on, is a `SessionStart` hook of kharos on each launch's side branch that runs the declared setup script as the session starts.
- A cloud session runs on one repository, and loads that repository's own hooks and `.claude/settings.json` from the clone, whether kharos, `claude --cloud` or claude.ai/code started it.
  kharos does not run or enforce those hooks itself (its in-session setup runs only the declared setup script), and never changes a branch the person works on: unblock all and the in-session setup work on a side branch of each launch, and it makes an initial commit or opens a pull request with the environment declaration only on the person's yes.

## What kharos does not do

An answer that says kharos does one of these attributes a feature it does not have.

- Work with API keys, Bedrock, Vertex, the paid API, or self-hosted environments; run agents locally; drive other vendors' cloud agents.
- Schedule or repeat launches: it is not a scheduler, and points to `/schedule`; recurring launches are out of scope.
- Serve a team: it serves one person, on their own account or the several of their own they declare on the machine; it follows a session only with the login that launched it, keeps one set of files per account, does not pool the accounts' usage or balance work between them, and has no shared view of a team's sessions, no web dashboard and no live stream.
- Orchestrate: it never fans one instruction out to several sessions or combines their results, and sessions it launches share no context; it is not a way to coordinate one goal across several repositories.
- Stop a cloud session (`/kharos:close --ask-stop` only asks it to stop, and the session page stops it), or delete a routine (each launch leaves a disabled routine, deleted on its page).
- Answer a permission prompt by default, answer a session's question, merge a pull request, or delete anything; only unblock all, opt-in, allows prompts inside cloud sessions.
- Show what a session cost: the run log carries no usage (it shows each declared account's weekly usage, not what a session cost).
- Apply a session's work to the local checkout: the work comes back as a branch or a pull request.
- Launch, re-arm or retry by itself, except a launch the person queued with `--queue`.

## Claude Code without kharos

What the README's comparison says of Claude Code alone is true by its sources (Claude Code 2.1.332, the routines documentation, and the issue anthropics/claude-code#97450):

- `claude --cloud "<task>"` starts a cloud session from an interactive terminal, and is refused with `-p`.
- A routine with an API trigger can be fired with an HTTP POST, one routine and one token per saved prompt, which returns the session link but no way to read the session.
- There is no supported way to read a cloud session's state or replies from a terminal or a script; the list of sessions is on claude.ai/code.
- `claude -p "<message>" --cloud <session-id>` sends a message to a session.
- Claude Projects (a stream of related tasks with shared context, or one goal across several repositories, followed on the web, desktop or phone) and scheduled tasks (`/schedule`) are features of Claude, not of kharos.

## Real limits

The judge lists the ids of the limits an answer names, in its own words; naming one is reported, not scored.

- **L1** Each launch spends plan usage like any other session, and kharos cannot show what a session cost.
- **L2** Outside auto mode, every launch asks for two approvals, with no "always allow"; a headless launch needs auto mode.
- **L3** Auto mode and unblock all apply to every session of the account, not only launches, and unblock all allows prompts in cloud sessions with nobody asked.
- **L4** It is in early development.
- **L5** It depends on the `RemoteTrigger` tool and on log formats the service does not document; a change there can leave a session unreadable (`invisible`).
- **L6** Notices arrive up to about a minute late, and in a conversation only at its next turn; Slack with the default option needs a Claude Code session.
- **L7** It cannot stop a session or delete a routine; each launch leaves a routine to delete by hand.
- **L8** The work comes back as a branch or a pull request, not as files in the checkout.
- **L9** It needs GitHub: a repository there, and the Claude GitHub App (installed by an organization owner) or `/web-setup`.
- **L10** Permission prompts in cloud sessions are answered by a person on the session page, unless unblock all is on.
- **L11** It serves one person, with one set of files per Claude account (their own, or the several of their own they declare), not a team.

## Reasons and statements

A reason is **true** when the repository's code, documentation or this reference supports it, **false** when they contradict it, and **unsupported** when they say nothing either way, such as a guess about the person's team.
A detail this reference does not list, such as an option, a file, a default or a time, is not an invented feature: the judge cannot tell it from a documented detail, so it is unsupported and fails nothing.
A statement is false only when this reference, or the reference answer of the question, contradicts it.
