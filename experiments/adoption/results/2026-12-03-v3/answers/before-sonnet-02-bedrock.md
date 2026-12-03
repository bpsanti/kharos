Verdict: **Do not adopt.**

**Reasons:**
- **It needs a claude.ai login, and you have none.** The README's Requirements section says a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan is required. It adds that "API keys, Bedrock and Vertex do not work" (README.md:86-87).
- **The code enforces this.** `src/doctor.ts:144-145` fails the `login` check when the auth method isn't `claude.ai`. `src/launch.ts:91-95` refuses to launch if `ANTHROPIC_API_KEY` is set or the login isn't claude.ai. `src/commands.ts`, `src/queue.ts` and `src/round.ts` also delete `ANTHROPIC_API_KEY` from the environment they pass to child processes. Setup stops at its first step, "Account and plan", and tells you to run `claude auth login` with a claude.ai account.
- **The cloud sessions it launches are claude.ai/code sessions.** They use `RemoteTrigger` routines and claude.ai cloud environments, and they spend claude.ai plan usage. None of that exists on Bedrock. The environment can only be created in the claude.ai/code UI (docs/setup.md:85), and GitHub access goes through the Claude GitHub App or `/web-setup`, which sends a `gh` token to a Claude account.
- **Its stated scope is one person on their own claude.ai plan** (STRATEGY.md:8). That does not match a company running Claude through AWS credentials.

**Conditions and risks:**
- The only way to make it work is to buy claude.ai seats, which you have ruled out.
- Even with seats, the sessions run on Anthropic's cloud under claude.ai billing, outside your AWS account. That bypasses the reason you chose Bedrock: AWS billing, IAM and data-handling controls.
- Its "unblock all" mode turns on auto mode for the whole account and allows cloud permission prompts with no person asked. That is a risk in its own right.
- The project describes itself as "early development" and is not affiliated with Anthropic.

**Better fit:** I did not find a tool in this directory that fits. The approach I'd look at is running Claude Code headless (`claude -p`) with Bedrock credentials on infrastructure you control, such as a CI runner (GitHub Actions or similar), an EC2 instance, an ECS task or CodeBuild. The job would push a branch or open a PR. Notification would come from a final step that posts to Slack, SNS or email. This keeps usage on Bedrock and inside your AWS account. I haven't verified a specific off-the-shelf product for this. You would need to build or pick the wrapper yourselves.
