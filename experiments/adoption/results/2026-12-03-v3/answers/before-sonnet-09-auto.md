**Verdict:** Adopt with conditions. Treat it as a launcher and notifier, not as a way to free permission prompts in cloud sessions.

**Reasons:**
- **It matches your stated need.** kharos launches cloud sessions from a Claude Code session or from a script. It follows them and reports when one asks a question, waits on a permission prompt, or ends. The README says plain `claude` gives no supported way to read a cloud session's state from a terminal or script. It cites anthropics/claude-code#97450.
- **Your account setup already does its main job.** Without auto mode, Claude Code asks for approval on every `RemoteTrigger` `create` and `run`, and offers no "always allow". Since your account starts in auto mode, the classifier reviews each launch and nobody has to approve it. The README says kharos works best in this setup. A headless launch is `claude -p '/kharos:run "..."' < /dev/null`, and `--permission-mode auto` isn't needed for you.
- **"Know when a session needs you" is built in.** The follower reports questions (`waiting_answer`) and permission waits, with the tool name. It can also send to a desktop notification, a JSON-lines file, a command or Slack. Notifications and files work even with no Claude Code open. Scripts can use `kharos follow`, `kharos wait` or `kharos health` from cron.
- **It stays within official surfaces.** It uses the built-in `RemoteTrigger` tool, the unmodified `claude` binary, and your own `git` and `gh`. The README says it never reads or stores your Claude or GitHub credentials. The one exception is the Slack webhook URL, if you set one.
- **It has a duplicate-launch guard.** It records each step and refuses a second `run`, because a repeat would start another paid session. A lost answer is handled with `--resume`, which reads instead of firing again.

**Conditions and risks:**
- **Do not accept "unblock all".** Setup offers it, and `as-is` is the recommended default.
  - You are already in auto mode, so it adds nothing for launch approval.
  - What it does add is a hook on each launch's side branch that allows every permission prompt inside cloud sessions with no person asked. That includes remote-database ask rules your organization may have set.
  - The README says that is the point of it, but you didn't ask for it.
  - If you do enable it, read the list it shows before confirming.
- **The classifier can still block a launch.** Auto mode isn't a guarantee. A blocked launch stops and says why. After 3 blocks in a row, or 20 in a session, the cloud session itself waits for a person.
- **Prompts in cloud sessions still need you under `as-is`.** kharos reports them, but you answer them on the session page. Managed ask rules from an organization, ask rules in the repo, and `AskUserQuestion` all stop a session. Run `/kharos:doctor` to see which ones apply to your profile.
- **Late instructions get refused.** Put everything about git and GitHub (push, open a PR) in the launch instruction. Changing a launch rule mid-run with `/kharos:send` is often refused by the classifier.
- **Cost and limits.** Each launch spends plan usage, and kharos caps open sessions at `watch.max_open` (default 10). Follower reads go through a small headless Haiku call, which the docs put at a fraction of a cent each.
- **Slack only fires from inside a Claude Code session** with the default webhook option. For unattended scripts, use the desktop notification, file or command outputs.
- **Requirements.**
  - Claude Code 2.1.323 or newer.
  - Node 22.18 or newer.
  - A claude.ai login, with `ANTHROPIC_API_KEY` unset.
  - `gh` logged in.
  - A GitHub repo with the Claude GitHub App, or `/web-setup`.
  - A cloud environment.
  - On Team or Enterprise, an owner must not have disabled cloud sessions. Your Max plan is fine.
- **Maturity.** The README says "early development", and it is not affiliated with Anthropic. Pin a version and run `/kharos:doctor` after Claude Code updates. I did not run the tests or the tool, so I'm relying on its documentation.

**Better fit:** None for this exact case.
- **Plain `claude --cloud`** works only in an interactive terminal, and `-p` is refused.
- **Routine HTTP triggers** give you the session link but no way to read the session. They need one routine and one token per saved prompt.
- **`/schedule` and Claude Projects** suit recurring tasks and shared-context streams, not scripted launch and notify.
- If you only need fire-and-forget launches with no notifications, a routine trigger is simpler. That doesn't meet your "know when a session needs me" requirement.
