Verdict: do not adopt.

Reasons:
- **Shared context is the opposite of what kharos does.** It launches each task as its own isolated cloud session and says it "never fans one instruction out to several sessions or combines their results" (STRATEGY.md, Scope). Four PRs that need to know about each other's API changes, schema, or shared-library version would have to be passed between sessions by hand.
- **The phone requirement isn't met.** Follow-up runs in a Claude Code process on your machine (`kharos wait` in a follower agent, or a detached process started from a shell). Its notices go to desktop notifications, a file, a command, or Slack. Slack only posts from inside a Claude Code session with the default webhook option (docs/outputs.md). Nothing in the docs delivers to a phone, and kharos is explicitly "not a web dashboard" (STRATEGY.md).
- **It is built for one task per launch.** Each launch needs its own routine and its own setup per repository (`/kharos:setup` is "once per Claude account and repository"). Four repositories means four setups and four routines, with no shared thread linking them.
- **The tool is early.** The README says "Status: early development," and it depends on a Claude Code feature that the authors say has no supported headless read path (anthropics/claude-code#97450).
- **Cost and permissions.** Each launch spends plan usage. Unblock all turns on auto mode for the whole account, which a migration spanning four repos shouldn't need.

Conditions and risks:
- Not applicable, since I recommend against adopting it. If you ever use it anyway, the risks are: plan usage spent on launches that fail partway through a migration, a follower that stops when your local Claude Code closes (so nothing reports on a phone), and unblock all changing permissions account-wide.

Better fit: Claude Projects. kharos's own "When to use something else" table lists it for "a stream of related tasks with shared context, followed on the web, desktop or phone" and "one goal across several repositories, with a pull request each," which describes this migration exactly. I took that from the README and did not check Claude Projects' current features myself, so confirm it does what you need before committing. Also, `claude --cloud` or claude.ai/code can run each repository's task on its own, if you don't need the shared context.
