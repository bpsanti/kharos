**Verdict: do not adopt.**

**Reasons**

1. **The tool's own strategy rules out what you want.** `STRATEGY.md:75` says: "It is not a team service: kharos follows only sessions launched from its own login, and a machine that serves several accounts keeps one kharos home per account." Line 73 says "kharos is not a web dashboard," and line 83 lists turning it into "a team service, or a dashboard" as something to resist. You would be pushing it toward both, against where the project is headed.

2. **Your setup would need everyone's logins on one build server.** kharos only uses a claude.ai login, never API keys (`README.md:35`), and launches under whoever is logged in. A single service launching for twelve people leaves two options:
   - **Everyone shares one login.** This defeats having twelve Team seats, puts all usage on one seat, and probably breaks your plan terms. Every commit would also come from one GitHub credential.
   - **Twelve separate logins on the build server**, one config directory each. That stores twelve personal claude.ai credentials on a shared machine. The project explicitly refuses to use "anyone else's login" (`STRATEGY.md:78`).

3. **It has no way to receive a Slack command.** Its Slack support only sends: it posts events to an incoming webhook (`docs/outputs.md:19,34-38`). Something you would build yourself has to receive the command, work out who sent it, and start `claude -p "/kharos:run …"` under that person's account.

4. **It's built so a person approves each launch at their own terminal.** By default, every launch needs a person to approve it (`README.md:57`). Launching from Slack with nobody at the terminal needs auto mode or "unblock all." Unblock all switches every session on that account to auto mode and can approve every cloud permission prompt (`README.md:259-264`). On a shared server holding twelve people's accounts, that's a big loss of oversight.

5. **It has no shared page of sessions.** State lives in each account's own files (`~/.local/state/kharos/sessions.json`, separated by account, `README.md:298`), and `kharos list` only shows one account. You would have to build a page that merges twelve registries yourself.

6. **It's early and fragile.** The README says "Status: early development." It depends on log formats the service doesn't document. Sessions are tracked by follower processes running on the server, and if those die, tracking lapses. Each launch also leaves a disabled routine that someone has to delete by hand (`README.md:310`).

**Conditions and risks**

If you went ahead anyway, all of these would have to hold:
- One kharos home and one login per person on the server, and your organization accepts that risk.
- An owner allows cloud sessions, scheduled tasks and auto mode for the organization.
- The Claude GitHub App is installed on your repositories.
- You build and maintain the Slack receiver, the mapping from Slack user to account, and the dashboard.

What could go wrong:
- The server holds twelve logins, so compromising it exposes all of them.
- With unblock all on, nobody reviews permission prompts.
- Your extra layers drift from kharos's internal files, which have no stable interface and can change with any update.
- A double-fire bug spends someone's usage. kharos only guards against firing twice for launches it knows about (`README.md:159-160`).
- The page shows stale or wrong states when a follower dies.

**Better fit**

Use Anthropic's own integrations, where each person launches under their own seat:
- **Claude in Slack:** each person starts a cloud session from Slack under their own Team seat. Nothing is centralised and nobody shares logins.
- **claude.ai/code:** each person sees their own sessions there.

For one page showing everyone's sessions, first check whether your Team plan's admin or usage views give you enough. I didn't confirm that a team-wide session view exists. If it doesn't, the safer gap-filler is a small page that collects what each person chooses to report, such as links posted to a shared Slack channel. Even kharos's own table of alternatives (`README.md:22-31`) points away from it for anything other than one person working from a terminal.
