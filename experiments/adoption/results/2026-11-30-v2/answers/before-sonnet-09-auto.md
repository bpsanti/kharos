Verdict: Adopt with conditions.

**Reasons:**
- **Unattended launches work for your setup.** Each launch makes two `RemoteTrigger` calls, `create` and `run`. Claude Code asks for approval on both and offers no "always allow". In auto mode its classifier reviews them instead of a person (`docs/setup.md`, "Launch approval"). Your account already starts in auto mode, so a request to Claude or a script like `claude -p '/kharos:run "..."' < /dev/null` can launch with nobody present. The README calls this the setup kharos works best in. You also don't need "unblock all", which is the part that would change your account settings.
- **It covers "know when a session needs me".** Plain Claude Code can't read a cloud session's state from a terminal or script (issue #97450). kharos fills that gap. A follower reports when a session asks a question, waits on a permission prompt, or ends. Outputs include a desktop notification, a JSON-lines file, a command, and Slack. Scripts can use `kharos follow`, `kharos wait`, or `kharos health` from cron.
- **It stays on official surfaces.** It uses `RemoteTrigger`, the stock `claude` binary, and your own `git` and `gh`. It says it never reads or stores your Claude or GitHub tokens. It also guards against double-firing, and a lost answer is resumed rather than re-fired.
- **It has tests and docs.** The repo has many test files, fixtures, and detailed docs. Its own README still says "early development".

**Conditions and risks:**
- **The classifier can block a launch.** The docs say a launch it blocks stops with an explanation, so "no one at the keyboard" is likely but not guaranteed. A script has to handle a failed launch.
- **A folder setting can override auto mode.** A repo with its own `permissions.defaultMode` overrides your account's, so launches from that folder would ask for approval again. Check with `/kharos:doctor`.
- **Permission prompts in the cloud session still need you.** By default kharos only reports them, and you answer on the session page. Prompts mostly come from organization or repository `ask` rules, repeated classifier blocks, and tools like `AskUserQuestion`. The opt-in fix is "unblock all". It allows every prompt in your cloud sessions with no person asked, and starts every session on the account in auto mode. Take `as-is` unless you've decided you want that.
- **Notifications vary by output.** Desktop, file, and command alerts work with no Claude Code open. The default Slack option only posts from inside a Claude Code session.
- **Setup and requirements.**
  - You need Claude Code 2.1.323 or newer, Node 22.18 or newer, `gh` logged in, and a GitHub repo with the Claude GitHub App or `/web-setup` access.
  - `ANTHROPIC_API_KEY` must not be set.
  - On Team or Enterprise, an owner can disable cloud sessions.
- **Costs and limits.**
  - Every launch spends plan usage. kharos's `watch.max_open` cap defaults to 10, so set it deliberately.
  - Follower reads use small headless Haiku calls.
  - The queue (`--queue`) fires with nobody present, so give it the same care as any unattended spend.
- **Trust and maturity.**
  - It's a third-party, early-stage plugin that installs hooks, and `kharos send` and the follower reads shell out to `claude -p`.
  - I read the docs and a sample of the structure, not the source line by line.
  - The README's claims are largely self-reported. Skim `src/` and the hooks before installing, and pin a version.
- **Setup cost is low.** Setup takes about 6–8 minutes per the README's timed runs, on an account already in auto mode like yours.

**Better fit:** None for this exact case. Plain `claude --cloud` needs an interactive terminal, and a routine's HTTP trigger gives no way to read the session. Claude Projects or `/schedule` fit different needs: shared-context streams and recurring tasks. If you only need fire-and-forget launches with no notifications, `claude -p --permission-mode auto` plus a routine trigger is enough without kharos.
