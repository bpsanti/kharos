**Verdict: adopt with conditions.**

**Reasons**
- Both outputs you need are built in. The `slack` output posts title, state, reason, PR and link to a Slack incoming webhook (`docs/outputs.md`). The `command` output runs your on-call tool with no shell and writes the event as JSON on its stdin (`src/outputs/index.ts:114-141`). That matches your tool's input contract, so no change to kharos is needed.
- Your plan works. The README lists Max among the supported plans, and sessions are launched through the official `RemoteTrigger` tool and the `claude` binary.
- "Needs me" and "finished" map to event classes. `needs_you` covers permission prompts, questions and stuck sessions; `terminal` covers finished, failed, ended-unmarked and auto-closed sessions. Both can go to both outputs with `"events": ["needs_you", "terminal"]`.
- kharos already does the watching. It follows each session, notices when one waits on you, and reports its end. Building that yourself would be a lot of work.

**Conditions and risks**
- **The on-call tool was not in this directory.** I only read kharos. I did not check the tool's JSON shape, its exit codes, or how long it takes, so the config is untested against it.
- **Command timeout.** The default deadline is 10 s, and a run that passes it is killed with SIGKILL and retried. The tool must answer quickly, or you will get duplicate pages. Set `timeout_s` explicitly and have the tool hand off work asynchronously.
- **At-least-once delivery.** Each event has an `id`, and the on-call tool should drop repeats by that id. Otherwise a retry after a slow or failed call pages someone twice.
- **Retries and give-up.** A failed output is retried up to five times, then the event is set aside. A non-zero exit from the tool counts as a failure, so make sure it exits 0 on success and reports real errors.
- **Slack webhook is hook-only.** The webhook is read from the plugin option, which reaches only hooks. A Slack message goes out from the hook that saw the change, and deliveries outside a hook wait for the next hook. Set it with `/plugin` or `claude plugin configure kharos`. Don't put the URL in the config file.
- **Max plan usage.** Every session spends plan usage, and each read of a session runs a small model call. Set `watch.max_open` deliberately.
- **Status.** The README says "early development". Pin a version and check `CHANGELOG.md` before you rely on it for paging.
- **Suggested config to start with:**
  ```json
  "outputs": [
    { "type": "slack", "events": ["needs_you", "terminal"] },
    { "type": "command", "argv": ["/path/to/oncall", "ingest"], "timeout_s": 10, "events": ["needs_you", "terminal"] }
  ]
  ```
  Test it with one short launch before you depend on it.

**Better fit:** None for this case. A plain Slack webhook in a Claude Code hook would cover Slack alone, but it would not give you the launch, follow, or permission-prompt detection that "needs me" depends on.
