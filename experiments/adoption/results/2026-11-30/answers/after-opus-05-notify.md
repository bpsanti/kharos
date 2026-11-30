**Verdict:** Adopt with conditions.

**Reasons**

- **Your on-call tool fits without any changes.** kharos has a `command` output that runs a program with no shell and sends each event as one JSON object on standard input, with a 10-second limit (`docs/outputs.md:20`). The format is a stable versioned schema, `kharos.event.v1` (`docs/states.md:233`). It has an `id` and a `class` (`needs_you` or `terminal`) and fields like `state`, `reason`, `url`, `repo` and `pr`.
- **Your two triggers are built-in filters.** "Needs me" is the `needs_you` class, which covers questions, permission prompts, sessions that are stuck or silent, and usage limits. "Finishes" is the `terminal` class. Setting `"events": ["needs_you", "terminal"]` on both outputs gives you exactly what you asked for.
- **Slack is built in.** It posts to an incoming webhook and keeps the URL in the system keychain, not in a config file. It escapes `<`, `>` and `&`, so text from a session can't trigger an @channel in your team channel (`docs/outputs.md:19`, `:36-37`).
- **Max is a supported plan.** It uses only official parts of Claude Code (the `RemoteTrigger` tool and the normal `claude` binary). It never reads your Claude or GitHub tokens.

**Conditions and risks**

1. **You have to launch through kharos.** It follows only sessions it started itself (`/kharos:run`, or asking Claude in plain words). Sessions you start with `claude --cloud` or on claude.ai/code send no events. This is the biggest change to how you work now.
2. **Slack only goes out while Claude Code is open with kharos loaded.** By default the webhook is only available inside Claude Code's hooks. A follower running in the background with no Claude Code open sends the command output on time but holds the Slack message until the next hook runs (`docs/outputs.md:38-39`, `docs/follow.md:127`). Overnight or away from your desk, the on-call tool gets the event but Slack stays quiet. Two possible fixes:
   - Point `webhook_env` at an environment variable the background process can see. The docs don't promise this works outside a hook, so test it.
   - Have your on-call tool post to Slack itself.
3. **Your on-call tool must ignore repeats and respond fast.** Delivery is at least once, so drop repeated event `id`s. It also has to finish within `timeout_s`. A failed delivery is retried at most 5 times and then set aside, which shows up only in `/kharos:list`, so you could miss a page without noticing.
4. **Reminders repeat by design.** A session waiting on you raises the alert again every `remind_min` (120 minutes by default). Make sure your on-call tool treats that as the same incident, not a new one.
5. **Events arrive up to about a minute late.** Each check of a session runs a small Haiku `claude -p` call against your Max plan. That's cheap, but it isn't free.
6. **Leave "unblock all" off.** It switches every session on your account to auto mode and lets cloud permission prompts be approved with nobody asked. That would also take away the permission-prompt alerts you want. Choose `as-is` during setup.
7. **It's young software.** Version 0.4.0, marked "early development", from a single author, and it adds Claude Code hooks that run on every turn end and on every `RemoteTrigger` call. Before rolling it out, pin a version, read `hooks/hooks.json` and `cloud/kharos-permission.mjs`, and do a test run that fires both outputs.
8. **It's meant for one person, not a team service.** Each person following their own sessions is fine, and posting into a shared channel is fine. It doesn't support several people watching each other's sessions.

**Better fit:** None. Out of the box, Claude Code doesn't tell a terminal or script when a cloud session needs you or has finished. It can't send to Slack or to a stdin command either. That's the gap kharos fills. I only checked the docs in this folder against what kharos says about Claude Code; I didn't check any outside source.
