**Verdict:** Do not adopt.

**Reasons:**
- **It can't log in with Bedrock.** The Requirements section says it needs "a claude.ai login (`claude auth status`) on a Pro, Max, Ultra, Team or Enterprise plan" and that "API keys, Bedrock and Vertex do not work" (`README.md:86-87`). Its setup check fails when you are "logged in with an API key or a cloud provider" (`docs/setup.md:117`). You've ruled out claude.ai accounts, so this alone settles it.
- **The cloud sessions it runs are claude.ai products.** kharos only launches and follows Claude Code sessions on claude.ai/code. It uses the `RemoteTrigger` tool, routines, and cloud environments you create on the claude.ai/code page (`README.md:14`, `docs/setup.md:84-85`). It doesn't run work anywhere itself, so with no claude.ai account there is nothing for it to follow.
- **Its own scope rules out your setup.** `STRATEGY.md:8` says it "serves one person running cloud sessions on their own claude.ai plan". `STRATEGY.md:77` says it "is not a team service", and `STRATEGY.md:80` says it "does not use the paid API". Bedrock is paid per use, much like the API, and you'd be using it across a team.
- **Even with a claude.ai account, it would be early software for your use.** The README says "Status: early development" (`README.md:22`). Each launch needs two manual approvals unless the account starts sessions in auto mode (`docs/setup.md:55-69`). Its "unblock all" option puts every session of the account in auto mode and lets a hook allow prompts in cloud sessions with no one asked (`README.md:43-44`).

**Conditions and risks:**
- It could only work if you got claude.ai plans and logins for the developers, which you've ruled out. Bedrock credentials can't stand in at any step.
- If someone installs it anyway, the setup and doctor checks will fail at "Account and plan". The fix they give is `claude auth login` with a claude.ai account. A developer who follows that would bring an unapproved account and data path outside your Bedrock-only arrangement.
- The plugin installs from a third party's GitHub marketplace (`bpsanti/kharos`) and says it isn't affiliated with Anthropic (`README.md:281`). That's a supply-chain question to review before adopting any plugin, but it doesn't matter here because the tool can't work for you anyway.

**Better fit:** Run Claude Code headless (`claude -p`) on compute you control, pointed at Bedrock with your AWS credentials. Two ways to do it:
- **GitHub Actions:** Anthropic's Claude Code GitHub Action supports Bedrock. A developer opens or comments on an issue or PR, the job runs in your Actions runners, and the result comes back as a PR or comment, which GitHub already notifies people about.
- **Your own AWS jobs:** Run `claude -p` as a CodeBuild, ECS or Batch job that uses Bedrock. Add a Claude Code `Stop` hook, a `Notification` hook, or a step after the job to send the "finished" or "needs input" message to Slack, SNS or email.

Either way you keep Bedrock-only billing and data handling, need no claude.ai account, and get the hand-off-and-get-notified workflow you're after. You lose claude.ai's hosted session page and mid-run messaging, so plan for jobs that run to completion without interaction.
