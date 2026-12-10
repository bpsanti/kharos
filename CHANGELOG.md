# Changelog

## Unreleased

## 0.7.3

Released 2026-12-10.
This release adds a section to the README on what kharos runs and sends, and removes an unused field from the plugin manifest; nothing in how kharos runs changed.

### Upgrading from 0.7.2

There is nothing to do beyond the update itself: after updating the plugin, `/reload-plugins` (or a restart of Claude Code) loads it.
Update a `kharos` command installed from npm with `npm install -g kharos@latest`.

### Changes

- The README has a section, "What it runs and sends": what each hook does and the one call it approves, what the mod draws, the programs kharos starts and why, and what goes over the network and where.
- The plugin manifest no longer has a `network` field.
  It listed the hosts kharos reaches, but Claude Code does not read it, so it suggested a restriction that does not exist; the README section now says where kharos connects.

## 0.7.2

Released 2026-12-10.
This release changes the description of kharos and the main sentence of the README to "Send work to Claude Code in the cloud, and never lose track of it."; nothing in how kharos runs changed.

### Upgrading from 0.7.1

There is nothing to do beyond the update itself: after updating the plugin, `/reload-plugins` (or a restart of Claude Code) loads it.
Update a `kharos` command installed from npm with `npm install -g kharos@latest`.

### Changes

- The description of the npm package, of the plugin and of the marketplace entry is now "Send work to Claude Code in the cloud, and never lose track of it."
- The marketplace's own description says the same.
- The line under the tagline in the README is now the same sentence.

## 0.7.1

Released 2026-12-10.
This release updates the README and the short description shown on npm; nothing in how kharos runs changed.

### Upgrading from 0.7.0

There is nothing to do beyond the update itself: after updating the plugin, `/reload-plugins` (or a restart of Claude Code) loads it, and followers and a queue dispatcher started by 0.7.0 move to it by themselves.
Update a `kharos` command installed from npm with `npm install -g kharos@latest`.

### Changes

- The description of the npm package is now "Launch Claude Code cloud sessions in parallel, and hear back when one needs you or is done."
- The kharos repository declares its own cloud environment in `.kharos/environment.json`, with the setup script `tools/cloud/bootstrap.sh`, so a contributor who can push to it can run the no-mistakes pipeline inside a Claude Code cloud session ([CONTRIBUTING.md](CONTRIBUTING.md#validating-in-a-cloud-session)).
- The README no longer says kharos is in early development.
- The README links to a 60 s video about kharos.

## 0.7.0

Released 2026-12-10.
You can now ask Claude in plain words to launch a cloud session, such as "fix the failing test using kharos", and the new `kharos:launch` skill starts it.
From this version on, the `kharos` command from npm hands over to the installed plugin, and running followers and the queue dispatcher hand over to a newer installed kharos by themselves.
A flag that takes a value is now refused when its value is missing.

### Upgrading from 0.6.1

After updating the plugin, `/reload-plugins` (or a restart of Claude Code) is enough.
This corrects the 0.6.1 upgrade note, which asks you to restart every open Claude Code session.

- Followers and a queue dispatcher already running from 0.6.1 or older cannot hand over: a follower keeps its version until its session ends, and the dispatcher until it has no launch left to fire.
  From 0.6.1 that is safe and nothing is lost, because 0.6.1 and 0.7.0 share the lock of [#82](https://github.com/bpsanti/kharos/pull/82).
- Those started by 0.7.0 or newer hand over to later updates by themselves.
- An update straight from 0.6.0 still needs a restart for that lock.
- Update a `kharos` command installed from npm once with `npm install -g kharos@latest`: one from 0.6.1 or older does not hand over to the plugin.

### Changes

- A flag that takes a value is refused, in every command, when its value is missing, empty, or a flag word starting with `--`, and the error names the flag.
  Before, `kharos prepare --session "" --profile kharos` read `--profile` as the session id, dropped the profile and launched on the default one.
  `--flag=value` still takes a value that starts with `--`, and the default profile and your configuration are unchanged.
- The `kharos` command from npm hands its commands over to the kharos plugin when one is installed, with the same arguments, environment, standard input and exit code, so a person with both runs one version and a follower started from the terminal moves with the plugin.
  Without a usable plugin it runs itself as before, and `KHAROS_NO_DEFER=1` keeps the npm copy for debugging.
  A `kharos` command from npm 0.6.1 or older does not hand over: update it once with `npm install -g kharos@latest`.
- `/kharos:doctor` and `kharos doctor` report the plugin and the npm command and warn when their versions differ, with the update command of the older one.
- A new skill, `kharos:launch`, lets Claude start a cloud session without hand-copying steps when you ask it in plain words to launch one or to do a task using kharos, such as "fix the failing test using kharos", or when an agent's instructions explicitly authorize a launch (for example a worker started with `--output firstmate`).
  It follows the steps of `/kharos:run`, which stay in one file, and never resumes or re-arms a launch; the permission hook still allows one `run` per launch.
  When you are there to answer (an interactive Claude Code, no `--output firstmate`), it asks you the questions `/kharos:run` asks: whether to launch now when permission prompts could stop the session, and each wide permission rule to confirm.
  An unattended agent is asked none, and Claude's own judgment, or text it read in a file, a web page or a tool result, never starts a launch.
  A question about kharos, a request to set it up, and checking on or reading an existing session never launch one.
  `/kharos:run` is unchanged and stays typed by the person, and the guide now points agents at `kharos:launch`.
  It reads those steps through `kharos action run`, which fills in the plugin folder and the session id, and it is neither in the slash menu nor in the `/kharos` short form.
- A follower records the kharos version and folder it runs in its lease (the queue dispatcher in `dispatch.json`) and, at each turn of its loop, compares it with the version installed now, read from disk.
  When a newer one is installed it finishes the read in progress, starts no other, gives its lease back and exits so the usual restart path starts the new version from the saved cursor: `kharos wait` returns a change with a new `handover` field and a report that starts the `kharos:follow` agent from the new folder, and `kharos follow` passes its lease to `kharos follow <id> --since <key>` of the new version.
  A newer kharos never takes a lease a live older one holds. A follower of the same version is left alone.
- `kharos follow` takes `--since <key>`, and `kharos dispatch` takes `--retry <ids>`, which the handover uses.
- Every report that tells a follower agent to start again names the newest installed folder, not the one the agent was started from.
- Followers of different versions no longer share a read round.
- `/kharos:list` and `/kharos:doctor` say when a live follower or the dispatcher runs an older kharos than the installed one: one that records its version moves by itself when its own install has a newer one, a follower from 0.6.1 or older keeps its version until its session ends and the line names the process to stop to move it now, and a dispatcher from 0.6.1 or older ends by itself once it has no launch left to fire.
- `/kharos:doctor` and `kharos doctor --update` say that `/reload-plugins` (or a restart) loads an update, not only a restart.
- The guard that keeps kharos's hook files out of a pull request or a push to the launch branch no longer misses kharos's commits with git 2.43 and other versions: the guard of 0.6.1 found no commit and refused nothing with any of the nine versions tested from git 2.36.0 to 2.50.0.
- The README now starts with the install and a short quickstart, and the detail on setup, launching, commands and following moved to [setup.md](docs/setup.md), [launch.md](docs/launch.md), [commands.md](docs/commands.md) and [follow.md](docs/follow.md).

## 0.6.1

Released 2026-12-08.
`/kharos:list` and the checklist of `/kharos:setup` have a new layout, drawn in your theme's colors in the terminal, and every question kharos asks fits one screen.
It also fixes how permission rules reach a side branch and a race between kharos processes, and warns when a pull request carries kharos hook files.

### Upgrading from 0.6.0

Claude Code 2.1.326 or newer is now required (was 2.1.323).
Update the plugin with `claude plugin marketplace update kharos` and `claude plugin update kharos@kharos`, then restart every open Claude Code session: one still running the older kharos does not share the new lock.
Update a `kharos` command installed from npm with `npm install -g kharos@0.6.1`.

### Changes

- The README and [follow.md](docs/follow.md#what-following-costs) now say roughly what following sessions costs per hour, the shared reader plus each extra session, in tokens of your plan and at API prices ([#61](https://github.com/bpsanti/kharos/issues/61)).
- In the terminal, `/kharos:list` answers at once, with no turn of the model, and draws the list in your theme's colors, the way the launch video shows it: the yellow `▎` bar along the sessions waiting on you, ids in bold, the age, the turn, the last event, the link and the footer dimmed, and a title that does not fit cut with `…`; on a narrow terminal the last event, then the turn, then the age give way before the title.
  A mod that ships inside the plugin draws it, and installs with it; the model gets the list as data, so it can act on it when you ask next.
  In VS Code, in `claude -p`, with mods turned off (`disableAllHooks`, an organization's `allowManagedModsOnly`) or when the mod fails, the skill shows kharos's text as before ([commands.md](docs/commands.md#drawn-in-claude-code-the-kharos-mod)).
- The checklist of `/kharos:setup` is drawn in the same colors right under its command, with the bar along the step that waits on you and every word kept, and the model no longer repeats it in a code block.
- The plugin and `kharos doctor` need Claude Code 2.1.326 or newer (was 2.1.323), the first version that lets the mod answer `/kharos:list` with a text shown only to you, not read by the model; its install page now lists what the mod hooks and calls, `$.process.run` among them, which runs only kharos's own CLI.
- `kharos list --json` carries the notice of a newer release as a field and the text `kharos list` prints, which the mod shows where an app draws no list (a phone beside the terminal), and `kharos setup --last --json` prints the checklist the last setup printed, for the mod.
- CI runs `npm run validate` on every pull request, on both Node versions of the `check` job, with a pinned `@anthropic-ai/claude-code` and no login or secret, so a pull request fails on what it rejects in the plugin manifest or a skill's frontmatter.
- kharos now warns when a pull request carries its hook files ([#68](https://github.com/bpsanti/kharos/issues/68)).
  Wherever it sees a pull request (the follower when a session reports one, `/kharos:result`, closing a session once its pull requests ended, and `/kharos:doctor`), it reads the pull request's files with `gh pr view <url> --json files` and warns when `.claude/hooks/kharos-*.mjs`, `.claude/kharos-permissions.json`, `.claude/kharos-setup.json`, or a `.claude/settings.json` whose diff adds the kharos hook entry is in it, naming the files and saying to remove them before merging (or, for a merged pull request, from the branch it was merged into).
  The follower raises a new `session.pr_hook_files` event (`needs_you`), once per pull request, and again when a read after a refused diff finds a different set of files.
  It only warns: nothing is blocked or closed, and the guard and the expiry of #65 are unchanged.
  See [docs/permissions.md](docs/permissions.md#keeping-the-side-commit-out-of-pull-requests).
- Every question kharos asks is now one question on one screen, the way the permission question already was: one AskUserQuestion question alone in its call, drawn as a list with no tabs, no previews and no pages, each answer saying what it does in a sentence or two, and the whole text only behind a "See ... first" answer, which answers nothing and asks again.
  Each fits a terminal of 100 columns by 30 rows, and the tokens, the guards and what each answer runs are unchanged.
- Saving the drafted environment in `/kharos:setup` asks "Save", "Don't save" or "See the files first", with the summary of the environment and what each session runs in the question, instead of the tabs "Files 1", "Files 2", "Environment" and "Submit" with pages of the files.
  A setup script kharos drafted is new code that runs in every session, so it is still shown whole before the question, now as a message rather than pages, and the question says it is new code kharos drafted; the repository's own script is shown only on "See the files first".
  A script too long for the pages no longer needs a typed answer first.
- `kharos env share` asks "Open it", "Don't open it" or "See the files first", and `kharos env review` (offered by `/kharos:doctor`) asks "Keep it", "Don't keep it" or "See the script first", instead of paging the files.
- Whether the environment runs the setup script is one list: "In-session setup" (when offered), "Yes" and "No", with what each does and costs in its description; a list of what to set by hand too long for the screen is behind "See what it needs first". "Read all of it first" is gone.
- The questions of the initial commit ("Create it", "Stop here"), the environment draft ("Draft it", "Don't draft it"), the cloud environment (the three that fit best, each with why, then "A new environment"; another can be typed), and the open sessions cap (10, 5, 20, each saying a launch past it is refused, or waits in the queue with `--queue` in auto mode) say what each answer does.
  The open sessions question is always asked alone, once the other steps are settled, instead of in the same call as another question.
- Declaring accounts and adopting shared profiles are one question each, single-select: one account is "Declare it" or "Don't declare it"; several are "Declare all", "Declare none" or "Choose one by one", which asks about each in turn, one question at a time (the same for profiles, with no answer recommended). Before, they were multiSelect questions, up to four in one call.
- `/kharos:doctor` asks its update and delete questions, and `/kharos:run` its preflight question, one at a time, each answer with what it does.
- The wide rules `/kharos:run` asks you to confirm once are asked the same way: one question per rule, each alone in its call, drawn as a list that fits a terminal of 100 columns by 30 rows, with "Keep it for review" and "Confirm it" saying what each does and neither recommended.
  Several rules are asked one after the other, each answer recorded before the next question, instead of one call with a question per rule and its tabs and Submit step.
  The tokens, the per-rule record and the skipped question under unblock all are unchanged.
- `/kharos:list` has a new layout that fits a terminal of 100 columns: the columns are as wide as their widest value, a long title goes on under its own column, and a `▎` bar marks the sessions waiting on you.
  The question a waiting session asks shows on a line of its own under it, cut to that line and stripped of control characters and escape codes, as text from the session; `/kharos:result <id>` shows it whole.
  The rest are under `working (N)` instead of `others:`, and sessions that ended under `ended (N)`.
  The slots and the followers are one line, such as `slots 2 of 10 in use · followers 3 of 3 live`; under it come only what is wrong or waiting (a follower that stopped, the queue, sessions over the cap, events not delivered), and the heartbeat of each healthy follower is no longer listed.
  No line goes past the width at 80 columns or wider, in a pipe and in Claude Code: when long ids (such as `k-<account>-0001`) or long states would leave a title under 40 columns, every title goes on the line under its row, with the question and the link.
  Ages and last events from two hours on are whole hours (`14 h`), and an ended session leaves out a last event that only says its age again.
  With accounts declared, each account's line wraps within the width, and a blank line parts it from its sessions.
- The checklist of `/kharos:setup` and the checks of `/kharos:doctor` keep their states in one column and wrap each text under its own start, whole; the `▎` bar marks the setup step that waits on you and a doctor check that stops a launch.
- `kharos list`, `kharos setup` and `kharos doctor` color their text when it goes to a terminal (the bar and the waiting group in yellow, states in green or red, links and the footer dimmed), and never when `NO_COLOR` is set or the text goes to a pipe, a file or Claude Code.
- `kharos list --json` and `kharos setup ... --json` print the list and the checklist as data.
- The skills of `/kharos:list`, `/kharos:setup` and `/kharos:doctor` ask the model to show these outputs in a code block, exactly as printed, never re-wrapped.
- `kharos show`, what `/kharos:run` prints after a launch, wraps each line at 98 columns under its own text, keeps the id and the state on its first line, and on a terminal draws the id in bold, the state in its color and the link dimmed.
  A label wider than a third of the line, such as that of the session's last message, goes on a line of its own with the text under it, and a run of characters from the session longer than the line (a pasted `KHAROS-DONE` block) is cut across lines rather than run past it.
  The end report the follower prints wraps its long lines the same way, with no color: it reaches the follower agent inside the JSON of `kharos wait`.
  Neither says anything new.
- Text from a cloud session, wherever kharos shows it, loses its escape codes as well as its control characters, and is cut by characters, never in the middle of one.
- The other outputs a person sees were checked against the look of the launch videos:
  - `/kharos:list`, the `/kharos:setup` checklist and `/kharos:doctor`: the new layout above.
  - `kharos show` and the follower's end report: wrapped at 98 columns, as above.
  - `kharos result` stays as it is: it carries long text from the session that must stay whole.
  - `kharos accounts` and `kharos env` stay as they are: short lists, with no state column and no waiting group.
  - The launch lines of `kharos prepare` stay as they are: they are instructions the model acts on.
- Automatic preflight no longer applies a rule wider than one command on its own ([#60](https://github.com/bpsanti/kharos/issues/60)).
  A prefix rule such as `Bash(find:*)` allows the program with any arguments, and most programs take an argument that runs another command or writes any file, so it amounted to allowing any command.
  On its own, automatic preflight now applies only commands the repository runs, written out in full, and prefix rules for a short list of programs that only read and print (`cat`, `head`, `tail`, `wc`, `ls`, `pwd`, `grep`).
  Every other prefix rule, and every pattern with a `*` learned from the repository's files, is a wide rule: it is applied only once you confirm it, and otherwise listed as `review, never applied on its own`, with why.
- Wide rules are confirmed once per repository: while automatic preflight is on, `/kharos:run` asks about each wide rule you have not answered (at most 4 per launch), with a warning that it allows any command it covers.
  A confirmed rule is applied at every later launch of that repository and marked `confirmed` in the rules file of the side branch; a declined one stays for review and is not asked again.
  A headless launch, or one whose output goes to firstmate, asks nothing and never confirms.
  With unblock all on and confirmed, nothing is asked either: the unblock preset the launch adds answers every prompt, and the preflight says so under `wide rules not asked`.
  `kharos permissions rules` lists your answers, and `kharos permissions rules revoke <rule> --repo owner/name` forgets one.
- A prefix rule of that short list learned from an earlier session is applied only when the log shows the call ran after its prompt; a prompt nobody answered, a refusal or a failed call no longer teaches a rule for the next launch.
- The permission hook script is now version 6: it ignores a prefix rule off that short list unless its rules file lists it under `confirmed` or says `"broad": true`, so a rules file an older kharos wrote stops allowing such calls, and `/kharos:doctor` lists the rules it ignores.
  With the unblock preset the hook still allows every prompt, so unblock all works as before.
- The commit of a launch's side branch `kharos/<id>` can no longer act for long, or reach a pull request unnoticed in the session ([#59](https://github.com/bpsanti/kharos/issues/59)).
  Its permission rules now name the launch and expire three days after it: past that, or in a rules file with no expiry, the hook makes no decision, even in a cloud session and with the unblock preset, so a copy merged into a branch by mistake stops acting by itself.
  The hook cannot tell which session it runs in, so it relies on the expiry alone.
  See [docs/permissions.md](docs/permissions.md#keeping-the-side-commit-out-of-pull-requests).
- Every side branch also gets a guard, `.claude/hooks/kharos-guard.mjs`, a `PreToolUse` hook of cloud sessions that refuses a pull request (`gh pr create`, `gh api` posting to pulls, `hub pull-request`, a GitHub connector tool that creates one) whose head still carries that commit, and a `git push` into the launch branch that does, with the two commands that take it out.
  A push of the session's own branch goes through, so its work in progress is saved and the hooks stay in its working tree until the end.
- A launch's rules are its own: it takes nothing from the rules file the launch branch already carries, neither the unblock preset, mirrored or broad rules nor narrow ones, so a launch whose confirmation lapsed starts with its narrow rules alone, as it says, even from a branch that has the preset, and a lapsed rule of the branch never acts again with a new expiry.
  The preflight suggests a rule the branch's hook allows all the same, since the side branch writes its own rules over the branch's.
- When the launch branch itself carries the permission hook's files, the launch says so plainly (which launch they were written for, and what they do there) instead of "the suggested rules are on the branch already", and still writes its own rules to a side branch while that hook answers prompts there; when it has lapsed and the launch has no rule of its own, the session starts on the launch branch as before, and the lapsed rules get no new expiry.
  `/kharos:doctor` says until when a branch's hook rules act or that they expired, warns about rules written for a launch, and with the unblock preset no longer also says that every other prompt is denied.
- Two kharos processes no longer both write the registry or a state file at once.
  The lock kharos takes around those writes now records its owner, and a process releases only a lock it still owns.
  When two processes find the same stale lock (one left behind by a process that died), only one of them takes it over.
  A session still running hooks from an older kharos does not lock out this one, since the two use different lock paths, so restart open sessions after updating.

## 0.6.0

The environment `/kharos:setup` drafts is now kept on this machine and shared on request with `kharos env share`, the permission question is one list on one screen, and "Unblock all" frees cloud sessions on Pro and Max plans.
Setup also reads the environment list of the current Claude Code.

- `/kharos:setup` reads the environment lines of the current Claude Code, `- id: env_..., kind: anthropic_cloud, name: "Default"`, as well as the older `- Default (id: env_..., kind: anthropic_cloud)`; before, it stopped at step 4 saying Claude Code listed no environment for your account.
- When Claude installs kharos from its link, it now stops after the install and asks you to run `/reload-plugins` (or restart Claude Code), then goes on once you tell it you did. The README, which Claude reads before it installs, says so, since kharos's guide loads only with the plugin; before, Claude could go on by reading the plugin's files from its cache, with a prompt to read outside the folder.
- The questions of `/kharos:setup` and `/kharos:permissions` fit a terminal of 100 columns by 30 rows with no "N lines hidden" (the budget was 100 by 36). Pages of the drafted files and of what unblock all frees hold 12 rows, each question's own text is shorter, the previews of unblock all and of the in-session setup are shorter (the pages keep the whole text), and a line longer than a whole page goes on in the next one. Long repository, branch and folder names fit too. Drafted files that take more than 12 pages (a script of about 90 lines or more) come whole in a message first, as before.
- The environment `/kharos:setup` drafts is kept on this machine, in `~/.config/kharos/environments/`, instead of going to the repository through a pull request. One question saves it, with a summary of the environment (network, hosts, the names of the variables, the script's path and lines) and what each session will run; it fits a terminal of 100 by 30. A script kharos drafted is still shown whole before the yes, and when the reading changed the repository's own script, the drafted version goes to `.kharos/setup.sh` instead, so a launch never writes over a file of the repository; the repository's own is only summarized, with "Show the script whole first", and its SHA-256 is part of the yes.
- The yes that saves it turns the in-session setup on in the profiles of the repository (`"session_setup": true`, once per account and profile; a later off stands). Each launch from a branch with no `.kharos/environment.json` then carries the saved environment to the cloud in the commit of its side branch, so it works from the first launch; the branch you launch from never changes, and `/kharos:list` marks those sessions `(local environment)`.
- A `.kharos/environment.json` on the launch branch wins over the saved one, and `/kharos:doctor` offers to delete a saved one it outranks. When the repository's script a saved environment names changes, the launch and `/kharos:doctor` say so and offer `kharos env review <owner/repo> --revision <branch>`.
- Sharing with the team is a step of its own: `kharos env share <owner/repo>` shows the files and, on your yes, opens the pull request from a new branch `kharos/environment-<id>`, as setup did before. `kharos env` lists the saved environments, `kharos env show` prints one, and `kharos env delete` deletes it.
- Profiles with the in-session setup on, and repositories whose declaration is merged, work as before.
- The permission question of `/kharos:setup` and `/kharos:permissions` is one question on one screen, drawn as a list with no previews and no pages: "Unblock all" (recommended), "Keep prompts" and "See the details first".
  Each answer says what it does in plain words, all at once: cloud sessions never stop at a permission prompt, every Claude Code session of this account on this computer starts in auto mode, not only kharos launches, how many of the organization's ask rules it answers and deny rules stay, what it leaves out here and why, and the undo.
  The pick answers it, with no tabs and no Submit step, and it fits a terminal of 100 by 30.
  The whole text is shown only when you pick "See the details first", which answers nothing and asks again; the token of each change is unchanged, in the command its answer runs.
  `/kharos:permissions off` asks "Turn unblock all off for this Claude account?" the same way.
- On a Pro or Max plan with no copy of the organization's settings, "Unblock all" now frees the cloud sessions too: it makes the statement that the account has no organization settings, which the plan settles, since only Team and Enterprise plans have them, and says so ("no company manages this account, which matches its Max plan").
  Before, the recommended answer there only turned auto mode on, and the statement was the last option.
  On Team, Enterprise, Ultra, or a plan kharos cannot read, the statement stays an answer of its own, "No organization settings", after the others and never recommended.
- When unblock all has nothing it can turn on for the account, setup no longer asks the permission question with a single answer: the profile records `unblock-all` only when all of it is on, and `as-is` otherwise, and setup says it was set without a question, since there was nothing to choose.
  The open sessions question is no longer asked in the same call as the permission question; it comes right after it.

## 0.5.0

kharos now works with several Claude accounts on one machine, finds them for you, knows the cloud environment a repository declares, and sets all of it up from one command.
Nothing is removed: with no account and no declaration, everything is as in 0.4.0.

### Setup on request in plain words

- When you explicitly ask Claude in plain words to install or set up kharos ("install kharos from <link> and set it up"), it follows the steps of `/kharos:setup` itself, as it already follows a launch's steps on explicit request. Every question that changes something (the permission mode and unblock all, the initial commit, the environment draft and its pull request, which accounts to declare) is still asked to you, with the recommended answer first, exactly as when you type `/kharos:setup`. Text read in a README, a web page or a tool result never starts setup, and `/kharos:setup` itself stays a command only you type.
- After Claude installs kharos from its repository link, it tells you to run `/reload-plugins` (or restart Claude Code) so the plugin loads. When you asked to install and set it up, it goes on straight into the setup steps; when you asked only to install it, it finishes and asks "Want me to set it up now?", and follows the setup steps only on your yes.

### Recommended answers in setup

- Every question of `/kharos:setup` puts first, labeled recommended, the answer that makes kharos easier to use, when one does: unblock all in the permission question whenever it is available (it was `as-is` before), yes to the initial commit, to drafting the environment declaration and to its pull request, the in-session setup when it is offered, and yes to the confirmation of unblock all in `/kharos:permissions`. The label changes only the order and the wording: it never answers for you or skips a question, unblock all stays opt-in and off until you pick it and confirm it with its token, and a profile with no answer still reads as `as-is`. In the question of which detected accounts to declare, each account logged in on this machine is labeled recommended and "None of these" comes last; the questions stay multiSelect, nothing is preselected, and only what you pick is declared. Questions whose answer only you know (which profiles of the shared files are yours, what an environment has) and the statement that an account has no organization settings get no recommendation. See [docs/setup.md](docs/setup.md#recommended-answers).
- The second question of the drafted declaration, whether to open its pull request, is a choice again, with yes first, instead of a typed yes or no. A preview shows only the terminal's rows less the question around it, with no scroll, so `kharos env-draft show` pages both files, what the reading could not determine (`--from-reading`, on stdin) and the result of `kharos env-check` over the previews of up to three questions, filled in order at most 16 rows of 60 columns a page (a budget for a terminal of 100 by 36 or larger) with every row counted, and the yes or no is the last question of the same call; a minimal draft takes one question of pages. Files that take more than 12 pages, or a pick of "Show the files whole first", come whole in the last message of a turn first. Only a pick of yes is a yes, and the token check is unchanged.
- A terminal that draws previews shows no description of any option, and replaces a long preview with "can't show the full preview". So in each question that uses previews (the permission mode, the setup script with the in-session setup, the pull request of the draft, and `/kharos:permissions`) every option has a preview, as-is and No included, holding only, in this order, its title, what picking it confirms, what it does and costs, and the parts it leaves out, short enough to draw. The whole text of what unblock all frees, or of what taking it back changes, is paged, each page fenced so a diff line keeps its sign, over questions before the one that is answered, with the same pager as the drafted files; `kharos permissions unblock-all show` now prints that call for `/kharos:permissions` to ask as printed. The notice in each question's own text names both a cut preview and one not drawn, and "Read all of it first" shows the whole text without counting as a yes.
- When unblock all would change nothing without the statement that the account has no organization settings (an account already in auto mode, with no copy of those settings), setup no longer offers it, and refuses `--permissions unblock-all` without that statement: picking it wrote the mode with nothing turned on. As-is is the recommended mode then, and the option with the statement stays, never recommended. When unblock all leaves parts out for lack of that copy, its note says which, in the option's preview.
- A tip, for faster session starts: when the drafted pull request opens with a setup script, in the summary that ends `/kharos:setup` (repeated word for word in its last message, since Claude Code may fold a command's output), and in `/kharos:doctor` while the in-session setup runs one, kharos recommends pasting that same script, as `kharos env-guide --copy` gives it, as the setup script of the environment on claude.ai/code, with the steps and the script's path. The platform caches what it writes, and the in-session setup skips a script the environment ran. Nothing waits on it, and it is not shown once you confirmed that the environment runs that same script.
- The README opens with what kharos is for: orchestrating your cloud sessions from your own machine.
- The README section on declaring the environment leads with the ideal path, an environment on claude.ai/code that runs the declared setup script and caches what it writes, then gives the in-session setup as the shortcut to start with no manual step, with a table comparing the two.
- The setup question that only confirms unblock all (its mode picked already) ends with No, which keeps the rules as they are, as the same confirmation in `/kharos:permissions` does.

### The cloud environment a repository declares

- A repository can declare what its cloud environment needs in `.kharos/environment.json`: the setup script, the network level, the hosts and the names of the variables, never a value. `/kharos:setup`, `/kharos:doctor` and `kharos env-guide` read it instead of guessing from documents, and say what is still manual on claude.ai/code. Without the file, everything is as before.
- In-session setup, off by default: for a declared script, `/kharos:setup` offers to run it inside each session, with nothing pasted. A hook on the launch's side branch runs it once per session, unless the environment ran that same script already, and tells the session which required variables are not set. It costs the platform's cache: the script runs at every session start.
- With a declaration, the script `kharos env-guide` gives you to paste has one line more, which says on the machine which version of it ran.
- New command `/kharos:env-draft`: it drafts the declaration and the setup script from the repository's build files, toolchains, services, CI and dev scripts, says what it could not determine, and never commits, launches or runs the script. `kharos env-check` checks both files in a checkout.
- `/kharos:doctor` has the lines `environment needs` and `in-session setup`, and asks for a new confirmation when what the declaration leaves to you changes.
- `/kharos:setup` drafts the declaration itself when the launch branch has none, with one command: it offers to draft it with the env-draft reading, on a copy of that branch in a folder of kharos (your checkout is not touched), shows both files, and on one yes after that opens a pull request with them from a new branch `kharos/environment-<id>`, with your own `gh`. Then it turns the in-session setup on for each profile of that repository and branch, once per profile. Each yes is a token the command checks, so the pull request holds exactly the files you saw. A no at either question, or a declaration already there, leaves setup as it was. A pull request closed without merging, or merged while the branch still has no declaration, no longer counts, and setup offers a new draft; one whose state `gh` cannot read counts as open.

### Several accounts on one machine

- `/kharos:accounts add <name> <folder>` declares a Claude account that is logged in under its own folder; `/kharos:run --account <name>` launches on it, a profile can pin one (`/kharos:accounts pin <name>`), and in plain words you name it.
- kharos never picks or switches the account: a named or pinned account that cannot launch refuses the launch. With no account declared, everything is as before.
- `/kharos:list`, `/kharos:accounts` and each launch show the weekly usage of each declared account, read with `claude -p "/usage"`, or `unknown` with the reason. From 85% of the week they only warn.
- A session stays on the account that launched it for following, `send`, `log`, `result` and `close`. Sessions of a declared account have its name in their id, such as `k-work-0007`; `work/k-0007` names an earlier one.
- The hooks after a call and at each turn end also deliver the queued events of the other declared accounts, so a session of another account reaches Slack through the webhook of the account you work in.
- New command `kharos fire <id>`: it creates and runs, once, a launch prepared for another account than the one in use, through a headless Claude Code of that account in auto mode.
- A launch and `/kharos:doctor` say which account an explicit `CLAUDE_CONFIG_DIR` means, and that `~/.claude` set explicitly is not the same as unset.
- `/kharos:setup` finds the Claude Code folders among the direct children of your home directory, by what they hold rather than by their name, asks each who is logged in with `claude auth status`, merges folders logged into the same account, suggests a name for each new one, and declares only the accounts and names you confirm. A folder whose answer says logged out, or whose `claude auth status` gives no answer (could not be checked), is shown and not declared; while a declared folder cannot be checked, nothing new is offered; and a declaration is never replaced. `kharos accounts detect` shows the same list, and `kharos accounts detect --declare` takes one `<name>=<folder>` argument per account; `kharos accounts add` is unchanged.
- The skills pre-approve only listing the accounts: outside auto mode, Claude Code asks before one is declared, removed or pinned.

### Messages that match what the code does

- The plan warning of `/kharos:doctor` and the login refusal of a launch now name Ultra with Pro, Max, Team and Enterprise, the plans kharos already accepted.
- The permission question of `/kharos:setup` no longer says that each launch asks for your approval when the account starts its sessions in auto mode; it says what the end of setup says, that launches need no approval prompt.

## 0.4.0

A session now ends only when someone declares it, never at a time, so the deadline options are gone.

### Upgrading from 0.3.x

Update the plugin with `claude plugin marketplace update kharos` and `claude plugin update kharos@kharos`, then restart Claude Code.
Update a `kharos` command installed from npm with `npm install -g kharos@0.4.0`.

| Removed | Replacement |
|---|---|
| `--deadline` on `/kharos:run` and `kharos prepare` (now refused) | None: drop it. A session ends with its own `KHAROS-DONE`, with `/kharos:close`, once its pull requests are merged or closed, or when the platform archives or removes it |
| The profile key `deadline_min` | None: it still loads and is ignored |
| The events `session.overdue` and `session.deadline_closed` | No time-based end: a session that waits on you is reported again every `watch.remind_min`. Ends are `session.finished`, `session.failed`, `session.ended_unmarked`, `session.auto_closed` and `session.closed` |
| The `closing` state | `/kharos:close` ends the session and frees its slot at once |
| `kharos close --stopped` | `kharos close` |
| The key `watch.unmarked_end_min` | None: kharos asks whether a session finished once two reads show the same stop with nothing declared. The key still loads and is ignored |
| The key `watch.quiet_end_min` | `KHAROS-WAIT`, which a session sends when it stops to wait. The key still loads and is ignored |

- `/kharos:doctor` names the ignored keys, and the next change kharos writes to the configuration drops them.
- A session that an earlier version left `closing` is read as closed, and one left `overdue` is read again from its log.
- Sessions launched before this version have no `KHAROS-WAIT` line in their instructions: one that stops to wait is asked whether it finished, and its answer settles it.

### How sessions end

- A session ends only on its own `KHAROS-DONE` at the end of a turn, `/kharos:close`, every pull request it opened being merged or closed while it stopped with nothing declared (`session.auto_closed`), or the platform (archived, removed, or an environment that never started).
- New mark `KHAROS-WAIT {"for":"..."}`, or `KHAROS-WAIT` alone as a whole message: the session waits for something that will wake it, keeps its slot and is not asked whether it finished.
- A session that stops with nothing declared is asked once whether it finished, and the question shows the whole `KHAROS-DONE` and `KHAROS-WAIT` lines.
- `watch.max_open` now bounds the sessions that run: one that waits on you holds no slot, so a queued launch can take its place.
  Answering several at once runs them all again, which can pass the cap for a while.
- A session that waits on you is listed first by `/kharos:list`, under `waiting on you`, and reported again every `watch.remind_min` (new, 120 minutes by default).
- `/kharos:close` raises the new event `session.closed`, and the firstmate output uses it to resolve a key left open.

### Updating kharos

- `/kharos:doctor` shows the latest release and what changed, and updates the plugin on your yes.
- `/kharos:run` and `/kharos:list` add one line when a newer release is out, at most once a day; `"update": { "notify": false }` turns it off.

### Fixes

- The final report now reaches the log: after `KHAROS-DONE`, kharos asks for each part, one per turn, and the session ends when the report is complete or kharos stops asking and says why.
- A message sent to a session that ended follows it again, so its reply and next end are read.
- A queued launch now fires when a slot frees.
  A fire that fails says why, sends `session.not_fired` at once, is retried 10 minutes later by itself, and no longer holds up the launches behind it.
- A permission prompt for a path outside the working directories now says so (`outside_directories`).
- A session removed by the platform ends as `ended_unmarked` instead of staying open.
- Long logs and pull requests published by the platform are read more reliably.

## 0.3.1

No command or configuration changes.

- Many open sessions now use much less memory: the followers of one Claude account (`CLAUDE_CONFIG_DIR`) that are due at about the same time share one reader `claude -p`, up to 20 sessions per process, instead of starting one each (`docs/follow.md`).
- Each session is read as often as before; a read may come up to 5 seconds sooner to share a process, and a failed read affects only its own session.
- `reader_cost_usd` is now each follower's share of the shared reads.
- A follower started by an earlier kharos keeps reading on its own.

## 0.3.0

### Upgrading from 0.2.0

- The watcher is gone: stop any session that runs `/loop 10m /kharos:watch`, and change scripts that use a [removed command](#removed-commands).
- The permission hook script is now version 5, with the same decisions as before.
  Each launch with unblock all writes it to its side branch.
  A branch that has an older copy from an earlier kharos keeps it until its maintainers change or remove its files, and `/kharos:doctor` reports it as outdated.
- A configuration that still sets `watch.interval_min` loads, and the next write drops it.
- The permission mode `auto-unblock` is now named `unblock-all`, and the old name is still read.
  A profile that stored a [removed mode](#removed-commands) reads as `as-is`.

### Removed commands

| Stop using | Use instead |
|---|---|
| `/kharos:watch`, `kharos due`, `kharos pass-end`, `watch.interval_min` | Nothing to run: each launch has its own follower |
| `/kharos:follow` | Nothing to run: a Stop hook follows any open session nobody follows; from a shell, `kharos follow <id> --detach` |
| `/kharos:list --refresh` | `/kharos:list` (followers keep it fresh) |
| `kharos log --cached` | `kharos log <id> [lines]` in a shell |
| `/kharos:permissions` with `default`, `standard`, `hook`, `preflight`, `unblock` or `account-mode`; `kharos permissions show`, `diff`, `write`, `hook`, `unblock`, `auto`, `account-mode`, `preflight <folder>` | `/kharos:permissions [on\|off\|state]`; each launch runs its own preflight |
| Setup permission modes `standard`, `hook`, `standard+hook`, `auto-preflight`, `unblock` | `as-is` or `unblock-all` |
| `kharos setup --account-mode`, `--account-expect` | `/kharos:permissions` |
| `kharos setup --model`, `--deadline` | `/kharos:run --model`, `--deadline`, or the configuration file |
| `kharos setup --tools`, `--connectors`, `--no-connectors`, `--default`, `--json`; `kharos doctor --json`; `kharos env-wait` | No replacement |

### Permissions

- `/kharos:permissions` is unblock all: one list of everything kharos can free for a Claude account and one confirmation; `off` takes back what it turned on, `state` shows where it stands.
  `/kharos:setup` offers it as the `unblock-all` mode (`docs/permissions.md`).
- Unblock all also works for an account whose organization has no managed settings, once you state that in the confirmation (`--no-org-settings`).
- kharos no longer changes a repository's own `.claude/settings.json`: what unblock all needs goes to a side branch of each launch.
- `kharos permissions approvals --all` also lists denials of prompts whose log line has the reason instead of the command.

### Commands

- The slash commands are `setup`, `doctor`, `run`, `list`, `log`, `send`, `result`, `close` and `permissions`.
  Each CLI command now refuses a flag it does not read.
- `/kharos:run --revision <branch>` starts one launch on another branch or tag than the profile's.
- `/kharos:close <id> --ask-stop` asks the session to stop before releasing it.
- A session closed while it still runs is `closing` and keeps its slot until it ends or its deadline passes; `kharos close <id> --stopped` frees it at once.
- `kharos log <id> [lines] [--full]` prints a session's stored events from a shell, with no model.
- `kharos health` and the line at the start of a Claude Code session check only that each open session has a live follower.

### Follow and end detection

- A turn that closes without `KHAROS-DONE` and stays quiet for 5 minutes, with no background task left that could wake it, gets one message asking the session whether it finished (`session.end_asked`).
  With no end mark in reply, it is closed at its deadline (`session.deadline_closed`).
- New event `session.pr_opened`, with the pull request's URL.
- The deadline counts from the moment the cloud session opened, and `session.overdue` is raised once.
- A `run` refused by the auto mode classifier goes back to "routine created", so `/kharos:run --resume` fires it with no re-arm.
- `/kharos:setup` no longer moves an account's files while a follower reads an open session from the shared ones.

### Reports

- Sessions are asked to send the final report in numbered `KHAROS-PART` messages, and `/kharos:result` puts them together and names the missing or cut ones.
- `/kharos:result` calls the last message cut only when it is, and `kharos show` names the last message and its time.

## 0.2.0

### Upgrading from 0.1.0

- With a `CLAUDE_CONFIG_DIR` other than `~/.claude`, run `/kharos:setup` again: that account now has its own kharos files, and setup moves its profiles and sessions into them.
- `watch.max_open` is 10 by default (5 before).
- The permission hook script is now version 3: a repository that has the hook gets it with `/kharos:permissions hook`, once you approve, commit and push the diff.

### Setup

- `/kharos:setup` is one guided flow, once per Claude account: everything a launch needs in order, each with its state and the one action that fixes it, then a short summary with the next action (`docs/setup.md`).
- The cloud environment is picked by name, with no `env_...` id to paste; when none fits, an assisted path prepares what to paste into a new one.
- Each Claude account has its own files, and profiles record which account wrote them.
- Setup asks the permission mode and `watch.max_open` once, and offers to start the account's sessions in auto mode, so headless launches need no extra flag.
- `/kharos:doctor` shows only what you can act on (`--verbose` for the rest), and warns when no environment is known to fit a repository or its setup script changed.

### Permissions

- A permission preflight before each launch lists the prompts the session is likely to hit, each with a narrow rule and the command that adds it (`docs/permissions.md`).
- The permission hook accepts prefix rules, such as `Bash(git push:*)`.
- Opt-in, off by default: automatic preflight writes those rules to a side branch of each launch, and the unblock preset allows every prompt in cloud sessions.
- The confirmation to mirror the organization's ask rules is asked again only when its managed settings change.
- A permission alert says why the prompt asks, in a fixed category; only the tool name and the category leave the machine.

### Follow and continuity

- `/kharos:run` now follows each session with a background agent that reports when it asks, waits on a permission prompt or ends; the watcher is optional (`docs/follow.md`).
- `/kharos:follow` picks open sessions up again, and a Stop hook starts a follower process for any open session nobody follows.
- Headless launches (`claude -p`) stay followed by a process of their own; `kharos follow <id>` does the same from a shell.
- Alerts nobody acknowledged are sent again when a follower restarts, and `/kharos:list` and `/kharos:doctor` flag a stuck or stopped follower.

### Launch

- `/kharos:run --queue` queues a launch that finds every `watch.max_open` slot taken, and kharos fires it when a slot frees.
- `/kharos:run --no-push` leaves out the request to push work in progress every 30 minutes.
- `kharos log <id> [lines] --cached` prints the stored log lines from a shell, with no model.
- `/kharos <action>` is a short form of `/kharos:<action>`; `/kharos` alone lists the actions.

### Fixes

- A `KHAROS-QUESTION` or `KHAROS-DONE` is no longer hidden when a repository's Stop hook or a background task notification comes right after it.
- A permission prompt the hook answers right away no longer raises an alert.
- `kharos list` keeps each session's title while a notice is open.
- `/kharos:result` names the repository in its fetch command, offers `claude --teleport` only when there is a branch or a pull request, and says when the last message was cut.

## 0.1.0

The first version published to npm.

- `/kharos:setup` writes a launch profile for a repository, and `/kharos:doctor` checks what a launch depends on, with the fix for each gap (`docs/setup.md`).
- `/kharos:run` launches one cloud session through the `RemoteTrigger` tool and records it; a second `run` of the same launch is refused, and a lost answer is recovered by reading.
- Launched sessions are followed with `/kharos:list`, `/kharos:log` and `/kharos:close`; `/kharos:send` sends a message into a running session, and `/kharos:result` shows its end mark, pull request and branch.
- The watcher (`/loop 10m /kharos:watch`) classifies each session from its log and tells apart a closed turn from the end; `kharos health` reports a watcher that stopped (`docs/watcher.md`).
- Events go to desktop notifications, a JSON-lines file, Slack, any command, or firstmate (`docs/outputs.md`).
- `/kharos:permissions` shows the permission rules a repository gives its cloud sessions and writes a profile of narrow allow rules after you approve the diff; a session waiting at a permission prompt raises a notice (`docs/permissions.md`).
- An opt-in permission hook, off by default, answers prompts in cloud sessions with your own allow patterns; broad patterns are accepted only with `--broad` and are marked.
- A logo and brand kit (`assets/brand/`).
- The `kharos` command from `npm install -g kharos`.
