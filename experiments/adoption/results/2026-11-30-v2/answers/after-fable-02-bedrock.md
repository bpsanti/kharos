**Verdict:** do not adopt.

**Reasons:**
- **It requires exactly what you have ruled out.** The README's requirements list a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan, and state that "API keys, Bedrock and Vertex do not work".
- **The code enforces this, so it is not just a documentation caveat.** `src/launch.ts:94` refuses any launch unless the login method is `claude.ai`, and `src/doctor.ts:144` fails the login check with a message naming Bedrock.
- **There is no workaround to configure.** kharos only drives Claude Code cloud sessions on claude.ai/code, through the `RemoteTrigger` tool, which exists only for claude.ai accounts. `STRATEGY.md` explicitly excludes the paid API, self-hosted environments and other vendors' cloud agents.
- **It is not built for a company.** The strategy describes it as serving "one person running cloud sessions on their own claude.ai plan" and says it is "not a team service". The README marks it "early development", and it is not affiliated with Anthropic.
- **It would move your code and usage outside AWS.** Sessions run on Anthropic's cloud, billed to plan usage, with repository access through the Claude GitHub App or a `gh` token sent to a Claude account. That bypasses the Bedrock arrangement you chose.

**Conditions and risks:**
- **What would have to hold:** every developer who launches sessions would need a claude.ai account on a paid plan, cloud sessions enabled, GitHub connected on the Claude side, and a cloud environment created on claude.ai/code. That contradicts your stated constraint, so no condition makes it work here.
- **If someone tries anyway:** setup and every launch fail at the login check. Getting past it means a developer signing in with a personal claude.ai account, which puts company code on an account you don't manage.
- **If your policy ever changed:** unattended launches depend on auto mode, and the "unblock all" option switches every session of the account to auto mode and answers cloud permission prompts with no person asked. It also relies on undocumented log formats, which the project itself isolates behind fixtures because they can change.

**Better fit:** run the long tasks headless on your own AWS compute. Nothing in this directory provides that; it is my recommendation from general knowledge, and I have not tested it in your setup.
- **How:** run `claude -p "<task>"` with `CLAUDE_CODE_USE_BEDROCK=1` and an IAM role, on CodeBuild, ECS/Fargate, an EC2 runner, or your CI system. Have the job push a branch or open a pull request when done.
- **Notification:** use the job's own completion event (for example EventBridge to SNS or Slack, or your CI system's notifications).
- **Why it fits:** it keeps credentials, billing and code inside AWS, needs no claude.ai account, and gives you "hand off a long task and be told when it finishes" from the terminal.
- **What you give up:** kharos's mid-run messaging and permission-prompt alerts. You would need to scope each job's permissions up front (allowed tools or a permission mode) so it does not stall on a prompt nobody sees.
