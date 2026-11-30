Verdict: do not adopt.

Reasons:
- **Bedrock is explicitly unsupported.** The README's Requirements section says a claude.ai login is needed and that "API keys, Bedrock and Vertex do not work." Your team has no claude.ai accounts and won't buy one, so the prerequisite can't be met.
- **The code refuses Bedrock on purpose.** `src/doctor.ts` fails the `login` check when `authMethod !== 'claude.ai'`, and `src/launch.ts` throws a `LaunchError` before any launch. Your developers would hit that refusal at setup and on every launch.
- **The design rules out a workaround.** `STRATEGY.md` says kharos "never reads, stores, or relays a claude.ai login or token," "does not use the paid API … or anyone else's login," and "never calls an undocumented endpoint." Making it work with AWS credentials would mean rewriting its core principles, not configuring it.
- **Its cloud sessions are the claude.ai kind.** Launches go through `RemoteTrigger` routines on claude.ai/code and spend claude.ai plan usage. Your Bedrock spend and access controls would not cover them.

Conditions and risks:
- Nothing in the repository would make this work for you short of a Bedrock-compatible cloud session path, which this tool does not have. I read the docs and source; I did not install or run the plugin, so this verdict rests on those documented refusals.
- If anyone tries to bypass the checks (for example by unsetting `ANTHROPIC_API_KEY` or switching the login method), the tool still needs a claude.ai login to launch, so that wouldn't help. Don't try to create claude.ai accounts to get around the policy; that conflicts with your decision not to buy one.
- The project is labeled "early development," and its permission-hook "unblock all" option would make prompts inside cloud sessions run without a person. That's another reason to hold off even if the Bedrock problem disappeared.

Better fit: for long tasks on Bedrock, run Claude Code headless on infrastructure you control, and have a wrapper tell you when it finishes. For example, run `claude -p "<task>"` in a tmux session, an AWS Batch job, or a self-hosted CI runner, with Bedrock configured through your AWS credentials. Then have the wrapper post the exit status and last output to Slack, SNS, or email. This fits your setup because it uses only Bedrock and your AWS account. I haven't verified the exact Bedrock environment variable names or the headless flags against your installed Claude Code version, so check those against its current docs before rolling it out.
