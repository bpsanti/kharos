**Verdict:** do not adopt.

**Reasons:**
- **It requires exactly what you have ruled out.** The requirements in `README.md` (line 86–87) say: "A claude.ai login … on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex do not work."
- **Its own setup check would fail on your machines.** The `login` check in `docs/setup.md` fails when the user is "logged in with an API key or a cloud provider", and the only fix it offers is `claude auth login` with a claude.ai account.
- **The cloud sessions it launches are not Bedrock sessions.** It starts claude.ai/code sessions that spend claude.ai plan usage, in an environment created on claude.ai. Even if it ran, the work would not go through your AWS account.
- **It is built for one person, not a company.** `STRATEGY.md` says it serves "one person running cloud sessions on their own claude.ai plan" and that it "is not a team service". It also rules out "the paid API, self-hosted environments", so Bedrock support is not a direction the project is heading.
- **It is immature.** The README states "Status: early development" and that it is not affiliated with Anthropic.

**Conditions and risks:**
- **What would have to hold:** every developer using it would need a claude.ai subscription login, with cloud sessions enabled and GitHub connected to that Claude account. That contradicts your stated policy, so there is no configuration that makes it work here.
- **Data path if someone tries anyway:** code and prompts would flow through claude.ai and the Claude GitHub App (or a `gh` token sent to the Claude account), outside your AWS agreement and controls.
- **Environment conflict:** it requires `ANTHROPIC_API_KEY` to be unset and a claude.ai login to be active, which is at odds with a terminal set up for Bedrock.
- **Permission trade-off:** its "unblock all" mode switches every session of the account to auto mode and answers prompts in cloud sessions with no person asked.

**Better fit:** run Claude Code headless (`claude -p`) against Bedrock on compute you own, and notify from the job itself. I have not checked this against your setup, and it is my suggestion from general knowledge, not something in this directory.
- **Where to run it:** a CI runner or an AWS job (CodeBuild, ECS/Fargate), using your existing AWS credentials. If your code is on GitHub, the Claude Code GitHub Action supports Bedrock and returns work as a branch or pull request.
- **How to be told it finished:** have the job post to Slack, SNS or email when it exits, or use a Claude Code `Stop` hook to do the same.
- **Why it fits:** it stays on Bedrock, needs no claude.ai account, and gives you the same shape of result — hand off a long task, get a notification and a pull request.
- **What you give up:** kharos's mid-run messaging and its tracking of whether a session is waiting on you. You would have to build any of that yourselves.
