**Verdict: do not adopt.**

**Reasons**
- kharos only works with a claude.ai login. Its README lists the requirement as "A claude.ai login (`claude auth status`) on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex do not work." Your team has no claude.ai account and will not buy one, so the tool cannot run for you.
- Bedrock is the reason it fails, not a missing setting. Your developers' `CLAUDE_CODE_USE_BEDROCK` setup is the path kharos rejects, and its doctor check fails on "logged in with an API key or a cloud provider."
- Its cloud sessions run on claude.ai/code and are started through the `RemoteTrigger` tool, which acts with the claude.ai login. Your AWS credentials are not used anywhere in the design, so there is no route for the tool to fall back on.
- Its `/kharos:setup` and `/kharos:run` flow also needs a GitHub connection to Claude and a cloud environment on claude.ai/code. Neither exists for your account.

I checked the repository's README, `docs/setup.md`, and a search across its docs and code. I did not run the tool, since the login check would fail before any launch.

**Conditions and risks**
- None of these would make it work for you as it stands. It would need a claude.ai account per developer, which you have ruled out, and Anthropic would have to add Bedrock support, which the README does not promise.
- If someone enables it anyway, the "unblock all" option sets every session on the account to auto mode and allows permission prompts in cloud sessions with no person asked. That is a real risk even for users who do have accounts, and it would apply on your Claude Code settings if you turned it on.
- The launch-approval flow and the cloud-session model depend on claude.ai features that may change, so the tool's own docs call it "early development."

**Better fit**
Run the long tasks on your own infrastructure with the Bedrock credentials you already have. Claude Code's headless mode (`claude -p`) works with Bedrock, so a job can be started from a script, a CI runner, or a scheduled AWS job, and the script can report when it ends.
- Start the job with `claude -p "<task>"` under your Bedrock environment, on a machine or container that holds the AWS credentials.
- Have the job write its result to a log or branch and send you a notification when it exits, for example through an SNS topic, a Slack webhook, or a CI job's failure/success alert.
- Scope the AWS role to the Bedrock models and the repositories the task needs, and set Claude Code's permission rules explicitly for unattended runs.

I have not verified the exact Bedrock setup flags for your Claude Code version, so check them against your installed release before rolling this out.
