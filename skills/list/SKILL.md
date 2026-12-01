---
description: List the cloud sessions kharos follows, the ones waiting on you first, with their state, age, the live followers and the slots in use, from the local registry; with several declared accounts, those of each one under its weekly usage.
disable-model-invocation: true
argument-hint: '[--all] [--account name] [--no-usage]'
allowed-tools: Bash(/bin/sh "${CLAUDE_PLUGIN_ROOT}/scripts/kharos" list:*)
---

Show the output below to the person as it is, with nothing added.

```!
/bin/sh "${CLAUDE_PLUGIN_ROOT}/scripts/kharos" list $ARGUMENTS 2>&1 || true
```
