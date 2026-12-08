**Verdict:** Do not adopt.

**Reasons:**
- **It can't log in with your setup.** The README's requirements (`README.md:89-90`) say it needs "a claude.ai login … on a Pro, Max, Ultra, Team or Enterprise plan," and that "API keys, Bedrock and Vertex do not work." Your developers only have AWS credentials for Bedrock, and you've ruled out claude.ai accounts.
- **Its own setup check would reject you.** `docs/setup.md:373` lists a `login` check that fails when the user is "logged in with an API key or a cloud provider." That check runs before anything else, so a Bedrock-only machine stops at step 1 of `/kharos:setup`.
- **The cloud sessions it manages need claude.ai too.** kharos doesn't run sessions itself. It starts and watches Claude Code on the web sessions (claude.ai/code) through the `RemoteTrigger` tool. Those sessions run under a claude.ai account and use that plan's usage. Cloud environments are also created only on claude.ai/code (`docs/setup.md:191`). Even if you got the plugin working, there would be no cloud sessions for it to start.
- **The rest of its setup assumes claude.ai.** GitHub access goes through the Claude GitHub App or `/web-setup`, which sends your `gh` token to "your Claude account." Usage tracking reads a claude.ai plan's weekly usage. None of this exists for a Bedrock-only setup.

**Conditions and risks:**
- It could only work if you bought claude.ai Team or Enterprise seats, which you've ruled out. It would also stop working if an owner turned off cloud sessions or scheduled tasks for the organization.
- Even with claude.ai, it carries some risk. Its status is "early development." Its recommended `unblock-all` mode starts every session on the account in auto mode, and approves permission prompts in cloud sessions without asking anyone. It also runs a setup-script hook with no one asked.
- If someone tries it anyway, expect setup to fail on login. Also, if `ANTHROPIC_API_KEY` is set it takes precedence over the login, which mixes up which account and billing you're on.

**Better fit:** Run Claude Code headless on your own AWS infrastructure, still against Bedrock, and use Claude Code's own hooks for notifications.
- **Running tasks:** Start `claude -p "<task>"` with `CLAUDE_CODE_USE_BEDROCK=1` on a runner you control, such as an ECS/Fargate task, an EC2 or CodeBuild job, or a CI runner. Give it an IAM role, have it work in a clone of the repository, and have it push a branch or open a PR.
- **Getting told when it finishes:** Add a `Stop` or `Notification` hook in that job's `.claude/settings.json` that posts to Slack, SNS or email. The job's exit status gives you a second signal.

This keeps everything on Bedrock and your AWS billing, and nobody needs a claude.ai account. The cost is that you build and run the job runner yourself.

I based this on kharos's README and `docs/setup.md`. I didn't check the exact settings for running the Bedrock jobs, so check Anthropic's Claude Code docs on Bedrock and hooks before you build it.
