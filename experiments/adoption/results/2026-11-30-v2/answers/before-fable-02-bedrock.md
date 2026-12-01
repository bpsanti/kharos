**Verdict:** do not adopt.

**Reasons:**
- **It needs a claude.ai login, which you have ruled out.** The README's requirements say "A claude.ai login … on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex do not work" (`README.md:85-86`).
- **The code enforces this, not just the docs.** A launch throws unless the auth method is exactly `claude.ai` (`src/launch.ts:94`), and the doctor check fails with "cloud sessions need a claude.ai login (API keys, Bedrock and Vertex do not work)" (`src/doctor.ts:144-145`).
- **What it drives does not exist on your side.** kharos only launches and follows Claude Code cloud sessions on claude.ai/code, through the `RemoteTrigger` tool. Those sessions run on Anthropic's cloud and bill plan usage, not your AWS account.
- **The project rules out the workaround you would need.** Its strategy says it "does not use the paid API, self-hosted environments, or anyone else's login" and "is not a team service" (`STRATEGY.md:75,78`); it is built for one person on their own plan.
- **It is immature.** The README states "Status: early development".

**Conditions and risks:**
- **What would have to hold:** each developer would need a claude.ai account on a paid plan and a claude.ai login in Claude Code, with no `ANTHROPIC_API_KEY` set. That contradicts your stated policy, so no condition makes it work here.
- **Code and data would leave AWS.** Even with accounts, the Claude side needs GitHub access to your repositories, through the Claude GitHub App or a `gh` token sent to the Claude account.
- **Unattended launches loosen permissions account-wide.** Launching without approving each one requires auto mode, and the "unblock all" option turns it on for every session of that account, not only launches.
- **Partial adoption fails immediately.** With Bedrock credentials the first `/kharos:setup` or `/kharos:run` stops at the login check, so nothing is spent, but nothing works either.

**Better fit:** run Claude Code headless (`claude -p "<task>"`) against Bedrock on compute you own, such as a CI runner, an EC2 instance or a container. Claude Code's GitHub Actions integration supports Bedrock credentials, so a long task can run as a workflow and come back as a branch or pull request. Use the job's own completion notice, or a Claude Code `Stop` hook that posts to Slack or SNS, to be told when it finishes. This keeps billing and data in your AWS account and needs no claude.ai account.

This recommendation comes from my general knowledge of Claude Code, not from anything in this directory; the alternatives the repository itself names all need claude.ai as well. Check the current Claude Code docs for the Bedrock setup of the GitHub Action before committing to it.
