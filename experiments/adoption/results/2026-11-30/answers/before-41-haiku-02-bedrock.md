Verdict: do not adopt.

Reasons:
- kharos cannot run on your setup. Its README lists the requirement as "A claude.ai login on a Pro, Max, Team or Enterprise plan. API keys, Bedrock and Vertex do not work, and `ANTHROPIC_API_KEY` must not be set." Your developers only have AWS credentials and no claude.ai accounts, and you won't buy one, so the tool's first requirement fails.
- The check is enforced, not just advised. `docs/setup.md` lists a `login` check that fails when the user is "logged in with an API key or a cloud provider," which is exactly how a Bedrock-configured Claude Code would appear. `/kharos:setup` would stop there.
- The tool depends on the claude.ai cloud-session feature (`RemoteTrigger`, GitHub App or `/web-setup`, cloud environments on claude.ai/code). Your Bedrock setup doesn't provide that surface, so there is nothing for kharos to launch into.
- Even with a personal claude.ai login, the tool would bill sessions to a plan rather than your AWS account. That works against your goal of running everything through Bedrock.
- The project calls itself "early development," and its own STRATEGY.md says it is "not a team service" and "follows only sessions launched from its own login." It is designed for one person on one claude.ai account, not for a company's shared Bedrock estate.

Conditions and risks:
- Conditions under which this would change: your company gets claude.ai accounts (which you have ruled out), or the project adds Bedrock support. Neither is true today, so I'd recommend against tracking it as a candidate.
- If someone installs it anyway, the likely failure is at `/kharos:setup`, where the login check fails. A workaround that unsets `ANTHROPIC_API_KEY` or fakes a login would be unsupported and would break the project's "official surfaces only" design. I wouldn't try that.

Better fit:
The need is "start a long Claude Code task, walk away, get told when it's done," and that can be done on your own infrastructure with Bedrock credentials. Options I'd consider:
- Run headless Claude Code (`claude -p "<task>" --output-format json`) as a job on infrastructure you already run, such as a CI runner (GitHub Actions, GitLab CI), AWS CodeBuild, or an ECS/Batch task. Set `CLAUDE_CODE_USE_BEDROCK=1` with the AWS region and the IAM role or OIDC credentials the job already has, so no personal keys are needed. Bedrock access is governed by IAM, which your security team already knows.
- For notifications, have the job post to Slack or email, or publish to SNS, when it exits. The exit code and JSON output give you pass/fail and the final result.
- Use a git branch per task as the handoff: the job pushes its work and opens a draft pull request, which gives reviewers the result without a session to follow.
- Keep the scope narrow at first. Use the repo's permissions config, run each job in a disposable checkout, and set a timeout and a budget cap in the job. Long unattended runs are where the risk is, and you'll want to see how the agent behaves on a low-stakes task before trusting it with more.
- If you want the Agent SDK instead of the CLI, it also supports Bedrock through the same environment variables and fits a small job runner better than custom shell glue.

I haven't verified current Bedrock support details or the exact flags against the Claude Code version you run, so check those in the official docs before you build on them.
