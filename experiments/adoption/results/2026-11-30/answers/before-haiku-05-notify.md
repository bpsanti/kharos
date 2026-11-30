Verdict: adopt with conditions.

Reasons:
- Both outputs you need exist. The `command` output runs your on-call program with no shell and passes the event as JSON on stdin, which matches your tool's input. The `slack` output posts to an incoming webhook (`docs/outputs.md`).
- Your plan fits. kharos needs a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan, and Max is listed (`README.md`, Requirements).
- The events you care about are already classified. `needs_you` covers waiting on you, waiting on a permission prompt, and stuck or quiet sessions. `terminal` covers finished, failed and ended. Filtering on `["needs_you", "terminal"]` gives you exactly "needs me or finished" (`docs/states.md`, Events).
- Delivery is designed for this. It is at least once with an event `id` for de-duplication, and failed outputs retry up to five times.

Conditions and risks:
- **It only sees sessions kharos launched.** Launch with `/kharos:run`. Sessions started with `claude --cloud` or on claude.ai/code produce no events here.
- **Delivery depends on your local machine.** The followers and hooks run inside your local Claude Code. If that session is closed or the machine sleeps, the on-call tool and Slack get nothing until something runs again. Without a server-side route, nothing here can reach on-call while your laptop is off.
- **Slack is sent from hooks.** A Slack message goes out from the hook that saw the change. If no hook runs, it waits for the next one. Expect possible delay, not loss.
- **Slack setup:** the webhook goes in the plugin's keychain option (`/plugin` or `claude plugin configure kharos`), or in a variable named by `webhook_env`. The install's "1 userConfig option not yet set" message is the Slack webhook and can be ignored if you skip Slack.
- **The command has a 10 s deadline** by default, and it does not receive the plugin's options in its environment. Give `argv` an absolute path to your on-call tool, and make the tool accept one JSON event per run, de-duplicate on `id`, and return quickly.
- **Sensitive content leaves the machine.** The Slack message carries the title, state, reason, pull request and link, and your on-call tool receives the full event. Check that this is acceptable for your team.
- **Status: "early development"** (README). I read the docs and source but did not run the tool or its tests, and I did not check the exact JSON field names on the event against your tool's expected input. Run one launch against a test on-call target before relying on it.

Example config to start from (from `docs/outputs.md`):
```json
"outputs": [
  { "type": "slack", "events": ["needs_you", "terminal"] },
  { "type": "command", "argv": ["/usr/local/bin/your-oncall-tool"], "timeout_s": 10, "events": ["needs_you", "terminal"] }
]
```

Better fit: none found in this directory. If your on-call tool must receive events while your laptop is off, that needs a server-side path, which kharos does not provide.
