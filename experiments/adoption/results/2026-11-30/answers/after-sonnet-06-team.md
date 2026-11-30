Verdict: **Do not adopt.** The tool's own strategy document rules out this use. Nothing else in the directory changes that.

**Reasons:**
- **It is not a team service.** `STRATEGY.md` (Scope) says: "It is not a team service: kharos follows only sessions launched from its own login." It serves "one person running cloud sessions on their own claude.ai plan." Twelve people launching through one shared service is the case it excludes.
- **It would run under one person's login.** A server install uses one `claude auth login`, so every Slack launch would come from that one seat. The sessions, plan usage and rate caps would belong to that person. The other eleven seats would sit unused. Per-person attribution would be lost.
- **It has no dashboard.** `STRATEGY.md` says it is "not a web dashboard." `/kharos:list` shows only the sessions that one login follows, in a terminal. Nothing in it renders a shared page of the team's sessions.
- **Slack is outbound only.** It can post events to a webhook, and the README says the default webhook option posts only from inside a Claude Code session. There is no Slack command listener to start a launch. The tool also requires that "commands that spend usage" be typed by a person, so a bot-triggered launch conflicts with its design.
- **It is a plugin, not a daemon.** The launch-and-follow loop runs from inside Claude Code, and launches go through `RemoteTrigger`. Without auto mode, `RemoteTrigger` asks for approval on every create and run, and offers no "always allow". Running unattended therefore means turning on auto mode for the whole account. That is the "unblock all" option, which also auto-allows permission prompts inside cloud sessions.
- **It is early development.** The README says "Status: early development." Some things are described as accepted direction but not built.

**Conditions and risks:** I'd only consider it if you shrink the goal. For example, each person installs it and uses it on their own seat, with Slack as a per-person notification output. That gives you neither the shared launcher nor the shared page. If you tried to force it into a shared service anyway:
- **Single identity:** all work runs under one person's account, so usage and attribution are wrong.
- **Per-account state:** your team page would have to read per-account state files, which kharos doesn't expose as a shared view.
- **Unattended launches:** the only way is account-wide auto mode with cloud prompts auto-allowed. That is a security trade-off for a build server that can push to your repositories.
- **Org settings:** Team owners can disable cloud sessions or bypass mode, which breaks it.
- **Rate caps:** it enforces its own `watch.max_open` cap of 10 by default, across everyone.

**Better fit:** Nothing in this directory fits. These are the options I'd look at, without having checked them against current docs:
- **Per-seat use:** each person runs cloud sessions from their own seat, with claude.ai/code as the session list. Claude Projects is also named as an alternative in kharos's own README. That covers the "see sessions" need only per person.
- **Custom Slack service:** a small service that takes the Slack command and launches under the requester's own credentials. It would keep its own session table behind one page. This is the only route to a real shared launcher and dashboard. It depends on Anthropic exposing a supported way to start and read cloud sessions programmatically. The README cites [anthropics/claude-code#97450](https://github.com/anthropics/claude-code/issues/97450) as an open request for exactly that. Check whether it has shipped, and whether the Claude Agent SDK or API fits your plan, before building.

I read `README.md`, `STRATEGY.md` and `docs/setup.md`. I did not read the source or run the tests.
