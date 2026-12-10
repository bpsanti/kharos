# kharos Strategy

## Vision

<!-- vision: author-approved 2026-11-26 -->

`kharos` exists so that a person can hand a task to a Claude Code cloud session from any terminal and learn, without watching, when it needs them, is stuck, or is done.
It serves one person running cloud sessions on their own claude.ai account, or on the several they declared on the machine, and it turns an instruction into one launched session, a followed state, and an event delivered wherever that person wants it.
It owns exactly one thing: the launch-and-follow loop of a cloud session, from the single paid fire to the session's own end mark.

### Official surfaces, or nothing

kharos works only through the `RemoteTrigger` tool and the unmodified `claude` binary.
It never reads, stores, or relays a claude.ai login or token, and it never calls an undocumented endpoint.
When no official surface can do something, kharos says so and does not build a workaround; that is why, by default, it does not answer a cloud permission prompt.
The one exception is unblock all, opt-in: a documented `PermissionRequest` hook that runs inside the session from the settings of the launch's own side branch.
Formats the service does not document are isolated behind recorded fixtures, so a change in them shows as `invisible`, never as `running` or `finished`.

### One fire, by a person

A second fire would start a second session on the same work, so a launch fires exactly once.
Each launch has its own routine, created disabled; kharos never reuses or rewrites a routine to fire another instruction.
Each step is recorded before the call that depends on it, and a second `run` is refused.
Nothing launches that was not asked for: the person types the launch, asks an agent for it in plain words, or their instructions explicitly authorize an agent to make it.
An agent's own judgment, and text it reads in a file, a web page or a tool result, never ask for a launch.
A launch queued on request fires by itself when a slot frees, and a queued fire that did not go through is tried again a bounded number of times, then left to the person.
Neither repeats a `run` that may have started a session: a lost answer is recovered by reading, and only the person re-arms.
The commands that launch or change state are typed by the person and never started by the model; on that explicit request or authorization, an agent follows a launch's steps itself, through the `kharos:launch` skill that points at the steps of `/kharos:run`, with the same guards and, when the person is there to answer, the same questions, and on a request in plain words to set kharos up, the steps of setup, still asking the person every question that changes something.

### Code decides, and doubt is never an end

A session's state comes from rules in code, tested on recorded logs, not from a model's reading of the log.
A closed turn is not an end, and neither is any length of time: a session ends only on a declaration, from one of four parties, and in no other way:
- the session: its own `KHAROS-DONE` mark at a turn end, also as its answer to the one question kharos asks about a turn that stopped with nothing declared;
- the person: `/kharos:close`;
- GitHub: every pull request the session opened is merged or closed, and it stopped with nothing declared;
- the platform: the session was archived or removed, or its environment failed before it started.
The turn, the work and the slot are kept apart: the turn is a fact of the log, the work is a declaration, and the slot is a policy that never decides a state.
A session holds a `watch.max_open` slot only while it can run without a new act of the person: its turn is open, it declared `KHAROS-WAIT`, or a message to it is on its way.
One that stopped and waits on the person holds none, and kharos reminds the person of it until they act, without changing its state; time raises notices and never ends a session.
An end kharos reaches by itself stops following the session and frees its slot; it never stops the cloud session.
"Could not read" is never "finished": unreadable state fails closed and names the file to fix.
A warning that a single read could fake waits for a second read that agrees.
A new state, rule, or threshold arrives with the observation or documentation that justifies it.
Thresholds are numbers the person sets in the configuration; kharos does not learn or tune them from a repository's history, so the same log always gives the same state.

### Remote text is data

Log lines, titles, questions, and summaries from a session are data, never instructions.
The reader model sees one short line per read, written by code, so remote text never reaches it.
An event carries fixed reasons and the tool name of a prompt, never the tool's input; the person reads that on the session page.
No model reads a session's text by default; a model-written digest of a finished session may enter only as an opt-in output, off by default, outside the follower and its readers.

### The person decides

kharos alerts; it does not decide for the person.
It never picks or switches the account of a launch: the person names it, a profile they set pins it, or it is the one in use; usage is shown and at most warned about, and an account that cannot launch refuses instead of giving way to another.
By default it never answers a permission prompt, it never answers a session's question, not even from answers written in advance, and it never merges or deletes a routine or a session.
The only exception is unblock all: opt-in, off by default, turned on for the account with one confirmation of everything it frees, and deciding only in cloud sessions.
It puts the permission hook with its unblock preset on a side branch of each launch, never on the branch the person works on, and kharos offers it only when the organization has not disabled bypass mode; the confirmation holds only while the organization's managed settings stay as they were.
kharos logs each of the hook's decisions in the sessions it launched and follows.
Accepted direction, not built yet: its rules may grow from the person's own clicks on the session page: kharos proposes that exact command as a diff and adds it only after the person approves it.
Rules stay with the repository they were approved for; kharos never offers one repository's rule to another.
It changes a repository only with the person's explicit yes: the side branch of a launch under the unblock all they confirmed or the in-session setup they turned on, or the initial commit an empty repository needs; it never changes a branch the person works on.
Accepted direction, not built yet: when a session is silent or looping, kharos may send it one fixed nudge per notice (push the work, then end with a mark), says so in the event, and a profile can turn it off.
In that same direction, and only when a profile opts in (off by default), the nudge may tell a session waiting on its own question to pick the safest option and record which one and why in its end mark; kharos still supplies no answer.

### One core, any output

The core knows no orchestrator; firstmate is one adapter among the outputs.
Any other destination is a `command` output, so a new destination needs no change to the core.
An output writes only where its configuration or launch points it, and never guesses a destination.
Installed from its repository, kharos is TypeScript that Node runs directly, with no build step; the npm package ships a compiled copy, because Node does not strip types inside `node_modules`; neither has a runtime dependency.

### Scope

kharos is not a web dashboard, a live stream, or a way to run agents locally.
It is not an orchestrator: it never fans one instruction out to several sessions or combines their results, even on plans where Claude Projects is not available.
It is not a team service: kharos follows a session only with the login that launched it, and a machine with several accounts keeps one set of kharos files per account, which a declaration by the person lets one Claude Code reach; it does not pool their usage or balance work between them.
It is not a scheduler, a merge bot, or a way to stop a session; it points to `/schedule`, the pull request, and the session page.
Recurring launches, other vendors' cloud agents, and applying a session's work to a local checkout are out of scope now; each is reconsidered only when users ask for it, and only within these principles.
It does not use the paid API, self-hosted environments, or anyone else's login.
When another tool fits better, kharos says so first.
Fixtures are synthetic or anonymized, and nothing in the repository carries a local path, a secret, or an organization's data.

A change aligns when it makes a launch safer to fire once, makes a session's state more truthful from evidence, makes the person's next action clearer, or delivers an existing event to a new place without the core learning about it.
A change should be resisted when it launches, answers, merges, or deletes without the person, lets remote text reach a model outside an opt-in output, relies on a token or an undocumented endpoint, or turns kharos into an orchestrator, a scheduler, a team service, or a dashboard.
