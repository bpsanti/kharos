**Verdict:** Adopt with conditions.

**Reasons:**
- **It covers both of your needs.** The README says Claude Code alone can't start a cloud session headlessly, because `claude --cloud` is refused with `-p`. It also says there is no supported way to read a session's state from a terminal or script. kharos launches through a headless `claude -p --permission-mode auto '/kharos:run "..."'` (`docs/scripts.md`). It then reports when a session asks a question, waits on a permission prompt, or ends, through `kharos follow` or `kharos wait`, or through outputs such as a file, a desktop notification or a command.
- **Your auto-mode account is the setup it works best with.** Each launch is two `RemoteTrigger` calls, `create` and `run`. Claude Code always asks a person to approve those calls and offers no "always allow". In auto mode the classifier reviews them instead (`docs/setup.md#launch-approval`). The docs report a headless launch in auto mode that went through with no one present. So you need nothing extra for unattended launches.
- **Its extra auto-mode step is one you don't need.** The "unblock all" mode would set your account to auto mode, which you already have. The rest of it is the part to be careful about (see below).
- **It uses official surfaces only.** It uses the `RemoteTrigger` tool, the stock `claude` binary and your `git` and `gh`. It says it never reads or stores your Claude or GitHub tokens. It guards against firing the same launch twice, since each launch spends plan usage.

**Conditions and risks:**
- **Choose `as-is` in `/kharos:setup`, not `unblock-all`.** `unblock-all` writes a hook to a side branch of every launch that allows every permission prompt inside the cloud session, with no person asked. It also prefers to mirror your organization's ask rules. You asked only for unattended launches and for being told when you're needed. `as-is` gives that. kharos then reports a waiting prompt and you answer it on the session page. Scripts can never answer prompts. Treat `unblock-all` as a separate decision.
- **The classifier can still block a launch.** Three blocks in a row, or 20 in a session, stop it at a prompt that waits for you. A launch the classifier refuses stops and says why. A folder whose `.claude/settings.json` sets another `defaultMode` makes launches from that folder ask again. Your unattended script can fail quietly in those cases, so have it watch for failures.
- **Your plan and organization have to allow it.** You need a claude.ai login on Max, and `ANTHROPIC_API_KEY` must not be set. A Team or Enterprise owner can disable cloud sessions, which removes `RemoteTrigger`. Disabling auto mode also breaks unattended launches. Run `/kharos:doctor` to check.
- **Other prerequisites:**
  - Claude Code 2.1.323 or newer.
  - Node 22.18 or newer.
  - `gh` logged in.
  - A GitHub repository with at least one commit.
  - The Claude GitHub App or `/web-setup` for repository access.
  - A cloud environment.
- **Notifications:**
  - Desktop, file and command outputs work from a follower process with no Claude Code open.
  - The default Slack output only sends from inside a Claude Code session (`docs/outputs.md#slack`).
  - For a cron or headless setup, use a file or command output, or a notification, and check `kharos health` from cron.
- **Cost of following.** Each read of a session goes through a headless `claude -p` call on Haiku, which the docs say costs a fraction of a cent. That adds up over many sessions.
- **It is early development.** The README says "Status: early development". It is a small third-party project that isn't affiliated with Anthropic. The docs list untested behaviors, such as what mode a routine uses when auto mode is unavailable. Test it on a throwaway repository with the quickstart's HELLO.md task first, and pin the version.
- **The setup stores an account hash and a registry.** It keeps a hash of your account and a registry of sessions locally. It reads the organization's managed-settings copy and, if you set one, your Slack webhook URL.

**Better fit:** None. The alternatives in the README's own table don't cover your case.
- `claude --cloud` is interactive-only.
- Routine HTTP triggers can launch a session but can't read it.
- Scheduled tasks and Claude Projects are for repeating or related work, and none of them gives you a headless launch plus a "needs you" signal.

If you didn't need the notification part, plain `claude --cloud` in a terminal would be enough.
