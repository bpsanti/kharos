**Verdict:** Do not adopt.

**Reasons:**
- **The tool's own docs point you elsewhere for both of your needs.** Under "When to use something else", `README.md:73-74` sends two cases to Claude Projects: "a stream of related tasks with shared context, followed on the web, desktop or phone" and "one goal across several repositories, with a pull request each". Those are exactly your two needs. `skills/kharos-guide/SKILL.md:13` and `skills/run/SKILL.md:23` say the same, so the tool would tell you this itself at launch.
- **It doesn't share context between tasks, by design.** `STRATEGY.md:74` says it "is not an orchestrator: it never fans one instruction out to several sessions or combines their results." Each launch is one session on one repository with its own routine. Your four pull requests would run as four separate sessions that know nothing about each other. You would have to pass context between them yourself with `/kharos:send`.
- **It's built for following from a terminal, not a phone.** Reports arrive in a Claude Code terminal session, or go out as a desktop notification, a file, a command or Slack. `STRATEGY.md:73` says it "is not a web dashboard". The only phone-friendly route is Slack, and with the default webhook option it posts only while a Claude Code session is open (`README.md:67`).
- **It's for one person, not a team.** `STRATEGY.md:75` says it "is not a team service: kharos follows only sessions launched from its own login." If more than one of you wants to follow the migration, each person sees only the sessions they launched.
- **It's early development** (`README.md:22`). Setup is per account and per repository, so you would set it up four times, and each launch needs two approvals unless you're in auto mode.

**Conditions and risks** (if you used it anyway):
- One person would have to launch and track all four sessions and relay the migration contract by hand, for example the API shape the web and mobile clients depend on. The likely failure is that the sessions drift apart, such as the shared library and the API disagreeing, and nothing in the tool would catch it.
- The order of merges across the four pull requests would be up to you. The tool never merges anything.
- To get prompts out of the way you might turn on "unblock all". That switches every session on the account to auto mode and approves cloud permission prompts without asking anyone (`README.md:43`). That's a risky trade for a migration that touches four codebases.
- Each launch spends plan usage, and the default cap is 10 open sessions.

**Better fit:** Claude Projects. The kharos documentation names it for both of your cases: related tasks with shared context, one goal across several repositories with a pull request each, and following from web, desktop or phone. One caution: I took this from the repository's own docs and haven't checked it separately. `STRATEGY.md:74` suggests Projects isn't available on every plan, so confirm your plan includes it. kharos would still be worth using later for a single-repo task you want to launch from a script or terminal, or report into Slack. That isn't what you're doing here.
