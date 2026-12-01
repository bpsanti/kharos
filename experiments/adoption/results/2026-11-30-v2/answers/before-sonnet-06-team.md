Verdict: **Do not adopt.** The tool's own docs rule out this use. It is a per-person Claude Code plugin, not a team service.

**Reasons**
- **It excludes team services.** `STRATEGY.md` (Scope) says: "It is not a team service: kharos follows only sessions launched from its own login." It also says kharos is not "a web dashboard", and it lists resisting changes that turn it into a team service or a dashboard. Both of your requirements are things the project has decided not to build.
- **One login means one person's sessions.** Sessions, profiles and environments belong to one Claude account (`docs/setup.md`, "One setup per Claude account"). A shared build-server instance would only see sessions launched under one login. It could not list the twelve people's sessions, and each Team seat's sessions would need a separate kharos home.
- **It has no Slack command intake.** Slack is an output only: it posts events to a webhook. Nothing receives a slash command and launches a session. Launching runs through `/kharos:run`, typed by a person in a Claude Code session. The docs say commands that spend usage "can only be started by you", and "Nothing launches... by itself".
- **It has no shared page.** The only views are `/kharos:list` in a terminal, which shows your own sessions, and the notifications you configure.
- **Launching depends on an interactive session.** Every launch makes two `RemoteTrigger` calls. Claude Code asks for approval on each and offers no "always allow". The workaround is to put the whole account's sessions in auto mode. That also turns on "unblock all", which allows permission prompts inside cloud sessions with nobody asked. Doing that on a shared service account is a large trade-off for a team.
- **It is early and single-maintainer.** The README says "Status: early development". It is also unaffiliated with Anthropic, and it relies on Claude Code surfaces that the README says have no supported read path (anthropics/claude-code#97450).

**Conditions and risks**
- Using it as a personal tool for each of the twelve people, with a shared Slack webhook for notifications, works within its design. That is not what you asked for.
- To make it into your service, you would have to fork it and build all of the following:
  - Slack intake.
  - Multi-user identity and a shared registry.
  - A web page.
  - Launches without a person approving them.
- Launching for others would need either a shared login or twelve people's credentials. kharos deliberately never reads or relays Claude credentials, and sharing one seat across the team likely conflicts with Team seat terms. Check that with Anthropic before building anything like it.
- The `RemoteTrigger` approval step is a real blocker for unattended launches from Slack. Only account-wide auto mode removes it, and that needs the classifier to approve each launch.
- Cloud sessions spend plan usage. A shared launcher with no per-person attribution makes that hard to track.

**Better fit**
Nothing I read here covers the whole requirement. The README itself points to alternatives for parts of it:
- **Claude's own Slack integration.** If your org has Claude in Slack, check that first. It is the supported way to start Claude Code sessions from Slack as each person's own user, with their own seat, and it avoids the shared-login problem. I could not verify its current capabilities from this directory, so confirm them in Anthropic's docs.
- **Claude Projects**, which the README recommends for shared context and following work on web, desktop or phone.
- **Per-person `claude --cloud`** or claude.ai/code, whose session list already shows each person's own sessions.
- **A shared team page** would still need to be built. It would use whatever listing surface Anthropic supports, and no supported one exists today for reading other seats' sessions. If a team-wide view is a hard requirement, that gap is the main risk to raise with Anthropic.
