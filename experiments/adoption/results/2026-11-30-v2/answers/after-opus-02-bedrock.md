**Verdict:** Do not adopt.

**Reasons:**
- **It won't run with Bedrock.** The requirements say it needs "a claude.ai login … on a Pro, Max, Ultra, Team or Enterprise plan" and that "API keys, Bedrock and Vertex do not work" (`README.md:86-87`). The code enforces this: a launch is refused unless `authMethod` is `claude.ai` (`src/launch.ts:94`), and `/kharos:doctor` fails with "cloud sessions need a claude.ai login (API keys, Bedrock and Vertex do not work)" (`src/doctor.ts:144-145`). Your developers sign in with AWS credentials, so every launch would be blocked.
- **The cloud sessions are a claude.ai service.** kharos starts claude.ai/code sessions using Claude Code's built-in `RemoteTrigger` tool. Those sessions run on Anthropic's infrastructure and count against a claude.ai plan's usage. They are not billed through Bedrock. Even without kharos's own checks, you would need the claude.ai account you've ruled out.
- **Setup also depends on claude.ai.** The cloud environment can only be created on https://claude.ai/code (`docs/setup.md:85`). GitHub access goes through the Claude GitHub App or `/web-setup`, which ties it to a Claude account. Neither step exists for a Bedrock-only setup.
- **It's an early, unofficial project.** It says "Status: early development" and "not affiliated with or endorsed by Anthropic." That's a minor point compared to the ones above.

**Conditions and risks:**
- It could only work here if you bought a claude.ai Team or Enterprise plan, logged developers in with it, and installed the Claude GitHub App on your repositories. You've said you won't buy the plan, so there's no workable configuration.
- If someone tried it anyway, the risks are: work leaving your AWS billing and data boundary for Anthropic-hosted sessions; `ANTHROPIC_API_KEY` or Bedrock settings clashing with the login; and the optional "unblock-all" mode switching every session on the account to auto mode and auto-approving prompts inside cloud sessions (`README.md:43-44`).

**Better fit:** Run Claude Code headless on your own AWS infrastructure, still pointed at Bedrock. Two ways to do that:
- **GitHub Actions:** use Anthropic's `claude-code-action`, which can authenticate to Bedrock through AWS OIDC. A developer starts a long task from an issue or comment and gets the result as a PR or comment, which notifies them.
- **Your own compute:** run `claude -p "<task>"` with `CLAUDE_CODE_USE_BEDROCK=1` on a runner such as CodeBuild, ECS/Fargate or EC2. Add a Claude Code `Stop` hook (and a `Notification` hook if you want) that posts to Slack or SNS when the task finishes or needs input.

Either way, inference stays on your Bedrock account and AWS credentials, with no claude.ai account involved. That's why these fit your case and kharos can't. I didn't test either setup in your environment. Check that the action's current Bedrock options match your AWS setup before you roll it out.
