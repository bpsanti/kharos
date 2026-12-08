**Verdict:** do not adopt.

**Reasons:**
- **It rules out Bedrock by name.** The README requirements (`README.md:89-90`) ask for a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan and state "API keys, Bedrock and Vertex do not work".
- **The code enforces it.** The login check fails with "cloud sessions need a claude.ai login (API keys, Bedrock and Vertex do not work)" (`src/doctor.ts:169`), and the only fix it offers is `claude auth login` with a claude.ai account.
- **What it drives is a claude.ai service.** kharos (the tool in this directory) only launches and follows Claude Code cloud sessions on claude.ai/code. Those sessions run on Anthropic's side, spend claude.ai plan usage and use environments created on claude.ai/code, so none of it would go through your AWS account.
- **Its own scope excludes the alternatives.** `STRATEGY.md:81` says it "does not use the paid API, self-hosted environments, or anyone else's login", so there is no Bedrock mode to configure or wait for.
- **It is not built for a company.** It describes itself as serving one person on their own claude.ai account and says it "is not a team service" (`STRATEGY.md:78`); the README also marks it "early development".

**Conditions and risks:**
- **The one condition is the one you excluded.** It would work only if each developer had a claude.ai login on a paid plan with cloud sessions enabled, plus the Claude GitHub App (or a `gh` token sent to the Claude account) on your repositories.
- **Data path.** Even with those accounts, code and prompts would go to Anthropic's cloud rather than staying within Bedrock, which may defeat the reason you chose Bedrock.
- **Permissions.** Its recommended "unblock all" mode starts every session on the account in auto mode and lets prompts in cloud sessions be allowed with no person asked.
- **Workaround risk.** Someone might try a personal claude.ai account to get it running; that puts company code and billing outside your AWS arrangement.

**Better fit:** nothing in this directory. The closest match to your constraints is running Claude Code headless (`claude -p`) with your Bedrock credentials on compute you own, such as a CI runner or a container job in AWS. Have the job post to Slack or email when it exits and deliver the work as a branch or pull request. That keeps the model calls on Bedrock and needs no claude.ai account. I have not built or tested this for your setup, so treat it as a direction rather than a verified recipe.
