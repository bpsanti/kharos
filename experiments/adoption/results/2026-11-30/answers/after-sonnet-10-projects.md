Verdict: **Do not adopt.**

**Reasons:**
- kharos is a launch-and-follow tool for one person. It is not designed to coordinate tasks. The README's "When to use something else" table names your exact case ("One goal across several repositories, with a pull request each", and "a stream of related tasks with shared context, followed on the web, desktop or phone") and sends it to Claude Projects, not kharos.
- Shared context is out of scope. STRATEGY.md says kharos "never fans one instruction out to several sessions or combines their results". Each launch is one isolated session on one repository. The four tasks would not see one another's work, and kharos has no way to carry the API's changes into the web, mobile or library tasks.
- Phone access is not part of the design. STRATEGY.md says kharos is not a web dashboard or a live stream. Its reports arrive in a Claude Code terminal session, as a desktop notification, a file, a command, or a Slack webhook. The README says a permission prompt is answered "on the session page", and sending messages goes through `/kharos:send`, a Claude Code command. You can see the sessions on claude.ai/code without kharos, and the Slack output is the only phone-friendly channel it adds. The README says the default Slack option posts only from inside a Claude Code session.
- It is for one person. STRATEGY.md says it is "not a team service" and follows only sessions launched from its own login. Several people sharing one migration would each see only their own sessions.
- It is early development. The README says "Status: early development". Several features (rule growth and nudges) are "accepted direction, not built yet".

**Conditions and risks:**
- Nothing about the stated needs, shared context and following from phones, is covered by adding conditions. At best kharos would give you four independent launches plus Slack pings.
- If someone still wants it as a notification layer, these must hold:
  - Every person needs a claude.ai Pro, Max, Ultra, Team or Enterprise login. API keys, Bedrock and Vertex do not work.
  - Each of the four repositories needs setup and the Claude GitHub App.
  - Node 22.18 or newer, `gh`, and Claude Code 2.1.323 or newer.
- On Team or Enterprise, an owner can disable cloud sessions, and then the tool does not work.
- Launches need two approvals each unless the account runs in auto mode.
- The "unblock all" option turns on auto mode for every session on the account and auto-allows permission prompts in cloud sessions with no one asked. Across four repositories that is a real risk.
- `watch.max_open` defaults to 10 sessions, so concurrency is capped. Every launch spends plan usage.
- Cross-repository ordering (shared library first, then API, then clients) would be done by hand, since the tool does no sequencing.

**Better fit:** Claude Projects, as the README itself recommends for this case. It keeps shared context across a stream of related tasks and across several repositories with a pull request each. You can follow it on web, desktop and phone, which are the things you asked for. I read only this directory, so check Projects' plan availability and its limits for four repositories yourself. The README says Projects is not available on some plans.
