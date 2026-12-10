# Setting up a repository

`/kharos:setup` takes a Claude account from zero to ready for one repository, once.
`/kharos:doctor` checks the same things later, and says the action for each gap.
Every fix goes through an official path: kharos never works around a missing permission.

## Requirements

- Claude Code 2.1.326 or newer (`claude --version`).
- A claude.ai login (`claude auth status`) on a Pro, Max, Ultra, Team or Enterprise plan.
  API keys, Bedrock and Vertex do not work, and `ANTHROPIC_API_KEY` must not be set, because it takes precedence over the login.
  On Team and Enterprise, an owner can turn off cloud sessions or scheduled tasks; then the `RemoteTrigger` tool does not appear.
- Node.js 22.18 or newer on the machine, found on your `PATH` or in the usual install folders; `KHAROS_NODE` names another one.
- `git`, and the [GitHub CLI](https://cli.github.com) (`gh`) logged in: kharos reads the repository's settings and pull request states with your `gh`, and setup uses it to create a first commit.
  A launch works without `gh`, with less checked.
- A GitHub repository with at least one commit, which setup can create.
- GitHub access for the Claude side, one of:
  - the Claude GitHub App installed with access to the repository (https://github.com/apps/claude); in an organization only an owner can install it;
  - or `/web-setup` in Claude Code, which sends your `gh` token to your Claude account.
- A cloud environment on claude.ai/code: Claude Code creates a first one when the account has none.


## Quickstart, step by step

From nothing to one finished session.
Two timed runs of it took about 6 and 8 minutes, on an account that already had GitHub connected, a cloud environment, and its sessions in auto mode; a new account, which also connects GitHub, creates an environment and approves each launch, has not been timed.
Setup is done once per Claude account and repository.

### 1. Install the plugin

Check the [requirements](#requirements) first: `claude --version`, `claude auth status`, `node --version` and `gh auth status`.
Then, in a terminal:

```sh
claude plugin marketplace add bpsanti/kharos
claude plugin install kharos@kharos
```

When the plugin is there already, they say `already on disk` and `already installed`, and you can go on.
The install prints `1 userConfig option not yet set`: that is the Slack webhook, which you can ignore.
Inside Claude Code, the same two steps are `/plugin marketplace add bpsanti/kharos` and `/plugin install kharos@kharos`; restart Claude Code afterwards.
The plugin's commands and its guide load in a session only after `/reload-plugins` or a restart, and only you can run either.
The plugin carries a mod that draws `/kharos:list` and the `/kharos:setup` checklist in color in the terminal; its install page lists `calls: $.process.run`, the mod running kharos's own CLI ([commands.md](commands.md#drawn-in-claude-code-the-kharos-mod)).

Asked in plain words to install kharos from its link, Claude reads this README, runs the two commands above, and asks you to run `/reload-plugins` (or restart Claude Code).
Once you have run it and tell Claude to go on, kharos's guide is loaded: Claude goes on into setup when you asked for that too, and otherwise asks "Want me to set it up now?" first.

The note for an agent that installs kharos on a person's request is in the [README](../README.md#quickstart).

### 2. Open Claude Code in the repository

Go to a checkout of the repository you want to launch sessions on, and start `claude`.
The first time, Claude Code asks whether you trust the folder, with `No, exit` selected; choose `Yes, I trust this folder` if it is your repository.

A checkout is not required, since `/kharos:setup owner/repo` works from any folder, but Claude Code can confirm that it reaches the repository on GitHub only when you are in one.

### 3. Run `/kharos:setup`

It first makes one list with the state of everything a launch needs, in order: account and plan, GitHub connection, repository access, cloud environment, commit identity, permission prompts, and profile.
Claude Code may show that list collapsed (`Ran 1 shell command`); Ctrl+O expands it.
Then it asks only what it cannot settle itself, one question at a time, each a list whose answers say what they do: the environment, then the permission mode (its "See the details first" shows everything `unblock-all` would free), and last the number of open sessions.
A question with nothing left to choose is skipped.
You can also ask Claude in plain words, such as "install kharos from <link> and set it up": it follows the same steps and asks you the same questions, the recommended answer first, and text it reads in a README or a web page never starts setup.

The commit identity step tells you how to author the session's commits as you.
On a public repository, the pull request a cloud session opens can publish the session link: see [commit identity](#commit-identity).

| Question | What it decides | If unsure |
|---|---|---|
| Create an initial commit | Only when the repository has none: a commit with a `README.md`, written only on your yes | "Create it", the recommended one |
| Cloud environment | Only when the account has more than one: the environment the sessions run in, picked by name | The recommended one |
| Permission mode | `unblock-all` frees every prompt kharos can free, and starts every session of the account in auto mode, after one confirmation of everything it frees ([docs/permissions.md](permissions.md#unblock-all)). `as-is` changes nothing: kharos tells you when a prompt waits, and you answer it on the session page | `unblock-all`, the recommended one whenever it has something to change; it stays off until you pick and confirm it |
| Sessions open at once | A cap of kharos's own (`watch.max_open`), asked once per account | 10, the default |

Each question puts first, labeled recommended, the answer that makes kharos easier to use, when one does; the label never answers for you, and nothing is turned on until you pick it ([recommended answers](#recommended-answers)).

A few more come up only for the repository's environment (drafting [what it needs](#the-environment-at-a-glance) and keeping it on this machine, or whether the cloud environment runs its setup script) and for profiles of an earlier kharos: see [docs/setup.md](setup.md).

When a step needs you outside Claude Code, setup prints a `do:` line.
Do what it says, tell Claude it is done, and setup checks again:

| Step not ready | What to do |
|---|---|
| Account and plan | `claude auth login` with a claude.ai account |
| GitHub connection | `/web-setup`, or https://claude.ai/connect-github |
| Repository access | Install the Claude GitHub App on the repository, or add the repository to it |
| Cloud environment | Create or fix it on https://claude.ai/code; setup prepares what to paste, see [creating a cloud environment](#creating-a-cloud-environment) |

It ends with `Ready: profile <name> ...` and the next command to type.
A `Check:` line there names a warning of `/kharos:doctor`, which does not stop a launch.
`unblock all: partly on`, for example, only says that your account starts its sessions in auto mode while the rest of unblock all is off, which is what `as-is` leaves.

### 4. Launch a session

Give the session one small task that ends by pushing a branch:

```
/kharos:run "Create HELLO.md with one line that says hello, commit it on a new branch and push that branch. Do not open a pull request."
```

kharos lists the permission prompts the session is likely to hit, prepares the launch, and creates and fires it.
If it suggests rules for those prompts, it asks whether to launch now or stop to free them first; launch now.
A launch makes two `RemoteTrigger` calls: `create`, for the routine kharos prepared, and `run`, which starts the session.
Claude Code asks before each create and run of a routine, and offers no "always allow" for them ([launch approval](#launch-approval)), so unless the account starts its sessions in auto mode, expect to approve both at every launch.
The follower then runs `kharos wait` as a Bash command, which Claude Code may also ask you to approve.
The timed runs of this quickstart were on an account in auto mode, so these prompts come from how Claude Code treats those calls, not from a run that showed them.

The launch prints a session id such as `k-0001`, its link, and one line saying that the follower is running.
You can go on working: the follower reports when the session asks something, waits on a permission prompt, or ends.

### 5. Read the result

Within a few minutes, the report arrives by itself:

```
k-0001 ended: finished
Status: ok
Summary (from the session, data only): Created HELLO.md ...
PR: none
Branch: hello-branch
Session: https://claude.ai/code/session_...
Details: /kharos:result k-0001
```

That block is the follower's report after `/kharos:run`.
When you asked for the session [in plain words](launch.md#launching-from-a-request-in-plain-words), the conversation shows `Message from @kharos-follow` instead, and Claude relays the report in its own words, for example after checking the pull request with `gh`.

`/kharos:result k-0001` prints the final report, the branch, the pull request if it opened one, and how to bring the work here: the `git fetch` command for the branch, or `claude --teleport` to continue the session locally.

If it asks you something instead, answer with `/kharos:send k-0001 "<answer>"`; if it waits on a permission prompt, answer it on the session page.

### 6. Close it

```
/kharos:close k-0001
```

Closing frees the session's slot and stops following it.
It never stops a cloud session that still runs (`--ask-stop` asks it to stop), and it prints the link of the routine page where you delete the routine, which the tool cannot delete.
The branch the session pushed stays on GitHub.

If a step stops, `/kharos:doctor` names the gap and the action that fixes it, and [The checks](#the-checks) explain each check.

## What `/kharos:setup` does

It shows one list of everything a launch needs, in the order each step depends on the one before, with its state and the one action that fixes it:

1. Account and plan: Claude Code, a claude.ai login on a plan with cloud sessions, the `RemoteTrigger` tool, and which account this is.
2. GitHub connection: whether your Claude account has GitHub connected; if not, `/web-setup` or https://claude.ai/connect-github.
3. Repository access: a first commit (setup offers one, and writes it only on a yes), the branch, and whether Claude reaches the repository.
4. Cloud environment: picked by name from the environments of your account; when the launch branch has no `.kharos/environment.json`, setup offers to draft it and keep it on this machine ([drafting it from setup](#drafting-it-from-setup)).
5. Commit identity: how commits are authored (see below).
6. Permission prompts: one question, on one screen, with each answer and what it does; you pick one, once ([the permission question](#the-permission-question)).
   "Unblock all" (`unblock-all`) comes first, as the recommended answer, whenever it has something to change of its own: it is the one that makes kharos easiest to use.
   The label changes only the order: unblock all stays opt-in and off until you pick it, and a profile with no answer still reads as `as-is`.
   "Keep prompts" (`as-is`) leaves the rules as they are: a cloud session waits at each permission prompt until you answer on its page, and kharos tells you when one waits.
   Unblock all frees every prompt kharos can free for the account with one confirmation: the unblock preset on a side branch of each launch, and the account's sessions in auto mode (see [permissions.md](permissions.md#unblock-all)).
   Picking it is that confirmation: when you pick it, setup turns all of it on itself, with no separate command for you to run.
   When unblock all has nothing it can turn on for the account, setup asks nothing and the profile records the mode (below).
7. Profile: written only when the steps above are settled, as the default profile when it is the first one.

### Recommended answers

Every question kharos asks is one AskUserQuestion question, alone in its call, single-select, drawn as a list with no preview: each answer shows its label with a description under it that says, in a sentence or two, what picking it does, all answers at once, and the pick answers it, with no tabs and no Submit step.
Where there is more to read (every part of unblock all, the files of an environment, a script), it sits behind an answer "See ... first", which is not an answer: it shows the whole text, then the same question comes again.
A setup script kharos drafted is the exception: it is new code that runs in every session, so it is shown whole before the question that saves or shares it, and the question says so.
A question about several items (profiles, accounts) offers all of them, none, or "Choose one by one", which asks about each in turn, one question at a time.
Each question, with its descriptions and its frame, fits a terminal of 100 columns by 30 rows, every row counted, and its own text with the descriptions takes at most 20 rows of 93 columns.

Each question setup asks puts first, labeled recommended, the answer that makes kharos easier to use, when one does.
The label changes only the order and the wording: it never answers for you, never skips a question, and turns nothing on; without your answer, or without the token a confirmation needs, setup stays at that question and writes nothing.
Every option keeps its whole explanation, what it does and what it costs.

| Question | Recommended answer | Why |
|---|---|---|
| Create an initial commit | "Create it" | a cloud session cannot start from an empty repository; only your explicit yes writes it |
| Cloud environment | the best fit for the repository, first | ranked by name and by the profiles of the repository; the three that fit best are offered by name, each with why it fits, then "A new environment", and another can be typed |
| Draft the environment declaration | "Draft it" | it lets setup and each launch know what the sessions need; nothing is saved before the next question, and nothing goes to the repository |
| Save the drafted environment on this machine | "Save" | each launch then carries it to the cloud on its side branch; only your pick of "Save" saves it |
| Whether the environment runs the setup script | the in-session setup, when it is offered | nothing to paste; yes and no say what the environment has, which only you know, so neither is recommended |
| Permission prompts | "Unblock all", whenever it has something to change of its own; otherwise "Keep prompts" | it frees every prompt kharos can free, and its description says what it leaves out here and why; it is still turned on only with its one confirmation. On a Pro or Max plan with no copy of the organization's settings it includes the statement below, which the plan settles. When it would change nothing without that statement on any other plan (an account in auto mode with no copy of the organization's settings), it is not offered, and "Keep prompts" is recommended |
| "No organization settings": unblock all with the statement "this account has no organization settings" | none, and always after the other answers | on a Team, Enterprise or Ultra plan, or one kharos cannot read, it is your statement, which kharos cannot check |
| "See the details first", "See the files first", "See the script first" and "See what it needs first" | none | it is not an answer: it shows the whole text, and the question comes again |
| Sessions open at once | 10, as before | no number is easier: a higher cap only spends more usage at once |
| Profiles of the shared files that are yours | none | only you know which ones you made |
| Other Claude accounts to declare | "Declare it", or "Declare all" for several; "Choose one by one" asks about each in turn | declaring lets kharos launch on it when you name it; only what you pick is declared, and only you know whether an account is yours to use |
| `/kharos:permissions off` | none | you asked to take unblock all back |

Once per account, it also asks how many cloud sessions may run at once (`watch.max_open`), alone, once every other step is settled and before the profile is written.
It offers 10 (the default), 5 or 20, each saying that a launch past it is refused, or waits in kharos's queue when made with `--queue` in auto mode, and any other number can be typed.
The cap is kharos's own: each running session spends plan usage like any other session, the service publishes no limit on concurrent cloud sessions, and it caps runs started by hand at 30 per routine and 100 per account per hour.
A session holds a slot while its turn is open, while it declared `KHAROS-WAIT`, or while a message to it is on its way; one stopped and waiting on you holds none, so answering several of them at once can run more than the cap for a while ([states.md](states.md#the-slot)).

It works on the first gap, checks again after you fix it, and asks only what it cannot settle itself.
Run again, it asks nothing it already knows.
It ends with a summary of at most six lines: ready or not, and the next action.

The environments and the GitHub check come from Claude Code itself.
Its bundled `/schedule` skill lists the account's cloud environments (with their names) when it loads, creates a first one when there is none, and says when Claude cannot reach the GitHub repository of the current folder.
`/kharos:setup` loads that skill only to read those lines, and passes them to `kharos setup --from-schedule`; it never shows you an `env_...` id.
Claude Code checks only the repository of the current folder, so for another repository the first launch is the access check (below), and the summary says so.

The permission mode is recorded in the profile, so setup does not ask it again.
When unblock all has nothing it can turn on for the account, setup does not ask the question: the profile records `unblock-all` only when all three parts of it are on, and `as-is` otherwise.
Step 6 then says the mode was set without a question, since there was nothing to choose, and why unblock all has nothing to turn on.
kharos never changes the repository's own files: unblock all and a saved environment work on a side branch of each launch, and a declaration reaches the repository only through the pull request that `kharos env share` opens after it showed you the files and you said yes.
A profile that an earlier kharos wrote with a mode that is gone (`standard`, `hook`, `standard+hook`, `auto-preflight` or `unblock`) still loads, and reads as `as-is`; the configuration switches that answer led to stay as they are.
`--permissions default` is accepted as `as-is`, and `auto-unblock` as `unblock-all`.

`kharos setup` takes `--repo`, `--profile`, `--revision`, `--from-schedule`, `--environment`, `--confirmed`, `--session-setup`, `--env-draft off` (no to the draft), `--permissions` (with `--unblock-expect <token>` for `unblock-all`, and `--no-org-settings` when that token is the one for the statement that the account has no organization settings), `--max-open`, `--adopt` and `--no-remote-tool`; `/kharos:setup` passes them for you.
The other fields of a profile (`model`, `allowed_tools`, `connectors`) are edited in the configuration file, and `/kharos:run` takes `--model` for one launch.
A profile's `deadline_min`, and `watch.unmarked_end_min` and `watch.quiet_end_min`, are no longer read: a configuration that sets them still loads, and `/kharos:doctor` says they are ignored.

### The permission question

The permission question is one AskUserQuestion question, single-select, drawn as a list with no preview: every answer shows its label with a description under it, all at once, and the pick answers it, with no tabs and no Submit step.
Its descriptions say the consequence of each answer in plain words, so you can compare them on one screen:

- "Unblock all": cloud sessions never stop at a permission prompt, since every prompt is allowed, for any tool, with nobody asked; and every Claude Code session of this account on this computer starts in auto mode, not only kharos launches.
  With a copy of the organization's settings it says how many of its ask rules unblock all answers, how many deny rules stay, and that kharos asks again when the organization changes its rules.
  When the organization rules out part of it, it says it does only part of it, and why.
  It ends with the undo, `/kharos:permissions off`.
- "Keep prompts": nothing changes.
- "No organization settings", only on a plan that does not settle it: see [below](#the-statement-of-no-organization-settings).
- "See the details first": not an answer. It shows every part of unblock all, where each stands, what it frees and what it writes (the diff of the account's settings included), then asks the same question again.

The question, with its descriptions and its frame, fits a terminal of 100 columns by 30 rows, every row counted, and its own text with the descriptions takes at most 20 rows of 93 columns.
The open sessions question, and every other, goes in a call of its own: a second question in the same call brings back the tabs and the Submit step.
`/kharos:permissions` asks the same question, and `/kharos:permissions off` asks "Turn unblock all off for this Claude account?" with "Yes, turn it off", "Keep it on" and "See the details first".
Each answer that turns something on or off runs the command with the token of that exact change, as before; the token never shows in the question.

### The statement of no organization settings

With no copy of the organization's settings on this machine, kharos cannot tell an account that has none from one whose settings Claude Code has not downloaded yet ([permissions.md](permissions.md#no-copy-of-the-organizations-settings)).
On a Pro or Max plan the plan settles it: Claude Code's server-managed settings exist only on Team and Enterprise plans.
So there "Unblock all" makes the statement that this account has no organization settings, says so as a fact about the plan ("Picking it also says no company manages this account, which matches its Max plan."), and runs the same command, with the same token, as the statement always did.
On a Team or Enterprise plan, on Ultra until it is known to be a plan of one person, and when kharos cannot read the plan, the statement stays an answer of its own, "No organization settings", after the others and never recommended, since it is your word and kharos cannot check it.
Either way a copy that appears later stops the preset until you confirm again.

## Commit identity

Cloud sessions push with the GitHub credential your Claude account has: the Claude GitHub App, or the `gh` token `/web-setup` sent.
Commits are authored as `Claude <noreply@anthropic.com>` unless the environment sets `GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_NAME` and `GIT_COMMITTER_EMAIL`.
To author them as you, open the environment selector on https://claude.ai/code, the settings of the environment, and add one `NAME=value` line for each under Environment variables, with an email of your GitHub account (or its noreply address).
kharos cannot read those variables, so it says this instead of checking it.

The body of a pull request a cloud session opens can end with a `Generated by Claude Code` link that contains the link of the session, so on a public repository it publishes the session link.
You can edit the pull request body to remove the link; GitHub keeps the earlier text in the body's edit history until you delete that revision there.

## Launch approval

Each launch asks for your approval before its routine is created and run.
Claude Code's `RemoteTrigger` tool asks on every create and run of a routine, ignores an allow rule for the whole tool on those calls (`--allowedTools RemoteTrigger` included), and offers no "always allow", so kharos cannot make that approval durable.
In auto mode, Claude Code's classifier reviews each such call instead of a person ([permission modes](https://code.claude.com/docs/en/permission-modes)).
In a kharos test, a headless `/kharos:run` in auto mode had both the create and the run approved by the classifier, and the session started; the classifier decides each call, so a launch it blocks stops there and says why.

So there are two ways past the prompt, and kharos never bypasses it:

- For the whole account: unblock all (`/kharos:permissions`, or the `unblock-all` mode in `/kharos:setup`) starts this Claude account's sessions in auto mode, with the diff of its user settings (`permissions.defaultMode: "auto"` in `CLAUDE_CONFIG_DIR/settings.json`, `~/.claude/settings.json` by default), together with the rest of what it frees, and writes it only after your one confirmation.
  Then launches need no approval prompt and headless ones need nothing extra; the side effect is that every session of that account starts in auto mode, not only launches.
  A folder whose `.claude/settings.json` or `.claude/settings.local.json` sets another `permissions.defaultMode` overrides the account's, so launches from that folder ask again.
  `/kharos:permissions off` takes back what unblock all turned on, back to the mode the file had; that part is left out when the organization turns auto mode off (`permissions.disableAutoMode`).
  Auto mode set any other way (by hand, or by an earlier setup) stays until you take `permissions.defaultMode` out of that file.
- For one launch: `claude -p --permission-mode auto`.

`/kharos:doctor` says which applies to the account in use.

## One setup per Claude account

Profiles, environments and sessions belong to one Claude account.
With a `CLAUDE_CONFIG_DIR` other than `~/.claude`, kharos keeps that account's files under `accounts/<folder>-<hash>/` of its configuration and state folders; the default account keeps the folders kharos always used.
The first `/kharos:setup` on such an account moves its profiles (the ones it wrote, or launched with) and its sessions out of the files every account shared before, and asks once about any profile whose account it cannot tell.
Until then, a launch, the permission preflight and `/kharos:doctor` on that account name the shared files that hold its profiles and say that `/kharos:setup` moves them, instead of reporting no configuration.
While a follower reads an open session of the account from the shared files (a kharos from before accounts had files of their own, say), setup moves nothing and says which sessions; it moves them once they end or that follower stops, so no follower loses the session it reads.
Each profile also records a hash of the account that wrote it, so a launch or `/kharos:doctor` on another account says so plainly instead of firing at an environment that account cannot use.

## Several accounts on one machine

Claude Code keeps several accounts signed in by giving each a configuration folder of its own ([authentication](https://code.claude.com/docs/en/authentication)).
kharos can use them from one Claude Code, once you declare them.
With none declared, everything goes to the account in use, as before.

If you use more than one Claude account on the machine, each logged in under its own `CLAUDE_CONFIG_DIR`, give each a short name once, then name one at a launch:

```
/kharos:accounts add work ~/.claude-work
/kharos:run --account work "<instruction>"
```

`/kharos:setup` also finds the Claude Code folders of your home directory, asks each who is logged in, and offers to declare the accounts it finds, each labeled recommended, under names you confirm; only the ones you pick are declared (`/kharos:accounts detect`).
A profile can also pin an account (`/kharos:accounts pin work`), and in plain words you name it ("launch it on my work account").
**kharos never picks the account and never switches it**: it shows each one's weekly usage in `/kharos:list` and before a launch, and near the limit it only warns.
A session stays on the account that launched it, and with no account declared everything goes to the one in use ([docs/setup.md](#several-accounts-on-one-machine)).

### Declaring them

Each account must already be logged in under its own folder; `add` checks that, and stores only the name and the folder:

```sh
CLAUDE_CONFIG_DIR=~/.claude-work claude auth login
kharos accounts add work ~/.claude-work
kharos accounts add personal ~/.claude
```

`/kharos:accounts` does the same inside Claude Code; alone, it shows the accounts with their usage.
A name has up to 24 lowercase letters, digits and hyphens, and starts with a letter.
`~/.claude` is the default account, the one Claude Code uses with `CLAUDE_CONFIG_DIR` unset.
Declare only accounts that are yours to use for this work: kharos sees a folder and a login, and cannot tell whose account it is.
`kharos accounts remove <name>` takes one out, once its open sessions are closed; its folder, its login and its kharos files stay.

Then run `/kharos:setup` once on each account, in a Claude Code of that account, since profiles and environments belong to one account.

### Finding them

At its end, `/kharos:setup` looks for the accounts of the machine and offers to declare the new ones; `kharos accounts detect` (or `/kharos:accounts detect`) shows the same list on its own.

1. It looks only at the direct children of your home directory, never deeper, and keeps those that hold Claude Code's configuration (`.claude.json`; for `~/.claude`, also `~/.claude.json` beside it), whatever their name: `~/work-claude` counts, and an empty `~/.claude-old` does not.
   It never runs `claude` in any other folder, because `claude auth status` creates a configuration in the folder it is asked about.
2. It asks each of those folders who is logged in, with `claude auth status` under that folder's `CLAUDE_CONFIG_DIR`, and shows the email, the organization and the plan; `~/.claude` is asked with `CLAUDE_CONFIG_DIR` unset, as above.
   A folder whose `claude auth status` gives no answer (no JSON saying whether it is logged in, or an exit status other than 0 or 1) is shown as could not be checked, and is not declared.
   The login comes only from that answer: kharos reads no token, no credential file, no keychain and no login out of `.claude.json`.
3. Folders logged into the same account, the same organization and the same email, are one entry; the same email in another organization, or another email in the same organization, is another account.
4. Each new account gets a suggested name: the organization's name, or for a personal account the part of the email before `@`, made to fit the name rules and to differ from every declared name.
5. A folder whose answer says it is not logged in is shown as logged out, and one logged in with an API key or a cloud provider as not a claude.ai account; neither is declared.
6. An account that is declared already, under any of its folders, is shown as declared and not offered again.
7. While a declared folder cannot be checked (its `claude auth status` gives no answer, or it no longer holds a configuration), nothing new is offered, since an account that looks new may be that one; the output says which and how to check it, or `kharos accounts remove <name>`. A declared folder that answers that it is logged out holds nothing back.

Nothing is written until you confirm: for one new account setup asks "Declare it" (recommended) or "Don't declare it"; for several, "Declare all" (recommended), "Declare none" or "Choose one by one", which asks about each in turn, and a name or folder can be changed by typing `<name>=<folder>` in Other.
The answer that declares says what declaring does (kharos can launch on it when you name it, and never picks an account for you) and costs (each launch on it spends that account's plan usage), and the question says only you know whether it is yours to use; setup then runs `kharos accounts detect --declare` with one `<name>=<folder>` argument per account, only those; the output prints them shell-quoted, so a folder name with spaces, commas or shell characters works as it is.
`/kharos:setup`, `/kharos:accounts` and their short forms pre-approve only the listing (`kharos accounts` and `kharos accounts detect`): outside auto mode, Claude Code also asks for your permission before it declares, removes or pins an account.
Each folder named must be one the detection found logged into a new claude.ai account; a name or a folder that is declared already refuses the whole list, so a declaration is never replaced.
An account logged in under no folder of your home directory, or a folder elsewhere, is not found: declare it with its folder, `kharos accounts add <name> <folder>`, which works as before.

### Which account a launch goes to

1. The one you name: `--account <name>` on `/kharos:run` (or `kharos prepare`), or its name in a request in plain words.
2. Otherwise the one the profile pins: `kharos accounts pin <name> --profile <profile>` (`unpin` takes it off; it is the `launch_account` field of the profile).
3. Otherwise the account in use.

kharos never picks the account, and never switches it by itself, not even near the limit.
A named or pinned account that is not declared, is not logged in or has no profile for the repository refuses the launch; it never goes to another account instead.
On another account, the launch uses that account's own profile for the same repository.

`RemoteTrigger` acts with the login of the Claude Code that calls it, so a launch for another account than the one in use is fired with `kharos fire <id>`: a headless Claude Code of that account, in auto mode, creates the routine and runs it, once, and Claude Code's classifier there reviews each call.
Outside auto mode, Claude Code asks you to approve that one command, in place of the two `RemoteTrigger` calls.
An organization that turns auto mode off on that account refuses such a launch; make it from a Claude Code of that account.

### Usage

`/kharos:list`, `/kharos:accounts` and the launch show how much of its week each declared account has used.
It comes from `claude -p "/usage"` run on each account, which spends no tokens; a number is kept for 5 minutes.
An account with no login, or an answer kharos does not recognize, shows `unknown` with the reason, never a number.
From 85% of the week kharos adds a warning line.
The usage decides nothing.

### Sessions stay on their account

A session records the account that launched it, and `follow`, `send`, `log`, `result` and `close` use that account from any Claude Code of the machine.
Its id carries the account's name (`k-work-0007`), so one id names one session on the whole machine.
Sessions from before you declared accounts keep their short id; when two accounts have the same one, the account in use comes first, and `work/k-0007` names the other.
If the folder was logged in with another account since, kharos refuses to send through it, and the session shows as `invisible`.
At every turn end, a session of any declared account that no follower reads gets a follower process of its own account.

### CLAUDE_CONFIG_DIR set explicitly

When `CLAUDE_CONFIG_DIR` is set, each launch and `/kharos:doctor` say which folder's account it means.
Set to `~/.claude` itself it is not the same as unset: on macOS Claude Code then looks for another login, so unset it to use the default account.

`KHAROS_HOME` keeps the files of every account in one folder, where accounts cannot be told apart, so declared accounts are not used while it is set.

## Creating a cloud environment

A cloud environment holds the network access level, the setup script, the environment variables and the network secrets of your cloud sessions ([cloud environments](https://code.claude.com/docs/en/cloud-environments)).
No CLI or API creates or edits one: you create it in the environment selector on https://claude.ai/code, once per account.
`/kharos:setup` prepares what to put in it:

| Field | What kharos gives you |
|---|---|
| Setup script | `tools/cloud/bootstrap.sh` of the repository on the profile's branch, verbatim, with any `# snapshot:` line it carries; when the repository has none, a minimal script that installs nothing. It is copied to the clipboard when a clipboard tool exists (`pbcopy`, `wl-copy`, `xclip`, `xsel`, `clip`), and printed in full |
| Environment variables | the names the repository's files expect, with what they say each is for. Never a value: you type the values on the page |
| Network access | the level the repository's documents name (`Network access: Full`); otherwise Limited with "Allow package managers", where a new environment starts |

kharos reads these files with your own `gh`: the setup script, the scripts and Markdown documents it names by repository path, `.env.example` and `.env.sample` at the root, and the `*.env.example` files those documents name.
Variable names come from table rows that start with a name in backticks, sentences about environment variables, the example files, and variables the scripts read and never set.
What follows `=` is never kept.

Before creating one, look in the list `/kharos:setup` shows for an environment that already serves the repository: on Team and Enterprise, an owner can share one with the organization.

When you pick "a new environment", `/kharos:setup` runs `kharos env-guide --repo owner/name --copy --open`, which opens the page and puts the script on the clipboard.
Once you created it, say so: setup lists your environments again, and you pick the new one by name.
When the repository ships `tools/cloud/bootstrap.sh`, setup asks once whether the picked environment runs it, and records your answer (`--confirmed`).

All of the above is for a repository that declares nothing.
One that has `.kharos/environment.json` says what it needs there, and kharos reads that file instead of guessing from its documents.

## The environment at a glance

A repository can say what its cloud environment needs in `.kharos/environment.json`: the setup script, the network level, the hosts and the names of the variables, never a value.
`/kharos:env-draft` drafts that file and the script from the repository's build files, CI and dev scripts, for you to review and commit.
When the launch branch has none, `/kharos:setup` offers to draft both, shows a summary, and on one yes after that keeps them on this machine, not in the repository ([docs/setup.md](#drafting-it-from-setup)).
Each launch then carries them to the cloud on its side branch, from the first launch, with no pull request to wait for, and a `.kharos/environment.json` on the launch branch wins over them ([docs/setup.md](#the-environment-kept-on-this-machine)).
To share them with your team, `kharos env share <owner/repo>` shows the files and, on your yes, opens a pull request with them ([docs/setup.md](#sharing-it-with-the-team)).
With a declaration, saved or on the branch, `/kharos:setup` says exactly what is left to you.

The ideal path is an environment on https://claude.ai/code whose setup script is the declared one, as `kharos env-guide --profile <name> --copy` gives it.
The platform caches what that script writes, so later sessions do not run it again ([the tip](#the-in-session-setup)).
Network access other than Limited and the values of variables exist only there, so those stay yours to set ([docs/setup.md](#declaring-what-the-environment-needs)).

The shortcut is the in-session setup, which your yes to save an environment in `/kharos:setup` turns on in the repository's profiles, and which setup offers for a declaration on the branch: a hook on each launch's side branch runs the script as the session starts, so nothing is pasted and a first launch works on the "Default" environment.
It lets you start with no manual step when the project fits Limited network and needs no variables.
Its cost is that the script runs at every session start, without the platform's cache.
When that gets slow, paste the script once as above: the hook finds that the environment ran that same script and does nothing.

| | Environment on claude.ai/code | In-session setup |
|---|---|---|
| Where it lives | the setup script of the environment, pasted once per account | a `SessionStart` hook on each launch's side branch |
| Cache | the platform caches what the script writes, and later sessions do not run it again | none: the script runs at every session start |
| Network | any level, with the hosts under "Allowed domains" | Limited, as on the "Default" environment |
| Variables | their values are set there | none of their own: the session is told which required ones are not set |

## Declaring what the environment needs

`.kharos/environment.json`, on the branch a profile launches from:

```json
{
  "setup_script": "tools/cloud/bootstrap.sh",
  "network": { "access": "limited", "hosts": ["cdn.playwright.dev"] },
  "variables": [
    { "name": "QUEUE_TOKEN", "required": true, "purpose": "the queue the session reads" },
    { "name": "MODEL_REGION", "required": false, "purpose": "another region than the default" }
  ]
}
```

| Field | Meaning | Without it |
|---|---|---|
| `setup_script` | the path of the Bash setup script in the repository; `null` for none | no script |
| `network.access` | `none`, `limited` or `full`, the levels of the environment's settings | `limited`, where a new environment starts |
| `network.hosts` | the hosts to add under "Allowed domains": the ones the setup and the session reach beyond what Limited allows by default, with `*.` for subdomains | none |
| `variables` | each with a `name`, whether it is `required` (true unless it says false), and a `purpose` | none |

The file holds names, never values.
kharos refuses one with any other field, or with a purpose that looks like it holds a value, and says what to fix without quoting it ([schema](../schema/environment.schema.json)).
`kharos env-check` checks the file and the script in a checkout, before you commit them: it runs nothing of the script (`bash -n` only parses it).

`/kharos:setup`, `/kharos:doctor` and `kharos env-guide` read the file from the branch with your `gh`, or the environment saved on this machine when the branch has none, and say what is still manual.
No CLI or API sets these, so they are always yours to do on https://claude.ai/code, once per account:

- a network level other than Limited, and the hosts under "Allowed domains";
- the values of the variables.

Setup asks once whether the picked environment has them, and the doctor warns again when what the file asks for changes (not when a text in it does).
A file that cannot be used is a warning: setup and the launch go on without it, and `kharos env-guide` refuses to guess.

`/kharos:env-draft`, typed in a checkout, drafts the file and the script.
It reads the build files, toolchain pins, services, CI and dev scripts, and answers with what it found (with the file behind each fact), what it drafted, what it could not determine, and what stays manual.
It never commits, launches or runs the script: you review both files and commit them yourself.

### Drafting it from setup

When the branch a profile launches from has no `.kharos/environment.json`, `/kharos:setup` offers to draft it and keep it on this machine, so one command does what `/kharos:env-draft`, a review, a commit and a second setup did.
It offers this for a launch branch whose name has only letters, digits, `_`, `.`, `-` and `/`, which its commands pass as one word; for any other name, `/kharos:env-draft` in a checkout drafts the files.
Nothing goes to the repository, so your GitHub login does not need to push to it.
It asks two questions, and no more:

1. Whether to draft it (the offer), with "Draft it" first, as the recommended answer, then "Don't draft it". On yes, kharos copies that branch with your `gh` (`gh repo clone owner/repo`, one commit, no history) into a folder of its own for that repository and branch, under `~/.local/state/kharos/drafts/` by default, and the env-draft reading, the same instructions `/kharos:env-draft` follows, drafts the declaration there, with a setup script when the repository has none.
   Your checkout, its index, its branches and its stash are never touched, and nothing is run: `kharos env-check` only parses the script.
2. Whether to keep it on this machine: one question, with "Save" first, as the recommended answer, then "Don't save", then "See the files first".
   Its own text is the question, the summary of the environment (the network level and its hosts, the names of the variables, and the script, by path, number of lines and where it comes from; a long list is cut and says how many it leaves out), and a fixed line that says what each session of the repository does as it starts: it runs the script, or it cannot here and why, or there is no script.
   "Save" says where it is kept and what each launch then does; "See the files first" shows the declaration and the script whole, with what the reading could not determine, then asks again.
   The question fits a terminal of 100 columns by 30 rows.
   The repository's own script is only summarized until you pick "See the files first".
   A script kharos drafted, which the repository does not have, is new code that runs in every session, so it is shown whole, with the declaration, in the message right before the question, and the question says it is new code kharos drafted; when the reading changed the repository's own script, that one stays as it is, and the drafted version goes to `.kharos/setup.sh` (or `.kharos/setup-2.sh` and on, the first the repository does not have), which the declaration then names, so a launch never writes over a file of the repository.
   Only a pick of "Save" is a yes: Other, a note, a change you ask for, a dismissed question, or an answer the question gave by itself when it timed out is not one, and a change is made, shown again and asked again.
   A drafted script keeps its executable bit; a declared setup script that is a link, not a regular file, gets no question until it is made one.
   On that one yes, kharos saves the environment on this machine ([below](#the-environment-kept-on-this-machine)), turns the in-session setup on in the profiles of the repository, and deletes the copy.

Each yes is a token: setup prints it with the question, and `kharos env-draft prepare` and `kharos env-draft save` refuse to act without the one that matches.
The second token is a digest of what the question summarized: the declaration, and the script, by the SHA-256 of the repository's own or as kharos drafted it, with its mode, so a file changed after you saw it saves nothing until it is shown again.
A no at either question (`--env-draft off`) leaves setup exactly as without the offer; so does a branch that has a declaration already, or a tag.
Like `/kharos:env-draft`, the reading never opens a file that holds values, and writes names of variables only.

A pull request an earlier kharos opened from setup, or one `kharos env share` opened, still counts while it is open: setup offers no new draft, and says when launches use it.
Closed without merging, or merged while the launch branch still has no declaration, it no longer counts.
When `gh` cannot read its state, it counts as open, setup and `/kharos:doctor` say it could not be checked, and kharos opens no second pull request.

### The environment kept on this machine

The saved environment is a file of kharos's configuration folder, next to the profiles and the declared accounts: `~/.config/kharos/environments/<owner>/<name>.json`, one per repository, the same for every account (`environments/` under `KHAROS_HOME` when it is set).
It holds the declaration as you saw it, and the setup script: the repository's own by its path and SHA-256, read from the launch branch at each launch, or the one kharos drafted, whole, since the repository does not have it.
kharos checks the file at each launch: it must still be a valid record with a valid declaration, and a script kharos drafted must still have the SHA-256 it was saved with; otherwise it is not used, and `/kharos:doctor` says so.

Your yes also turns the [in-session setup](#the-in-session-setup) on in the profiles of the repository, since it said each session runs the script: `kharos env-draft save` records `"session_setup": true` in this account's profiles of it, and setup records it in the profile it writes next, once per account and profile, so a later `--session-setup off`, or `"session_setup": false` in a profile, stands.
When kharos cannot tell which Claude account is logged in, the yes changes no profile, and the question says only that setup turns it on for the profile it writes next.
At each launch of a profile with the in-session setup on, from a branch with no `.kharos/environment.json`, kharos puts the saved declaration, and the script it drafted, in the commit of the launch's side branch `kharos/<id>`, with the in-session setup hook, and the session starts there: the same side branch, and the same commit, that unblock all uses, so the branch you launch from never changes.
A script of the repository is not written again: the branch has it.
A script kharos drafted is not written over a file the launch branch has at that path now: the launch goes on without the in-session setup, and the launch line, `/kharos:setup`, `kharos env-guide` and `/kharos:doctor` say to delete the saved environment (`kharos env delete <owner/repo>`) and draft it again.
`/kharos:list` marks such a session `(local environment)`, and the launch's `environment setup:` line says so.

| On the launch branch | What the launch uses | What kharos says |
|---|---|---|
| a `.kharos/environment.json` | the branch's, and its script runs in the session with `session_setup` on in the profile, as before | `/kharos:doctor` says the saved one is ignored, and offers to delete it (`kharos env delete <owner/repo>`) |
| none, and a saved environment | the saved one, on the side branch, for a profile with `session_setup` on (your yes records it) | `/kharos:list` marks the session `(local environment)` |
| none, and a saved environment whose repository script changed since you saved it | the saved one, with the script as it is now | the launch and `/kharos:doctor` say it changed, and offer `kharos env review <owner/repo> --revision <branch>`, which asks "Keep it", "Don't keep it" or "See the script first" and, on "Keep it", records that version |
| none, and nothing saved | nothing, as before | setup offers to draft it |

It works from the first launch, with no pull request to wait for.
The side branch is made with your GitHub login: when it cannot push to the repository, the sessions do not run the script, and setup prepares it to paste into the environment instead (`kharos env-guide` reads the saved environment too).
Another machine does not have it, as with profiles and accounts, until someone shares it.
`kharos env` lists the saved environments, `kharos env show <owner/repo>` prints one, and `kharos env delete <owner/repo>` deletes it.

### Sharing it with the team

Sharing is a separate step, only when you want it: `kharos env share <owner/repo>`, or a request in plain words to Claude, which runs it and asks you its question.
It asks whether to open a pull request with the files, the declaration and a script kharos drafted (a script of the repository is on the branch already): "Open it" first, as the recommended answer, then "Don't open it", then "See the files first", which shows them whole and asks again.
A script kharos drafted is new code, so it is shown whole before the question, which says so.
On that one yes, with its token, kharos makes a new branch `kharos/environment-<id>`, one commit on top of the launch branch with those files only, through GitHub's Git data API with your `gh`, and opens a pull request from it into the launch branch: the one your profiles of the repository launch from when they agree, otherwise the default branch, or the one `--revision` names.
It never commits on or pushes to your current branch, the default branch or the launch branch, and never overwrites a branch that exists: when a branch of an earlier pull request has that name, the new one is `kharos/environment-<id>-2`, and so on.
It shares nothing when the branch has a declaration already, when a repository script the saved environment names is not on it, or when a file is at the path of a script kharos drafted.
Yes also turns the in-session setup on for your profiles of the repository that have no answer of their own, so their sessions keep running the script once the declaration is on the branch.
When kharos cannot tell which Claude account is logged in, it turns it on in no profile, and the question does not say it does.
Until the pull request is merged, launches keep carrying the saved environment; once it is, the branch's declaration wins, and `/kharos:doctor` offers to delete the saved one.
While it is open, or its state cannot be read, a second share opens nothing.

## The in-session setup

The setup script of an environment runs before Claude Code and is cached, but only a person can paste it.
For a repository that declares one, `/kharos:setup` offers another way, off by default and turned on for the profile by your answer (`--session-setup on`, the `session_setup` field of the profile): each session runs the script by itself, with nothing pasted.
The yes that saves an environment on this machine turns it on too, in the profiles of that repository, once per account and profile ([above](#the-environment-kept-on-this-machine)); a later answer stands.
A repository that needs only Limited network and no variable then launches on the "Default" environment with no manual step.

At each launch kharos writes a `SessionStart` hook to the launch's side branch `kharos/<id>`, with the SHA-256 the declared script has on the branch, and the session starts there; with a saved environment, the same commit holds its declaration and the script kharos drafted.
It is the same side branch, and the same commit, that unblock all uses; the branch you launch from never changes, the session is told to keep that commit out of its pull request, and `/kharos:close` deletes the branch.
In the cloud machine, the hook:

- runs nothing when the environment ran that same script: `kharos env-guide` adds one line to the script you paste, which leaves an empty file named after the script's SHA-256 under `/var/tmp` when it ends well, and the platform keeps that file with its cached copy of the disk;
- otherwise runs the script with Bash from the root of the clone, once per session: a resume or a compaction of the same session runs it again only when the machine is another one;
- runs only the script kharos read at launch, so one the session changed later is never run;
- stops it after 12 minutes;
- tells the session, in its context, that the script ran or failed (its output stays in a file of that machine), and which required variables are not set, by name; the session is asked to say so in its final report when something is missing.

| Trade-off | |
|---|---|
| Time | the script runs at every session start, without the platform's cache. Paste it once with `kharos env-guide --copy` when that gets slow: the hook then finds its stamp and runs nothing (see the tip below) |
| What it can do | it runs with no person asked and sees the variables of the environment, like any hook of the repository; turn it on for a repository whose scripts you trust |
| Other hooks | Claude Code runs the hooks of one event at the same time, so a `SessionStart` hook of the repository does not wait for it |
| Services | a service the script starts stays up in that session, but not in one that comes from the platform's cache: start it from a `SessionStart` hook of the repository |

Tip, for faster session starts: paste the same script into the environment as well.
Setup's last message repeats it word for word, since Claude Code may fold the output of a command.
In the summary that ends `/kharos:setup`, and in `/kharos:doctor` while the in-session setup is on, kharos says so, with the script's path and these steps:

1. `kharos env-guide --profile <name> --copy` copies the script with one line more, the stamp line above.
2. On https://claude.ai/code, open the environment selector, then the settings of the environment (or create it there).
3. Paste it under Setup script, and save.

The platform caches what a setup script writes when it ends within about five minutes, and starts later sessions from that copy without running it ([Environment caching](https://code.claude.com/docs/en/cloud-environments#environment-caching)); the stamp is a file it writes, so it is in that copy, and the hook then runs nothing.
The hook skips only when the stamp has the SHA-256 of the exact script on the launch branch: paste the copy `env-guide` gives, not the file itself, which leaves no stamp; a script that sets its own `EXIT` trap, or is not a shell script, leaves none either, and runs again in each session.
It is a tip, not a step: nothing waits on it, setup asks nothing more, kharos never pastes it, and it is not shown once you confirmed in setup that the environment runs that same script.

It is not available when the organization allows only managed hooks, or when your GitHub login cannot push to the repository.
A launch it cannot set up (no `gh`, no declaration on that branch and none saved, a side branch that could not be made) goes on without it, and its `environment setup:` line says why.
`/kharos:setup` with `--session-setup off`, or `"session_setup": false` in the profile, turns it off: nothing is then read or written for it, and the launch prints no such line.

## What kharos knows about an environment

Environments belong to one account, and nothing shows what one holds: the list `/schedule` gives has names, ids and kinds, never the setup script or the variables.
An environment is known to fit a repository when you confirmed it (`--confirmed`, kept by account, repository and revision in `setups.json` of the state folder, with a digest of the setup script and of what `.kharos/environment.json` leaves to you; when the script was absent or could not be read then, any script the repository ships later counts as changed) or when one of your routines used it on that repository.

## The checks

Lines marked `info` show only with `--verbose`, so every warning is something you can act on.
The last line says whether a launch is ready, and when Claude's access to a repository is not confirmed yet.

| Check | Fails when | Fix |
|---|---|---|
| `claude` | Claude Code is missing or older than 2.1.326 | `claude update` |
| `login` | not logged in, logged in with an API key or a cloud provider, or `ANTHROPIC_API_KEY` is set | `claude auth login` with a claude.ai account; unset `ANTHROPIC_API_KEY` |
| `plan` | the subscription is not Pro, Max, Ultra, Team or Enterprise (warning) | change the plan |
| `remote tool` | the session has no `RemoteTrigger` tool | update Claude Code; on Team or Enterprise, an owner allows cloud sessions and scheduled tasks |
| `config` | no file, or the file cannot be read, is not valid JSON, or has a wrong field | no file: `/kharos:setup`; otherwise fix or move the file the message names, then run `/kharos:setup` |
| `repos`, `environments`, `setups`, `registry` | a kharos state file exists but cannot be read, is not valid JSON, or has the wrong shape | repair or move the file the message names |
| `account folder` | `CLAUDE_CONFIG_DIR` is set explicitly (warning): which account this Claude Code and its launches use | keep it, or unset it; see [Several accounts](#claude_config_dir-set-explicitly) |
| `account <name>` | a declared account's folder has no claude.ai login (warning) | log in there, or `kharos accounts remove <name>` |
| `profile <name>` | the profile pins an account that is not declared | `kharos accounts add`, or `kharos accounts unpin --profile <name>` |
| `repo` | the repository has no commit (fail), or this machine's git cannot read it (warning only: the cloud does not use local credentials) | an initial commit, which setup offers |
| `revision` | the branch or tag of the profile does not exist | set `revision` to an existing branch |
| `claude access` | the service answered `repo_access_denied` | see below |
| `environment` | warning, when the environment was not confirmed for the repository and either the repository ships `tools/cloud/bootstrap.sh` while the environment was only picked by name or used on other repositories, or the account has routines, none use it, and it was not picked by name; or when the setup script changed on the profile's revision since you confirmed ("the setup script changed on <revision>; paste it again"). With no routine yet, information only | `/kharos:setup`, which picks it by name and asks about the setup script; for a changed script, `kharos env-guide --profile <name> --copy`, paste it into the environment, and confirm it with `/kharos:setup` |
| `environment needs` | what `.kharos/environment.json` declares and what of it is still manual; a warning when you have not confirmed that the environment has the manual part (or it changed since), when the file cannot be used, or when it declares a script that is not on the branch | set it on https://claude.ai/code and confirm it with `/kharos:setup`; a broken file or a missing script is fixed on the branch |
| `in-session setup` | `session_setup` is on, but the branch declares no script and none is saved, or the organization allows only managed hooks (warning); with an open pull request of the declaration, it names it. While it runs a declared script, the tip to paste that script into the environment too (information), unless you confirmed the environment runs that same script | merge that pull request, or draft one (`/kharos:setup` keeps it on this machine, `/kharos:env-draft` in a checkout), paste the script instead, or turn it off |
| `local environment` | the environment saved on this machine for the repository: in use (ok); ignored because the launch branch has its own declaration (warning); the repository's script it names changed since you saved it (warning); a profile whose in-session setup is not on yet, a file that cannot be used, or a login that cannot push the side branch (warning) | delete the ignored one (`kharos env delete <owner/repo>`, which the doctor offers); review the script (`kharos env review <owner/repo> --revision <branch>`, which the doctor offers); turn the in-session setup on with `/kharos:setup` (with `--session-setup on` once your yes was recorded for that profile); draft it again with `/kharos:setup` |
| `account files` | profiles or sessions of this account still sit in the files every account shared (warning) | `/kharos:setup` once on this account |
| `profile <name>` | the profile was set up on another Claude account (information, or a failure when named with `--profile`) | `/kharos:setup` on this account |
| `commits` | (information) how cloud commits are authored | see [Commit identity](#commit-identity) |
| `launch approval` | whether this account starts its sessions in auto mode, so launches need no approval prompt; a warning when the settings ask for auto mode and the organization turns it off | `/kharos:permissions`; `/kharos:permissions off` takes back the auto mode unblock all set; see [Launch approval](#launch-approval) |
| `permissions` | the repository's `.claude/settings.json` on the launch branch has `ask` rules, no narrow allow rule for Bash, broad allow rules that auto mode drops, or `defaultMode` `bypassPermissions` or `dontAsk`, which cloud sessions ignore (warning: a session would likely stop at a prompt nobody sees; information only when the profile leaves the rules as they are, or your GitHub login cannot change the repository's settings) | change `.claude/settings.json` on the launch branch, or let unblock all answer the prompts at each launch (`/kharos:permissions`); see [permissions.md](permissions.md) |
| `managed policy` | (information) the local copy of the organization's managed settings: how many ask and deny rules, and whether bypass mode is disabled; with no copy, that there is none, or that you stated this account has no organization settings | with no copy, see [No copy of the organization's settings](permissions.md#no-copy-of-the-organizations-settings) |
| `managed ask rules` | organization ask rules that would stop the profile's cloud sessions at a prompt, which no repository rule outranks (warning) | ask the organization's administrator to narrow them, or let unblock all answer them (`/kharos:permissions`) when the organization has not disabled bypass mode; see [permissions.md](permissions.md) |
| `managed hooks only` | the managed settings set `allowManagedHooksOnly`, so no repository hook runs and the permission hook never answers a prompt (warning) | ask the organization's administrator to narrow the rules instead |
| `unblock all` | one line for everything unblock all frees: on (warning), partly on with what is missing and why (warning), or off | `/kharos:permissions` turns on the rest, unless every part available here is on already; `/kharos:permissions off` takes back what unblock all turned on |
| `permission hook` | `permission_hook` is on (warning); per profile, what the branch's hook answers (broad rules marked), prefix rules it ignores because they allow any command and no one confirmed them, a missing or changed script or rules file, a hook on the branch while the setting is off, or mirrored organization ask rules while the organization disables bypass mode (warning) | `/kharos:permissions off` when unblock all turned it on, otherwise `permission_hook: false` in the configuration; a hook on the branch itself is changed or removed in its files there |
| `config` | the configuration still sets `deadline_min`, `watch.unmarked_end_min` or `watch.quiet_end_min`, which kharos no longer reads (warning) | remove them from the file |
| `limits` | (information) running sessions against `watch.max_open`, and fires in the last hour | wait, or close finished sessions |

## Claude's access to the repository

A cloud session clones the repository on the Claude side, with the Claude GitHub App or with a GitHub token sent by `/web-setup`; your local git credentials are not used.
kharos cannot see that access with your machine's tools; `/kharos:setup` reads it from Claude Code for the repository of the current folder, and records it.
For any other repository, the service checks it when a routine is created, before any session exists, and answers `HTTP 403` with `repo_access_denied` when it is missing.
kharos creates every routine disabled, so that check is free: a refused launch starts nothing and spends nothing.
The first launch in a repository is then also its access check, and `/kharos:doctor` remembers the answer.

When the answer is `repo_access_denied`, the fix is one of:

1. Install the Claude GitHub App with access to the repository: https://github.com/apps/claude/installations/new.
   If the app is installed on the account already, add the repository to it: https://github.com/settings/installations for a personal account, or `https://github.com/organizations/<org>/settings/installations` for an organization.
   In an organization, only an owner can install the app or change its repositories; other members can send a request from the same page.
2. Or run `/web-setup` in Claude Code, which sends your `gh` token to your Claude account; the cloud then reaches what `gh` reaches.

Then launch again.

## An empty repository

A cloud session cannot start from a repository with no commit.
`/kharos:setup` offers to create one (`README.md`, through `gh api`), and only does it when you say yes.
You can also push a first commit yourself.
