---
description: Show the Claude accounts declared on this machine with their weekly usage, find the ones of the home directory, declare or remove one, or pin a launch profile to one; kharos never picks an account by itself.
disable-model-invocation: true
argument-hint: '[detect [--declare <name>=<folder>,...] | add <name> <folder> | remove <name> | pin <name> [--profile p] | unpin [--profile p]]'
allowed-tools: Bash(/bin/sh "${CLAUDE_PLUGIN_ROOT}/scripts/kharos" accounts:*)
---

Show the output below to the person as it is, with nothing added.

```!
/bin/sh "${CLAUDE_PLUGIN_ROOT}/scripts/kharos" accounts $ARGUMENTS 2>&1 || true
```
