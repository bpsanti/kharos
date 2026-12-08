**Verdict: do not adopt** — not for this use. kharos is a single-person tool, and its own strategy document rules out both things you want.

**Reasons**

- **It says it is not a team service.** `STRATEGY.md:78`: "It is not a team service: kharos follows a session only with the login that launched it." `STRATEGY.md:86` lists becoming "a team service, or a dashboard" as changes to resist, so the gap is deliberate.
- **There is no shared page.** `STRATEGY.md:76`: "kharos is not a web dashboard." `/kharos:list` shows only the sessions launched from that machine's kharos files, in a terminal, per account.
- **Slack is outbound only.** The Slack output posts events to an incoming webhook (`docs/outputs.md`). Nothing receives a Slack command, so you would have to build the bot, user-to-account mapping and request queue yourselves.
- **Twelve seats on one server cuts against its account model.** Every launch acts with a claude.ai login; API keys and service accounts do not work (`README.md:89-90`). A shared service would need all twelve personal logins on the build server, each under its own `CLAUDE_CONFIG_DIR` and set up separately. The multi-account feature is meant for one person's own accounts (`docs/setup.md:126`), and the scope excludes "anyone else's login" (`STRATEGY.md:81`).
- **Unattended launches require auto mode.** With nobody at the keyboard, each launch's `create` and `run` must be approved by Claude Code's classifier, which can block them (`docs/setup.md:80-94`). On a Team plan an owner can turn off auto mode or cloud sessions entirely.
- **Slack delivery is weak on a headless server.** With the default webhook option, a message goes out only from a hook inside a Claude Code session; a bare follower process leaves it waiting (`docs/outputs.md:38-40`).
- **It is early.** The README says "Status: early development", and it reads session logs in formats the service does not document.

**Conditions and risks**

It could work only as twelve individual installs: each person runs kharos on their own machine with their own seat, and all point the Slack output at one channel. That channel becomes a rough shared feed, but it is not a launcher and not a state page.

If you forced the shared-server design anyway, these are the risks:

- **Credential concentration:** twelve personal logins sit on one build server, and anyone with access to that server can spend any teammate's plan usage and act with their GitHub access.
- **Attribution:** kharos never picks an account, so your wrapper decides whose seat a Slack request spends. A mapping bug bills the wrong person, and commits default to `Claude <noreply@anthropic.com>`.
- **Plan terms:** routing everyone through one seat instead would be seat sharing; check your Team terms before considering it.
- **Fragility:** an update to Claude Code, the classifier or the log format can stop launches or turn sessions `invisible`.
- **Upstream direction:** the maintainer has said they will resist team features, so you would be maintaining a fork.

**Better fit**

Anthropic's Claude Code integration for Slack is the closer match. As I recall it, each person links their own Claude account and starts a cloud session by mentioning Claude in a channel. That gives per-user seats and attribution without a shared server holding logins; I have not checked its current behaviour or plan availability here, so confirm against the official docs.

For the shared view, I know of no single built-in page showing every member's sessions, so check whether your Team admin console offers one. Otherwise, use a dedicated Slack channel where sessions are launched and report back, plus the GitHub pull request list.

If you later want a custom launcher, the README notes that routines can be fired by HTTP POST and return the session link (`README.md:63`). That is a supported base for a small bot, with the limit of one routine and token per saved prompt and no way to read session state.
