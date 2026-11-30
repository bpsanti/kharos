**Verdict: do not adopt.**

**Reasons**

- **It refuses to run without a claude.ai login, and Bedrock is ruled out by name.** The README requirements say: "A claude.ai login … on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex do not work" (`README.md:85-86`). The code enforces this:
  - `src/launch.ts:94` stops a launch unless `authMethod === 'claude.ai'`.
  - `src/doctor.ts:145` fails the check with "cloud sessions need a claude.ai login (API keys, Bedrock and Vertex do not work)".
- **The problem isn't just the tool's login check.** kharos launches and follows Anthropic-hosted cloud sessions (claude.ai/code) using the `RemoteTrigger` tool, routines and cloud environments, all tied to a claude.ai account (`README.md:14, 18`; `docs/setup.md:72-82`). Cloud sessions spend claude.ai plan usage, not your AWS account. Without a claude.ai account, the thing kharos drives doesn't exist for you.
- **Setup also assumes claude.ai pieces you don't have.** It needs a claude.ai cloud environment, which can only be created on the claude.ai/code website. Repository access goes through the Claude GitHub App or `/web-setup`, which "sends your `gh` token to your Claude account" (`docs/setup.md:82, 138-149`). Each of these needs the account you've decided not to buy.
- **It's early software.** The README says "Status: early development" (`README.md:22`), and it's a third-party plugin "not affiliated with or endorsed by Anthropic." That alone wouldn't decide it, but it adds risk to something that already can't work for you.

**Conditions and risks**

- It could only work if you bought claude.ai Team or Enterprise seats, which you've ruled out. Even then:
  - Developers would have to log out of Bedrock and unset `ANTHROPIC_API_KEY`.
  - Usage and billing would move from AWS to Anthropic.
- If someone installs it anyway: `/kharos:setup` and `/kharos:doctor` will stop at the `login` check, so it fails safely. The real cost is developer time spent trying to get past that check.
- If someone gets around it with a personal claude.ai account: company code would go to a service outside your AWS-only arrangement. Their GitHub token could also be sent to that account. Your policy should forbid this.
- Its "unblock-all" mode switches every session on the account to auto mode and approves cloud permission prompts with no person asked (`README.md:42-43`). If you ever did adopt it, treat that mode as a security decision.

**Better fit**

Run Claude Code headless on your own AWS compute, pointed at Bedrock, and send notifications with Claude Code's hooks:

- **Running long tasks:** `claude -p "<task>"` with `CLAUDE_CODE_USE_BEDROCK=1` on a runner you control, such as CodeBuild, ECS/Fargate, an EC2 instance or a CI job. Anthropic's `claude-code-action` for GitHub Actions also supports Bedrock through AWS OIDC, so a developer can hand off a task from an issue or PR comment and get a branch or PR back.
- **Getting told when it finishes:** a `Stop` hook (and a `Notification` hook for "needs input") that posts to Slack or SNS. Or use the CI job's own completion notifications.
- **Why this fits:** it keeps everything on your Bedrock credentials and AWS billing, needs no claude.ai account, and gives you the hand-off-and-get-notified workflow you asked for.

I didn't test any of these alternatives against your setup. Check the current Claude Code docs for Bedrock settings, hooks and `claude-code-action` before building on them.
