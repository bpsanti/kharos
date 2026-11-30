**Verdict: adopt with conditions.**

**Reasons**

- **It's built for this exact case.** The README lists "Launching and following from the terminal, or notifying another system" as kharos's purpose, and `docs/scripts.md` documents your setup. The script runs `claude -p --permission-mode auto '/kharos:run "…"' < /dev/null` to launch, and `claude -p` exits once the session is fired. kharos then follows the session with a separate background process that keeps running after `claude -p` exits (`docs/follow.md`, "Headless launches").
- **It gives you all three signals you asked for, in a form a script can read.** `kharos follow <id>` prints one JSON line per change and exits with 0 when the session ends.
  - **Needs a person:** events of class `needs_you`, such as `waiting_answer` and `waiting_permission`.
  - **Done:** events of class `terminal`, such as `session.finished` and `session.failed`.
  - **Pull request:** `session.pr_opened` carries the PR URL in a `pr` field. The session's final `KHAROS-DONE` mark also includes `pr` and `branch`.

  If the script shouldn't block while it waits, a `command` output can pipe each event as JSON into your own program instead.
- **It works with your login.** It needs a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan, which your Max plan covers. It only uses official parts of Claude Code (the built-in `RemoteTrigger` tool and the normal `claude` binary) and never handles tokens.

**Conditions and risks**

- **One-time interactive setup on the build machine.** Someone has to run `/kharos:setup` once, using the same `CLAUDE_CONFIG_DIR` the script uses. Setup checks the GitHub App or `/web-setup`, the cloud environment and the profile. The machine also needs Node 22.18 or newer, `git`, and a logged-in `gh`.
- **`ANTHROPIC_API_KEY` must not be set** in the script's environment. Build machines often have it, and it takes priority over your Max login, which breaks kharos.
- **Launches can be refused.** Auto mode's classifier approves each launch. If it blocks one, nothing retries on its own: the script has to notice the `session.not_fired` event or the "launch firing" state and run `--resume` itself. Avoid the alternative, unblock-all. It switches every session on your account to auto mode, including your interactive ones.
- **A person is still needed for some things.** Permission prompts can only be answered on the session page, never from a script. Questions can be answered with `kharos send`. So "needs a person" really does mean a human has to act.
- **No timeout ends a session.** A session only ends when it declares `KHAROS-DONE`, someone closes it, all of its PRs are merged or closed, or the platform ends it. Your script needs its own deadline, after which it runs `kharos close <id>`.
- **Everything bills to your Max plan.** That includes the session and the small Haiku reads the follower makes in the background. There are limits of 100 manual runs per hour per account and 30 per routine. Also confirm that a shared build machine running work on your personal plan is acceptable under your plan's terms and your company's policy. kharos says it is not a team service.
- **It's early and depends on unofficial formats.** It's version 0.4.0, marked "early development", from a single third-party maintainer. Its state detection parses session log formats that aren't documented, so a change on the service side shows up as an `invisible` state. Pin the npm version, and turn off update prompts with `"update": {"notify": false}`.
- **Some manual cleanup remains.** Each launch leaves behind a disabled routine that has to be deleted by hand, and a running cloud session can't be stopped from a script.

**Better fit:** none. The README's own alternatives (`claude --cloud`, Claude Projects, `/schedule`) don't send outside notices or tell a script when a person is needed, and that's the requirement here. If you later decide you only need "launched" and "here is the PR", then `claude --cloud` plus checking with `gh` would be simpler and would drop the third-party dependency.
