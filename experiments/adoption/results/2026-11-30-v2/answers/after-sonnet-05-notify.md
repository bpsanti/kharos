Verdict: Adopt with conditions.

**Reasons:**
- **It covers both requirements.** The tool is `kharos`, a Claude Code plugin. It launches cloud sessions, follows them, and sends events to configurable outputs. It has a `slack` output (incoming webhook) and a `command` output that runs a program with no shell and the event as JSON on stdin (`docs/outputs.md`). That is the interface your on-call tool expects, so no glue code is needed.
- **It matches your plan and the event you care about.** Max is an accepted plan (`src/account.ts:17`). Events are classed `needs_you` (a question, a permission prompt, silence or an invisible session) and `terminal` (finished or failed). Each output can filter on those classes, so you can send only what needs you or has finished.
- **It uses official surfaces.** It calls the `RemoteTrigger` tool built into Claude Code and the unmodified `claude` binary. The README says it never reads or relays your Claude or GitHub token. The alternative is `claude --cloud`, which gives you no supported way to read a session's state from a script (anthropics/claude-code#97450).
- **Delivery is at least once.** Failed outputs are retried up to five times. Each event has an `id`, so your on-call tool can drop repeats.
- **It has tests and CI.** There are many tests, recorded log fixtures, and a CI workflow. The README still says "Status: early development".

**Conditions and risks:**
- **Launch sessions through kharos.** It follows only sessions it launched, with `/kharos:run` or by asking Claude in plain words. Sessions started with plain `claude --cloud` or on claude.ai/code will not produce events.
- **Slack needs a workaround.** With the default keychain webhook option, a Slack message goes out only from a hook inside a running Claude Code session. A follower with no Claude Code open sends nothing to Slack. Your on-call `command` output does not have this limit.
  - To get Slack without Claude Code open, set `webhook_env` to your own environment variable. The follower process must have it exported. I did not check whether a detached follower inherits your shell environment, so test this.
  - You can also accept that Slack may lag until the next hook.
- **Your tool must read JSON on stdin and finish within the deadline.** The default is 10 seconds, set with `timeout_s`. The exact event fields are in `docs/states.md` and `src/`. I did not read them, so check them against your tool's parser.
- **Your tool must tolerate repeats and reordering.** Delivery can repeat an event, and events can arrive late.
- **Setup requirements:**
  - Node 22.18 or newer, Claude Code 2.1.323 or newer, `git`, and `gh` logged in.
  - A GitHub repository with the Claude GitHub App installed.
  - `ANTHROPIC_API_KEY` must not be set.
- **Permissions:**
  - Without auto mode, you approve two prompts for every launch, the `create` and the `run`.
  - Don't enable "unblock all" lightly. It starts every session on the account in auto mode and allows prompts inside cloud sessions with no person asked. Choose `as-is` at setup.
  - Cloud sessions that hit a permission prompt wait for you on the session page, which is the case you want to be paged for.
- **Maturity.** It is a young third-party project and not affiliated with Anthropic. It polls the session log every 15 to 60 seconds through headless `claude -p` readers, which uses some plan usage. It also depends on Claude Code internals that may change. Pin a version and run `/kharos:doctor` after Claude Code updates.
- **Do a trial first.** Run one small session (the README's HELLO.md example) with both outputs on. Confirm that Slack and your tool each receive a `needs_you` and a `terminal` event. Also confirm what happens when the laptop sleeps or Claude Code is closed.

**Better fit:** None that I know of for this case. Plain `claude --cloud` or a routine's HTTP trigger can start sessions but cannot report back. Claude Projects and scheduled tasks don't push events to a Slack channel or your own tool. If you only need Slack and the on-call tool for sessions you already launch by hand, kharos can't track those. You would need to launch through kharos or wait for the upstream feature requested in #97450.
