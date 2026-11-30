Verdict: **Do not adopt.**

**Reasons:**
- **It needs a claude.ai login, which you don't have and won't buy.** The README's Requirements say a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan is required (`README.md:85-86`). It says outright: "API keys, Bedrock and Vertex do not work."
- **The code enforces this and stops.** `src/launch.ts:91-95` refuses to launch if `ANTHROPIC_API_KEY` is set. It also refuses unless `authMethod === 'claude.ai'`. `src/doctor.ts:144-145` reports a failure when the login is Bedrock. Setup stops at its first step, "Account and plan: `claude auth login` with a claude.ai account." Nothing in it can be configured around this.
- **The cloud sessions it drives are a claude.ai feature.** The tool works through Claude Code's `RemoteTrigger` tool and the cloud sessions at claude.ai/code. It also needs a cloud environment created on claude.ai/code (`docs/setup.md:82`) and a GitHub connection on the Claude account. A Bedrock-only organization has none of these. The tool is a wrapper around that feature. It does not replace it.
- **Your Bedrock credentials don't reach the cloud.** The tool deletes `ANTHROPIC_API_KEY` from its child processes (`src/commands.ts:308`, `src/queue.ts:94`) and never handles credentials. Its stated scope is "one person running cloud sessions on their own claude.ai plan" (`STRATEGY.md:8`). It is not built for an organization running on AWS.
- **It is also early development.** The README says "Status: early development", and the Quickstart timings come only from accounts that were already set up.

**Conditions and risks:**
- The only way it works is if the company buys claude.ai plans for the developers who would use it. You have ruled that out, so the conditions can't be met.
- Don't try to work around it by setting up one shared or personal claude.ai account. That would send your code and tasks through an account outside your Bedrock and AWS controls, and it would break the policy you've set.
- Its "unblock all" mode makes every session of the account start in auto mode and allows prompts in cloud sessions without asking anyone (`README.md:43`). That would be a risk even if you could use the tool.

**Better fit:** Build it on AWS, since the work already runs through Bedrock. I did not find anything in this directory that covers this, so the following is my own suggestion and not something I checked.
- **Run Claude Code headless (`claude -p`) with Bedrock credentials on an AWS-side runner.** That could be CI such as GitHub Actions or CodeBuild, or an ECS or EC2 job. Developers hand off a task by triggering the job, and the job pushes a branch or opens a pull request.
- **Send the completion notice from the job itself.** Use SNS, Slack, or the CI system's own notification when the job ends. This gives you the "hand off and be told" behavior without claude.ai, and keeps inference, credentials and logs inside your AWS account.
- Before committing to it, check the current Claude Code docs for Bedrock settings (`CLAUDE_CODE_USE_BEDROCK`) and for the headless and CI options.
