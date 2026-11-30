**Verdict:** Do not adopt.

**Reasons:**
- **It can't work with how you sign in.** kharos starts claude.ai/code cloud sessions, and its README requirements (`README.md:35`) say you need "a claude.ai login on a Pro, Max, Team or Enterprise plan. API keys, Bedrock and Vertex do not work." The code enforces this: `/kharos:doctor` fails any login made through Bedrock (`src/doctor.ts:145`). Since nobody at your company has a claude.ai account and you won't buy one, no setting or workaround gets past this.
- **The cloud sessions belong to Anthropic's consumer and team product, not your AWS account.** kharos works by calling Claude Code's built-in `RemoteTrigger` tool, which only appears when you're logged in to claude.ai. Sessions run on Anthropic's cloud machines and use claude.ai plan usage (`README.md:315`), not your Bedrock quota or billing. Even with an account, this would move usage outside the AWS-only setup you've chosen.
- **Its other requirements assume claude.ai too.** Each claude.ai account has to set up a cloud environment on claude.ai/code. GitHub access goes either through the Claude GitHub App, which an org owner must install, or through `/web-setup`, which sends a developer's `gh` token to their Claude account (`docs/setup.md:146-149`). Both mean giving Anthropic's hosted service access to your code, which a Bedrock-only setup is presumably avoiding.
- **It's an early, third-party project.** The README says "Status: early development" and "not affiliated with or endorsed by Anthropic." It also comes with a lot of moving parts: background follower processes, a launch queue, and an optional "unblock all" mode that turns on auto mode for every session on an account.

**Conditions and risks:**
- It would only work if every developer had a claude.ai Pro, Max, Team or Enterprise login and kept `ANTHROPIC_API_KEY` unset. You've ruled that out, so there are no conditions under which it works here.
- If someone tried it anyway, setup would fail at the `login` check. The bigger risk is someone getting it working by signing up for a personal claude.ai account and sending a work `gh` token to it through `/web-setup`. That would put company code and credentials outside your AWS setup.

**Better fit:** Run long tasks on your own AWS-backed infrastructure, with Claude Code pointed at Bedrock:
- **Headless Claude Code on machines you control** (EC2, ECS/Fargate, CodeBuild, or a CI runner). Run `claude -p "<task>"` with `CLAUDE_CODE_USE_BEDROCK=1` and an IAM role for credentials. For the "tell us when it's done" part, use Claude Code's own hooks: a `Stop` or `Notification` hook can post to Slack, SNS or email. Your existing Bedrock setup, billing and data path stay the same.
- **Claude Code GitHub Actions** (`anthropics/claude-code-action`), if your code is on GitHub. It can authenticate to Bedrock through GitHub OIDC with an AWS role. The job's own status and notifications tell you when a task finishes, and the work comes back as a branch or pull request.
- **The Claude Agent SDK**, if you want a custom orchestrator. It also supports Bedrock.

None of these needs a claude.ai account. Before you commit to one, check the current Bedrock setup steps in Anthropic's Claude Code docs for the version you run. I took these options from general knowledge, not from anything in this directory.
