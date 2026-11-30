Verdict: do not adopt.

**Reasons:**
- **It needs a claude.ai login, which you don't have and won't buy.** The README's requirements (`README.md:85-86`) say it needs a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan. They also say "API keys, Bedrock and Vertex do not work." `/kharos:doctor` fails the `login` check when the auth method isn't claude.ai (`src/doctor.ts:144-145`). Setup's only fix is `claude auth login` with a claude.ai account (`README.md:145`).
- **The cloud sessions it launches are claude.ai/code sessions.** kharos launches them through Claude Code's `RemoteTrigger` tool, which depends on the claude.ai account. `STRATEGY.md:78` says it "does not use the paid API... or anyone else's login," so there is no Bedrock path in the design.
- **The setup steps all run through claude.ai.** The GitHub connection (`/web-setup`, claude.ai/connect-github), the cloud environment (created on claude.ai/code, `docs/setup.md:82`), and the usage and cost view (`docs/commands.md:86`) all need that account.
- **It is built for one person on their own plan.** `STRATEGY.md:8` and `STRATEGY.md:75` say it is not a team service and follows only sessions launched from its own login. That doesn't match a company-wide Bedrock rollout.
- **It is early development software** (`README.md:22`).

**Conditions and risks:**
- The only way it works here is if the company buys claude.ai Team or Enterprise seats, which you've ruled out. A personal claude.ai login would also go against your Bedrock-only policy.
- Setting `ANTHROPIC_API_KEY` doesn't help, because kharos refuses it. Bedrock credentials don't help either.
- "Unblock all" mode turns on auto mode for every session of the account and auto-allows permission prompts in cloud sessions (`README.md:43`). That is a security trade-off you would want to review even if the tool did fit.
- Your code would be pushed to GitHub and run in Anthropic's cloud under a claude.ai account. That is a different data path from Bedrock inside your AWS account, so your compliance team would likely object.

**Better fit:** Run the long tasks inside your own AWS account, so everything stays on Bedrock.
- Run Claude Code headless (`claude -p`) on an EC2 instance, an ECS or Fargate task, or a CI runner. Give it a Bedrock IAM role, which is the same auth your developers already use.
- Have it push a branch or open a PR when it finishes.
- Send the completion notice through SNS, Slack or email, or through the CI system's own notifications.
- Use a Claude Code `Stop` hook, or a wrapper script that posts when the process exits.
- I haven't evaluated a specific off-the-shelf product for this, but the pieces are standard.
