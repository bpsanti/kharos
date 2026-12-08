Verdict: do not adopt.

Reasons:
- kharos only works with a claude.ai login. Its README says the requirement is "A claude.ai login (`claude auth status`) on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex do not work, and `ANTHROPIC_API_KEY` must not be set." Your company's only access is Bedrock through AWS credentials, so the tool cannot launch anything for you.
- Its purpose depends on cloud sessions. kharos launches sessions through the `RemoteTrigger` tool and reads them through claude.ai. Your developers would have no claude.ai account, and you have ruled out buying one, so there is no session for kharos to follow.
- Setting up a claude.ai login would not fix this. Your Bedrock setup and your `CLAUDE_CODE_USE_BEDROCK`-style configuration would conflict with the required login, and `ANTHROPIC_API_KEY` must be unset. Your developers would have to switch between two auth modes.
- kharos's own strategy rules out your fallback. Its `STRATEGY.md` says it "does not use the paid API, self-hosted environments, or anyone else's login," so it will not be extended to Bedrock.

Conditions and risks:
- This verdict holds only while the company stays on Bedrock with no claude.ai accounts. If you later buy a qualifying plan, the tool would work again, but its requirements say Bedrock must stay off, which would split your setup.
- Do not try to work around it by pointing kharos at Bedrock or setting `ANTHROPIC_API_KEY`. The README says those paths do not work, and they could break your developers' normal Claude Code sessions.
- Check the current requirements yourself before deciding otherwise. I read the repository's README, STRATEGY.md and the auth requirements; I did not test any launch, and I did not check the current Claude Code release notes.

Better fit: run long tasks headless on Bedrock and get notified by your own tooling.
- Run `claude -p "<task>"` with your AWS credentials on a job runner you already control, such as a CI job (GitHub Actions, GitLab CI or CodeBuild), an ECS task, or an EC2 box, inside `tmux` or `nohup` for a developer's own machine. Bedrock keeps the work inside your AWS account and billing, which fits your constraint.
- Use Claude Code's hooks, such as a `Stop` hook, to post completion to Slack, SNS, or email. It can be a short script that writes the final message and the exit status to your channel, so developers are told when a run ends.
- Put the output in a branch or pull request the same way kharos would, so reviewing the result stays familiar.
- Keep permissions tight. A headless run should use an explicit allow list in `.claude/settings.json`, not a blanket bypass, since no one is watching it.
