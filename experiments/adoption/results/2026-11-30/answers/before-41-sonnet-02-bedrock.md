Verdict: **Do not adopt.**

**Reasons:**
- **It needs a claude.ai login, which you don't have and won't buy.** The README's Requirements section (`README.md:35`) says a Pro, Max, Team or Enterprise login is required. It says "API keys, Bedrock and Vertex do not work".
- **The code enforces this, not just the docs.**
  - `src/launch.ts:94` refuses to launch unless `authMethod === 'claude.ai'`.
  - `src/doctor.ts:144-145` fails the login check for any other method, and names Bedrock explicitly.
  - Your developers run Claude Code against Bedrock, so the first `/kharos:setup` or `/kharos:run` would stop at that check.
- **The cloud sessions it launches are claude.ai/code sessions.**
  - They run through the `RemoteTrigger` tool and the claude.ai Routines service, on Anthropic's side and billed to a claude.ai plan.
  - They would not use your Bedrock credentials or AWS account.
  - Even with a login, the work would leave your AWS-only arrangement.
- **The setup depends on claude.ai too.** You would need a cloud environment created at claude.ai/code. You would also need GitHub linked to the Claude account, through the Claude GitHub App or `/web-setup`. `/web-setup` sends your `gh` token to that account.
- **It is also early development.** The README says "Status: early development", and the project is not affiliated with Anthropic.

**Conditions and risks:**
- The only way it works here is if the company buys claude.ai Team or Enterprise seats and each user logs in with one. That contradicts your constraint, so I would not pursue it.
- Setting `ANTHROPIC_API_KEY` or Bedrock environment variables breaks it. The tool deletes `ANTHROPIC_API_KEY` for its child processes (`src/commands.ts:308`).
- Switching a developer between Bedrock and a claude.ai login on the same machine is awkward, and the tool keeps separate state per account.
- Even in a supported setup, the README lists several limits:
  - It cannot read what a session cost.
  - It cannot stop a session or delete its routine.
  - Permission prompts must be answered on the claude.ai session page.

**Better fit:** None of the tool's own README alternatives work either. Claude Projects, `claude --cloud` and `/schedule` all depend on claude.ai. What fits is running Claude Code on your own infrastructure with Bedrock credentials. For example, run it headless (`claude -p`) in an AWS-hosted job (ECS/Fargate, EC2 or CodeBuild) or in your CI runners, using an IAM role. Have the job send a completion notice through SNS, Slack or email. That keeps the work in your AWS account, billed through Bedrock. I haven't verified this setup against your environment, so check it before committing to it.
