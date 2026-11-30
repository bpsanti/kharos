**Verdict:** Do not adopt.

**Reasons:**
- **It can't log in with your setup.** The README says it needs "a claude.ai login... on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex do not work" (`README.md:85-86`). Its `login` check fails when Claude Code is "logged in with an API key or a cloud provider", and the only fix it offers is `claude auth login` with a claude.ai account (`docs/setup.md:114`). You've ruled out claude.ai accounts, so this is a hard stop, not something to configure around.
- **The cloud sessions it manages don't exist for Bedrock users.** kharos launches and follows Claude Code cloud sessions on claude.ai/code, using the `RemoteTrigger` tool, routines and cloud environments that belong to a claude.ai account (`README.md:14`, `docs/setup.md:79-82`). Usage is charged to that claude.ai plan, not to AWS. Bedrock has nothing for it to attach to.
- **It's built for one person, not a team.** `STRATEGY.md:75` says "It is not a team service: kharos follows only sessions launched from its own login." Even with claude.ai accounts, each developer would set it up separately.
- **It's early and not official.** The README says "Status: early development" and "not affiliated with or endorsed by Anthropic" (`README.md:22, 252`).

**Conditions and risks:**
- It could only work if the company bought claude.ai Team or Enterprise seats, an owner allowed cloud sessions, and the Claude GitHub App were installed on your repositories. You've said you won't buy the accounts, so none of this applies as things stand.
- Risks if someone set it up anyway on a personal claude.ai account:
  - Company code would be handled outside your Bedrock and AWS controls.
  - The optional "unblock all" mode starts every session on that account in auto mode, and cloud permission prompts are approved without anyone asked (`README.md:42-43`).
  - Setup can use `/web-setup`, which sends the developer's `gh` token to that Claude account (`README.md:94`).

**Better fit:** Run the long tasks on your own AWS infrastructure, with Claude Code pointed at Bedrock, and send the notification from a Claude Code hook:
- **Where to run it:** Start headless runs with `claude -p "<task>"` (Bedrock enabled through `CLAUDE_CODE_USE_BEDROCK=1` and normal AWS credentials) somewhere other than the developer's machine. That could be a container on ECS or Batch, an EC2 runner, or your CI. The Claude Code GitHub Action also supports Bedrock if you use GitHub.
- **How to get told it's done:** Configure a `Stop` hook (and a `Notification` hook if you want to hear when it waits on input) that posts to Slack, SNS or email. Have the task end by pushing a branch or opening a pull request, so you can see the result.

This keeps everything on the Bedrock billing and access controls you already use, needs no claude.ai account, and can be shared by the whole team, unlike kharos. The trade-off is that you build and run this small setup yourself rather than installing a plugin.
