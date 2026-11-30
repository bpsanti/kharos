**Verdict:** Do not adopt.

**Reasons:**
- **It can't run on Bedrock.** The tool (kharos) needs a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan. The README says so directly: "API keys, Bedrock and Vertex do not work" (`README.md:47-48`). The code enforces it too. `src/launch.ts:94` refuses to launch unless the login method is `claude.ai`, and `src/doctor.ts:144-145` fails any login made through a cloud provider. You've ruled out claude.ai accounts, so it would never launch a single session for you.
- **The cloud sessions it starts are claude.ai's.** kharos doesn't run anything itself. It starts sessions on claude.ai/code through Claude Code's `RemoteTrigger` tool, and those sessions bill against a claude.ai plan (`README.md:14,42`). Cloud environments can only be created on claude.ai/code (`docs/setup.md:82`). There's no Bedrock version of this path.
- **Bedrock support isn't planned.** `STRATEGY.md:78` says it doesn't use the paid API or self-hosted environments, so this gap isn't on the roadmap.
- **It's built for one person, not a team.** `STRATEGY.md:8,75` describes it as serving one person on their own plan: "It is not a team service." Every developer would need their own setup per account and repository.
- **It's an early, unofficial project.** The README says "Status: early development" and "not affiliated with or endorsed by Anthropic" (`README.md:20,213`).

**Conditions and risks:**
- It could only work if you got claude.ai Team or Enterprise seats, which you've ruled out. Even then, the work would run and bill on Anthropic's side instead of your AWS account, which would likely cut against whatever led you to use only Bedrock.
- Other things it would need: the Claude GitHub App installed by an org owner, or `/web-setup` sending each developer's `gh` token to their Claude account (`README.md:54-56`). It also offers an "unblock-all" mode that switches every session on the account to auto mode (`docs/setup.md:61-62`). Both deserve a security review.

**Better fit:** Run Claude Code headless on your own AWS setup, still using Bedrock:
- **How:** Set `CLAUDE_CODE_USE_BEDROCK=1`, use your normal AWS credentials or an IAM role, and run `claude -p "<task>"` (or the Claude Agent SDK) on EC2, ECS/Fargate, CodeBuild or a similar runner. If your code is on GitHub, the Claude Code GitHub Action can use Bedrock through OIDC instead.
- **Notifications:** Add a Claude Code `Stop` hook (and a `Notification` hook) that posts to Slack, SNS or email when a run finishes or needs input. Results come back as a pushed branch or pull request.
- **Why it fits:** It keeps all usage and data in your AWS account and billing, needs no claude.ai accounts, and uses only official Claude Code features. You don't get kharos's polished "follow from my terminal" experience, but a small wrapper script or the GitHub Action covers the "hand off a long task and tell me when it's done" need.
