**Verdict:** Adopt with conditions.

**Reasons**

- You already run in auto mode, which is the mode kharos depends on. Its docs say a launch from a request or script then goes through Claude Code's classifier with nobody approving, unless the classifier blocks it (`docs/setup.md`, "Launch approval"). You do not need unblock all, which would make every session on the account start in auto mode. You already have that.
- Your two goals map to features it has. For launching, `claude -p --permission-mode auto '/kharos:run "..."'` is the documented script form (`docs/scripts.md`). For knowing when a session needs you, the follower reports when a session asks something, waits on a permission prompt, or ends. Desktop notification, file and command outputs work even when no Claude Code window is open (`README.md`, "What kharos adds").
- Plain `claude --cloud` is refused with `-p`, and the routine HTTP trigger returns a link but gives no way to read the session back. So a script cannot get a follow-up from the official surfaces alone.
- Its own rules fit an unattended launch. Each routine is created disabled, the `run` is recorded before it is called, and a second `run` is refused, so a launch cannot fire twice by accident (`docs/launch.md`).

**Conditions and risks**

- Account requirements (`README.md`, "Requirements"): Claude Code 2.1.323 or newer, a claude.ai login on Max, `ANTHROPIC_API_KEY` unset, Node 22.18 or newer, and `git` and `gh` logged in. The repository needs at least one commit, GitHub access for the Claude side (the Claude GitHub App or `/web-setup`), and a cloud environment. I did not check any of these on your machine.
- Run `/kharos:setup` once per repository, then `/kharos:doctor`.
- Each launch spends plan usage and runs with nobody watching, so set `watch.max_open` deliberately. Keep it low until you trust the loop. Use the queue only with that cap in place, because a queued launch fires by itself when a slot frees.
- Classifier refusals stop a launch. Recovery is `/kharos:run --resume` or `--rearm`, which needs you. A script must handle that case rather than assume success.
- A permission prompt inside a cloud session is not answered by a script. It waits on the session page until you act, and kharos only alerts you. If you want those prompts answered unattended, that is unblock all's permission hook. It allows prompts in cloud sessions with no person asked, so enable it only if you accept that.
- kharos is marked "early development". Its design rules say it never launches or answers without an explicit instruction. Your script counts as that instruction only if you write it that way.
- I read the docs and code layout, not the implementation or the test suite, and I did not run it. The claims above are the project's own documentation.

**Better fit**

If you only need fire-and-forget launches and never need to hear back, a routine's HTTP API trigger needs no plugin. Its docs say it returns only the session link, so it cannot tell you when a session needs you. kharos is the better fit for what you described.
