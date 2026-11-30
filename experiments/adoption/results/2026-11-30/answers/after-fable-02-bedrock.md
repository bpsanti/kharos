**Verdict:** do not adopt.

**Reasons:**
- **It refuses Bedrock outright.** The README requirements say "A claude.ai login … on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex do not work" (`README.md:85-86`).
- **The refusal is enforced in code, not just documented.** A launch throws unless `claude auth status` reports the `claude.ai` auth method (`src/launch.ts:94`), and the doctor check fails with "cloud sessions need a claude.ai login (API keys, Bedrock and Vertex do not work)" (`src/doctor.ts:144-145`).
- **What it drives does not exist for you.** kharos only launches and follows Claude Code cloud sessions on claude.ai/code, through the `RemoteTrigger` tool. Those sessions, their environments and their GitHub connection all belong to a claude.ai account and spend its plan usage, not your AWS account.
- **The project rules out your setup.** `STRATEGY.md:78` says it "does not use the paid API, self-hosted environments, or anyone else's login", so a Bedrock backend is not something to expect later.
- **It is not built for a company.** It "serves one person running cloud sessions on their own claude.ai plan" and "is not a team service" (`STRATEGY.md:8`, `STRATEGY.md:75`). The README also marks it "early development" and unaffiliated with Anthropic.

**Conditions and risks:**
- **The only way it works is the one you excluded.** Each developer would need a claude.ai login on a paid plan, cloud sessions allowed by the organisation owner, and the Claude GitHub App or `/web-setup` connecting your repositories to that account.
- **Your code would leave AWS.** Even with those accounts, sessions would run on Anthropic's cloud rather than through Bedrock, which may defeat the reason you chose Bedrock.
- **No workaround should be tried.** It does not accept an API key either: launch refuses to run while `ANTHROPIC_API_KEY` is set, so there is no supported route short of a claude.ai login.
- **Its hands-off mode loosens permissions.** For unattended launches it recommends "unblock all", which starts every session of the account in auto mode and answers cloud permission prompts with nobody asked. That would matter if you ever revisited it.

**Better fit:** run Claude Code headless (`claude -p "<task>"`) with your Bedrock credentials on compute you own, such as a CI job or an AWS container or instance. Have the job notify on exit, through the CI system's notifications or a Slack webhook, and return the work as a branch or pull request. This keeps everything on Bedrock and needs no claude.ai account.

This suggestion comes from my general knowledge of Claude Code, not from anything in this directory, and I have not tested it against your setup. kharos's own "When to use something else" table offers no Bedrock option; every alternative it lists also needs claude.ai.
