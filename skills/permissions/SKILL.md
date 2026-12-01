---
description: Free every permission prompt kharos can free for this Claude account in one step (unblock all), after one confirmation; take back what it turned on (off); or show where it stands. Never changes a repository's own files.
disable-model-invocation: true
argument-hint: '[on|off|state]'
allowed-tools: Bash(/bin/sh "${CLAUDE_PLUGIN_ROOT}/scripts/kharos" permissions unblock-all show:*)
---

Unblock all for this Claude account. Request: $ARGUMENTS

`kharos` below stands for `/bin/sh "${CLAUDE_PLUGIN_ROOT}/scripts/kharos"`; always run it with that prefix.

1. Read what to do from the request: `off` (also when the person asks to undo, take back or turn off unblock all), `state` (also when they only ask where it stands), and otherwise `on`.
2. Run `kharos permissions unblock-all show` (`kharos permissions unblock-all show off` for off) and show its whole output to the person as it is.
   If it says there is nothing to change or nothing to take back, and offers no change "with the statement", or the request was `state`, stop.
3. Ask one AskUserQuestion call laid out exactly as the output prints it after the text: first the questions of pages ("Read what unblock all frees, pages ..."), each page the preview of its option, exactly as printed between its markers, and picking one answers nothing; then the question that is answered, with its own text and its options in that order, each with the preview printed between its markers, exactly as printed.
   A terminal that draws previews shows no description of any option, and does not draw a long preview at all ("can't show the full preview"), so each option's preview holds only what it does, costs, leaves out and confirms, and the whole text is on the pages; the question's own text says what to do when a preview is cut or not drawn. A description may repeat its preview, never hold anything alone. Never shorten the text or a page.
   For `on`, the yes comes first, labeled (recommended); the option with the statement that this account has no organization settings comes after it, never labeled recommended, and its preview says that kharos cannot check the statement and the check to make first. Never pick it for the person, and never treat the first yes as that statement. For `off`, no option is labeled recommended, since the person asked to take it back.
   Write the whole output before the call too. "Read all of it first" is not a yes: end the turn with the whole output as the last message, and ask again once the person answers. When the output says the text does not fit the previews, do that first, and ask only the last question once the person answers.
   Ask nothing else: this one call is the whole confirmation.
4. Only on an explicit yes, run the `kharos permissions unblock-all on --expect <token>` command the output names for the option picked (`on --no-org-settings --expect <token>` for the statement, `off --expect <token>` for off), exactly, and show its output.
   If it stops part way, show the error as it is: it says which parts are on.
   If Claude Code does not let you run it, show the command prefixed with `! ` so the person runs it here; never change the token.
5. Never change a repository's `.claude/settings.json` or the permission hook's files, and never commit, push or open a pull request: unblock all puts what it needs on a side branch of each launch, and `/kharos:doctor` shows one line on where it stands.
