Verdict: do not adopt.

Reasons:
- kharos requires a claude.ai login. The README says "A claude.ai login (`claude auth status`) on a Pro, Max, Ultra, Team or Enterprise plan" and "API keys, Bedrock and Vertex do not work" (`README.md:85-86`). Your company's only route to Claude is Bedrock, and you won't buy a claude.ai account, so the tool's core requirement can't be met.
- The setup check fails on your setup. `docs/setup.md:114` lists the `login` check as failing when Claude Code is "logged in with an API key or a cloud provider, or `ANTHROPIC_API_KEY` is set." Bedrock auth is a cloud-provider login, so `/kharos:setup` would report not ready and never reach a launch.
- Its cloud sessions run on claude.ai/code and are launched through `RemoteTrigger`, which needs a claude.ai account. That is the only path it uses; `STRATEGY.md:78` says it "does not use the paid API ... or anyone else's login."
- Your developers' goal is to hear when long tasks finish. kharos's notifications come from a follower running inside a Claude Code session on a claude.ai login, so that goal depends on the same missing requirement.

Conditions and risks:
- Nothing in the repo changes the verdict. It would only work if your company adopted a claude.ai Team or Enterprise plan, which you have ruled out. If that changes, re-check `docs/setup.md` and the `login` and `plan` checks before relying on it.
- Adopting it anyway would mean wrong expectations. Teams would hit a failing `/kharos:setup`, and any workaround (such as unsetting `CLAUDE_CODE_USE_BEDROCK` to log in with claude.ai) would break the Bedrock-only policy and create an unapproved account.
- Also note that the tool is marked "early development" (`README.md:22`) and its cloud features depend on an open upstream issue (`anthropics/claude-code#97450`), so it is not a stable base even for a claude.ai team.

Better fit: run long tasks locally against Bedrock, and get the "done" signal from Claude Code itself or the shell:
- Run `claude -p "<task>"` with `CLAUDE_CODE_USE_BEDROCK=1` and your AWS credentials, inside `tmux`, `screen` or `nohup`, so the job survives closing the terminal. Use `--permission-mode` deliberately, since no one may be watching.
- Notify on completion with a shell wrapper, for example `claude -p "..." > run.log 2>&1; osascript -e 'display notification "task done" with title "Claude"'` on macOS, or a Slack/Teams webhook `curl` call.
- For a Claude Code hook that runs at the end of each turn, check the hooks docs for the current events in your Claude Code version and attach a notification command there.
- For scheduled or CI-style long runs, run the same `claude -p` command in a CI job on a runner that has the Bedrock credentials (GitHub Actions or your CI system), and have it post its result to the team channel when it finishes.

I did not test any of these against Bedrock; I only read kharos's docs and source. Check the Claude Code Bedrock setup docs for the exact environment variables your version expects.
