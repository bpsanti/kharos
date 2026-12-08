**Verdict:** do not adopt — not for this use.

**Reasons:**
- **It rules out your use case in its own scope statement.** `STRATEGY.md` says kharos "is not a team service", "is not a web dashboard", and "follows only sessions launched from its own login". It tells maintainers to resist any change that turns it into a team service or dashboard, so the gap will not close upstream.
- **There is no all-team view.** State is kept per Claude account, keyed by a hash of organization plus login (`src/account.ts:41`). `kharos list` shows one account's sessions, and only the ones kharos itself launched.
- **Slack is outbound only.** The Slack output posts events to an incoming webhook (`docs/outputs.md`). Nothing receives a slash command, so you would write that service yourselves.
- **Launching for "anyone" does not fit its model.** A launch needs a Claude Code session logged in as a claude.ai user, and the design principle is that the person fires each launch or explicitly authorizes it.
- **Unattended launches need auto mode.** From a server, each launch runs `claude -p --permission-mode auto`, and Claude Code's classifier can block either of the two launch calls. Permission prompts inside a session can only be answered on the session page, unless you turn on unblock-all, which allows them with nobody asked.
- **It is immature.** The README says "Status: early development", and it is not affiliated with Anthropic.

**Conditions and risks:** to force it to work you would have to choose one of two setups, both poor.
- **Twelve logins on the build server.** Each person's claude.ai login would sit in its own `CLAUDE_CONFIG_DIR`, with one kharos home and one setup per account and repository. You would still build the Slack receiver, the user-to-account routing and the page that merges twelve `kharos list` outputs. The risk is twelve personal credentials on a shared machine, where anyone with access to the server can act as any teammate.
- **One shared login.** Every session would spend one seat's usage and belong to one person on claude.ai, so teammates could not open or answer "their" sessions. You would hit that seat's limits, and you should check whether your plan terms allow sharing a seat this way.

In either setup:
- Each state read is a small headless Haiku call.
- State detection depends on undocumented log formats, which degrade to `invisible` when they change.
- Followers must be kept alive (`kharos health` from cron).
- An organization owner must leave cloud sessions and scheduled tasks enabled.

**Better fit:** Anthropic's Claude app for Slack, which can start Claude Code cloud sessions from a mention. I am going from memory here, not from anything in this directory, so confirm the current docs for availability on Team and for what it posts back.
- **Why it fits:** each person links their own seat, so sessions run under their own account and usage, with no shared server and no stored credentials. Progress and the pull request link come back in the Slack thread.
- **The shared page:** I don't know of a built-in page showing every member's sessions. A dedicated Slack channel where all launches happen is the closest ready-made thing.
- **If you need a real dashboard:** build a small page from GitHub pull requests and branches.
- **Where kharos does fit:** one person who wants to launch and follow their own cloud sessions from a terminal or script.
