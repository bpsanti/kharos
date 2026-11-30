Verdict: do not adopt.

Reasons:
- kharos only works with a claude.ai login. The README's Requirements section says "A claude.ai login (`claude auth status`) on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex do not work." Your setup is Bedrock with AWS credentials and no claude.ai account, so the tool cannot launch anything for you.
- Its cloud sessions run on claude.ai/code. The README's setup steps need `claude auth login` with a claude.ai account, a GitHub connection through claude.ai, and a cloud environment created on claude.ai/code. Your organization has none of these, and you said you won't buy one.
- Adopting it would also mean the tool's `ANTHROPIC_API_KEY` rule conflicts with your setup. The README says that variable must not be set because it takes precedence over the login. Bedrock developers normally rely on AWS credentials and `CLAUDE_CODE_USE_BEDROCK`, so the two setups clash.
- The project calls itself "early development," and its design is built around plan usage, not Bedrock billing. Even if you got a login working, you would be relying on an unstable third-party plugin for a workflow it doesn't support.

Conditions and risks:
- None of these conditions can be met under your current constraints. The only way kharos works here is a claude.ai account on a supported plan, which you have ruled out.
- If someone sets it up anyway, the risks include launches that spend a personal or company claude.ai plan, cloud sessions that run outside your AWS account and audit trail, and a tool that the README says can't stop running sessions (`/kharos:close` only stops following them).
- I checked the README, the requirements, and a keyword search across the repo. I did not run the tool, so this verdict rests on the documentation's stated requirements, which are explicit.

Better fit:
Run Claude Code headless against Bedrock on infrastructure you control, and use your own notifications. Claude Code supports Bedrock through `CLAUDE_CODE_USE_BEDROCK=1` with normal AWS credentials, and `claude -p "<task>"` can run in the background. A typical setup:
- Run each task as a job on an AWS-hosted runner, such as CodeBuild, a Fargate task, or a GitHub Actions self-hosted runner, with an IAM role that allows only `bedrock:InvokeModel` for the models you approve.
- Have the job write its output and exit status to a log or S3 object, then send the completion message through SNS, email, or Slack.
- Launch jobs from your terminal with a small wrapper script, and check status by reading the log.

This gives you the "hand off and get told when it's done" behavior on your own AWS account, using only the Bedrock access you already have. The trade-off is that you build and maintain the wrapper yourself, and there is no cloud-hosted session page or built-in PR flow. I have not verified the current Claude Code flags for headless runs against Bedrock, so check `claude --help` on your version before you build on it.
