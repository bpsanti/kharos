Verdict: **Do not adopt.**

**Reasons:**
- **It needs a claude.ai login, and you have none.** The README's Requirements section says it needs "a claude.ai login (`claude auth status`) on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex do not work." Your company uses Claude only through Bedrock and won't buy a claude.ai plan, so the first requirement fails.
- **The code enforces this, so there is no workaround.**
  - `src/launch.ts:91-95` refuses to launch if `ANTHROPIC_API_KEY` is set or if the login method isn't `claude.ai`.
  - `src/doctor.ts:144-145` fails the check with "cloud sessions need a claude.ai login (API keys, Bedrock and Vertex do not work)".
  - `/kharos:setup` can't finish for the same reason.
- **The cloud side runs on claude.ai too.** Sessions run on claude.ai/code and are launched through the `RemoteTrigger` tool, which exists only for claude.ai accounts. The cloud environment is created only on claude.ai/code, because no CLI or API creates one (`docs/setup.md:82`). Session links also point to claude.ai. None of this uses your AWS credentials.
- **The tool is built for individuals on personal plans.** `STRATEGY.md:8` says it serves "one person running cloud sessions on their own claude.ai plan". Even with an account, the cloud work would be billed as claude.ai plan usage, outside your Bedrock billing and controls.
- **It is early development.** The README status says "early development", and it is not affiliated with Anthropic.

**Conditions and risks:**
- It would only work if the company bought claude.ai Team or Enterprise seats for each developer, which you've ruled out. That would also move cloud-session work off your AWS agreements.
- Developers might log in with personal claude.ai accounts to try it. That would send company repository code to accounts outside company control. Setup's `/web-setup` option also sends a developer's `gh` token to their Claude account. Forbid this.
- Another risk is having the tool installed but unusable. Developers could waste time on setup and then hit the hard login failure.

**Better fit:** I only read this directory, so the following is general knowledge, not something I verified.
- The closest fit is to run Claude Code against Bedrock on infrastructure you control. Examples are an EC2 instance, an ECS task or a CI runner (GitHub Actions or CodeBuild). It would run headless (`claude -p`) with the instance or task role, using Claude Code's Bedrock setting (`CLAUDE_CODE_USE_BEDROCK=1`).
- Long tasks then stay in your AWS account under your own IAM, logging and billing.
- For completion notices, have the job post to SNS, Slack or email when it exits. A Claude Code `Stop` hook or a final step in the pipeline can do this. Have the job push a branch or open a PR, as kharos does.
- Check the current Claude Code docs for the exact headless and Bedrock options before building this.
