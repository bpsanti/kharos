**Verdict:** do not adopt.

**Reasons:**
- **It needs exactly the login you have ruled out.** The README requires a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan and states "API keys, Bedrock and Vertex do not work" (`README.md:47-48`).
- **This is enforced in code, not just documented.** A launch throws unless `claude auth status` reports the `claude.ai` auth method (`src/launch.ts:94`), and the doctor check fails with "cloud sessions need a claude.ai login (API keys, Bedrock and Vertex do not work)" (`src/doctor.ts:144-145`).
- **The thing it launches lives on claude.ai.** kharos starts Claude Code cloud sessions on claude.ai/code. The cloud environment, GitHub connection and permission prompts are all managed on the claude.ai account, and usage is billed to that plan, not to AWS.
- **The project rules out a workaround.** `STRATEGY.md:78` says it "does not use the paid API, self-hosted environments, or anyone else's login", and it describes itself as serving one person on their own claude.ai plan, not a team service.

**Conditions and risks:**
- **What would have to hold:** every developer who launches sessions would need a claude.ai subscription, with cloud sessions enabled by the organisation owner, the Claude GitHub App installed on your repositories, and code hosted on GitHub. The first of these contradicts your stated policy, so there is no configuration that makes it work on Bedrock.
- **Risk if someone tries anyway:** the likely route is a personal claude.ai account, which sends company code and GitHub access through an account outside your AWS agreement and billing.
- **Maturity:** the README marks it "early development", and it is an unaffiliated third-party plugin.

**Better fit:** run long tasks headless on infrastructure you already control, with Bedrock credentials. Nothing in this directory fits; the alternatives its README names (`claude --cloud`, Claude Projects, `/schedule`) are claude.ai features too.

Two forms of this, from my general knowledge of Claude Code rather than from this repository, so check them against the current docs:
- **CI runner:** Claude Code's GitHub Action can authenticate to Bedrock, and the work comes back as a branch or pull request, with the CI's own notifications telling you when it finishes.
- **Your own container or EC2 instance:** run `claude -p "<task>"` with Bedrock enabled, and use a Stop hook or a wrapper script to post to Slack or email when it ends.

Either keeps usage on your AWS bill and gives the "hand off and be told when done" loop. You would have to build yourself what kharos adds on top: mid-run messaging and alerts when a session is waiting on a question or permission prompt.
