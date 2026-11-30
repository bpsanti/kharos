Verdict: adopt with conditions.

Reasons:
- The tool is kharos, the Claude Code plugin in this directory. It launches cloud sessions and reports when one needs you or ends, which is the event source you want.
- Your plan is supported. Max is one of the accepted subscriptions (`src/account.ts`, and the plan check in `src/doctor.ts`).
- Its `command` output fits your on-call tool exactly. It runs your program with no shell, writes the event as one line of JSON to stdin, and allows 10 seconds (`docs/outputs.md`, `src/outputs/index.ts`). That is the input your tool takes.
- Slack is covered too, but the default Slack path depends on a Claude Code session being open. Routing Slack through your on-call tool, or setting a `webhook_env` variable, avoids that gap. Details are under Conditions.
- The events you care about map to existing classes. `needs_you` covers waiting for an answer, a permission prompt, a quiet session, or a turn error. `terminal` covers finished, failed, and ended-unmarked (`docs/states.md`).

Conditions and risks:
- **Setup prerequisites:** Claude Code 2.1.323 or newer, a claude.ai login on Max, `ANTHROPIC_API_KEY` unset, Node 22.18 or newer, and `gh` logged in. Run `/kharos:doctor` to check.
- **Use the `command` output for the on-call tool.** Give it an absolute `argv` path. Filter it to `["needs_you", "terminal"]`. The tool must read the JSON from stdin, return quickly (about 10 s deadline), and exit nonzero only on a real failure, because failures are retried up to five times.
- **Make the receiver idempotent.** Delivery is at least once, so use the event `id` to drop repeats.
- **Plugin options do not reach commands.** The on-call tool cannot read the Slack webhook or other plugin options from its environment. It needs its own credentials.
- **Slack timing.** With the default `slack` output, a message goes out only from a hook in an open Claude Code session. If you close your terminal and expect a "finished" message, either have the on-call tool post to Slack, or use `slack` with `webhook_env` set to a variable exported in the shell that runs the follower. A follower with no Claude Code open still runs the `command` output.
- **Noise.** `needs_you` repeats every 120 minutes while a session waits, and includes every permission prompt. Expect pages for waiting sessions, not only finished ones.
- **Maturity.** The README says "early development." Check the changelog before relying on it for paging.
- **Do not enable unblock-all for this.** Slack and the on-call tool work without it. Enabling it lets cloud sessions pass permission prompts with no one asked.

I read the docs and source; I did not run kharos or your on-call tool. I assumed "the tool in the current directory" means kharos, and I did not check your on-call tool's interface beyond your description.

Better fit: none. For this setup, kharos's `command` output plus your on-call tool is the simplest path. If you only need Slack, the `slack` output is enough.
