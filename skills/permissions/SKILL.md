---
description: Free every permission prompt kharos can free for this Claude account in one step (unblock all), after one confirmation; take back what it turned on (off); or show where it stands. Never changes a repository's own files.
disable-model-invocation: true
argument-hint: '[on|off|state]'
allowed-tools: Bash(/bin/sh "${CLAUDE_PLUGIN_ROOT}/scripts/kharos" permissions unblock-all show:*)
---

Unblock all for this Claude account. Request: $ARGUMENTS

`kharos` below stands for `/bin/sh "${CLAUDE_PLUGIN_ROOT}/scripts/kharos"`; always run it with that prefix.

1. Read what to do from the request: `off` (also when the person asks to undo, take back or turn off unblock all), `state` (also when they only ask where it stands), and otherwise `on`.
2. Run `kharos permissions unblock-all show` (`kharos permissions unblock-all show off` for off).
   When it prints no question (it says there is nothing to change or nothing to take back), or the request was `state`, show its whole output to the person as it is and stop.
3. Otherwise ask one AskUserQuestion call that holds this question alone, laid out exactly as the output prints it: the text after "The question, its own text", then its options in that order, each with the label and the description printed between its markers, exactly as printed and never shortened, the one marked (recommended) labeled so, and no preview on any option.
   One question with no preview shows every description at once and is answered by the pick itself; a preview hides the descriptions, and a second question brings tabs and a Submit step, so never add either.
   The descriptions are what the person confirms: do not write the rest of the output before the question.
   "See the details first" is not an answer: end the turn with the text between `--- details ---` and `--- end of details ---`, as printed, as the last message, with no tool call after it, and ask the same question again once the person answers.
   For `on`, "No organization settings", when the output offers it, is the person's statement that this account has no organization settings, which kharos cannot check: it comes after the other answers, is never labeled recommended, and is never picked for the person. On a Pro or Max plan the output offers no such option: only Team and Enterprise plans have organization settings, so unblock all makes that statement itself, and its description says so.
   For `off`, no option is labeled recommended, since the person asked to take it back.
   Ask nothing else: this one call is the whole confirmation. A pick of Other, a note, or a dismissed question is not an answer: ask again.
4. Only on a pick of an option that runs a command, run that command exactly as its marker names it (`kharos permissions unblock-all on --expect <token>`, `on --no-org-settings --expect <token>`, or `off --expect <token>`), and show its output.
   If it stops part way, show the error as it is: it says which parts are on.
   If Claude Code does not let you run it, show the command prefixed with `! ` so the person runs it here; never change the token.
5. Never change a repository's `.claude/settings.json` or the permission hook's files, and never commit, push or open a pull request: unblock all puts what it needs on a side branch of each launch, and `/kharos:doctor` shows one line on where it stands.
