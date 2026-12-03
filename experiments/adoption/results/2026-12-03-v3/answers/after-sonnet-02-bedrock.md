**Verdict:** Do not adopt.

**Reasons:**
- **Bedrock is explicitly unsupported.** The README's Requirements section says a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan is needed, and that "API keys, Bedrock and Vertex do not work" (`README.md:89-90`). The `login` check in `docs/setup.md:373` fails when you are logged in through a cloud provider. `docs/setup.md:142` says the same for account detection. Your developers' Bedrock setup is exactly what it rejects.
- **The cloud sessions it manages only exist on claude.ai.** kharos launches Claude Code on the web through the `RemoteTrigger` tool. Those sessions run under a claude.ai account's plan usage, in a cloud environment you create on claude.ai/code, and they reach GitHub through the Claude GitHub App or `/web-setup` (`README.md:96-99`). You have no claude.ai account and don't want to buy one, so none of this is reachable.
- **This isn't a gap in the tool.** `STRATEGY.md:81` says it "does not use the paid API, self-hosted environments, or anyone else's login", and its design rule is never to handle a claude.ai login or token. Bedrock support isn't planned.
- **Even with the right plan, it is aimed at a different user.** `STRATEGY.md:8` and `:78` describe it as one person on their own account, not a team service. It keeps per-account state on each developer's machine and does not pool or share usage. Its project status is "early development" (`README.md:26`).

**Conditions and risks:** For this to work, the company would need to buy claude.ai Team or Enterprise seats, which you have ruled out. The tool offers no workaround. If someone gets around this by logging in with a personal claude.ai account, that puts company code and GitHub access under an individual's account outside your AWS controls. Don't do that.

**Better fit:** I did not research alternatives, and nothing in this directory covers them, so treat these as options to check rather than confirmed answers. They all stay inside your own AWS account:
- Run Claude Code headless (`claude -p`) with your Bedrock credentials on infrastructure you control, such as an EC2 instance, an ECS or Fargate task, or a CI runner like GitHub Actions or CodeBuild. Bedrock stays the only model path.
- Send completion notices yourself from that job, for example through SNS, Slack or email when the job exits, or through Claude Code hooks.

This gives you "hand off a long task and get told when it finishes" without claude.ai. You would build the job wrapper and the notifications yourself. Check current Claude Code and Bedrock documentation first, because I haven't confirmed that any managed cloud-session feature works with Bedrock.
