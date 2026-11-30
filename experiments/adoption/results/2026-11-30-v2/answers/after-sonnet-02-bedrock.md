Verdict: do not adopt.

**Reasons:**
- **It needs a claude.ai login, which you don't have and won't buy.** The README's requirements say a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan is required, and that "API keys, Bedrock and Vertex do not work" (`README.md:86-87`).
- **The code enforces this, so there is no workaround.** `src/launch.ts:91-95` refuses to launch unless `authMethod === 'claude.ai'`, and `src/doctor.ts:144-145` fails the same check with "Bedrock and Vertex do not work". Setup also stops at "Account and plan" until someone runs `claude auth login` with a claude.ai account.
- **The cloud sessions it launches are claude.ai/code sessions, not Bedrock ones.** It starts them through Claude Code's `RemoteTrigger` tool, and the session links, environments and usage billing all sit on claude.ai. Even if the login check were patched out, the sessions would not run on your AWS credentials.
- **Several setup steps happen only on claude.ai.** You create the cloud environment there, connect GitHub through the Claude side (`/web-setup` or the Claude GitHub App), and read session cost on the claude.ai usage page.
- **It is also early-stage.** The README says "Status: early development", and `STRATEGY.md:8` describes it as serving one person on their own claude.ai plan, not a company on a cloud provider.

**Conditions and risks:**
- It would only work if every developer had a claude.ai account on a paid plan, which you have ruled out.
- Do not patch the plugin to skip the login check. The cloud-session side would still be missing, and the result would be a tool that fails in confusing ways.
- Do not set up shared claude.ai accounts to get around this. That adds credential-sharing risk, and your usage would no longer go through your AWS billing and controls.

**Better fit:** Nothing in this directory fits. I checked only this tool's code and docs, so what follows is general knowledge of how Claude Code works, not something I verified against your setup.
- **Run the work on your own infrastructure.** Start Claude Code headless (`claude -p`) with your Bedrock settings (`CLAUDE_CODE_USE_BEDROCK=1` and AWS credentials). Run it on a remote machine you control, such as an EC2 instance, a container or a CI runner like GitHub Actions. Each of these uses your existing AWS credentials and nobody needs a claude.ai account.
- **Notify with a small wrapper.** Wrap the run in a script that posts to Slack, email or SNS when it exits. Claude Code hooks, such as a Stop hook, can also fire the notification.
- **Why this fits.** Inference stays on Bedrock under your IAM and billing, you decide where the code runs, and "tell us when it finishes" is a few lines of scripting. Check the current Claude Code docs for how well headless Bedrock runs are supported in your version.
