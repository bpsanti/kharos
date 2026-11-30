Verdict: do not adopt, for this case.

Reasons:
- kharos is a Claude Code plugin whose whole job is to launch, follow, and notify you about cloud sessions. You want none of the following, and the README's own table points to `claude.ai/code` for "one isolated task, with no need for the terminal or outside notices."
- Install and use both happen inside a terminal Claude Code session: `/plugin install kharos@kharos`, `/kharos:setup`, `/kharos:run`. Your "nothing in my terminal" requirement fails at the first step.
- Each launch asks for approval in Claude Code before it runs (README, "Launch approval"). That prompt sits in the terminal. The only ways around it are account-wide auto mode (`unblock-all`), which changes every session on your account, or a headless `claude -p --permission-mode auto` command, which is also terminal work.
- The plugin itself says it is "early development" (README, Status line).
- The README says the tool does not deliver the result as files in your checkout; it comes back as a branch or pull request. That is fine for tomorrow's web review, but the follow and notify machinery adds setup you don't need.
- This directory is the kharos repository itself, not yours. I did not find the repository you want refactored, so I could not check its GitHub access, commit state, or `.claude` settings.

Conditions and risks (only if you still want kharos after all):
- Pro plan with a claude.ai login, `ANTHROPIC_API_KEY` unset, Claude Code 2.1.323 or newer, and Node.js 22.18 or newer (README, Requirements).
- The GitHub App installed on your repo, or `/web-setup` run. The repo needs at least one commit.
- A cloud environment created once on claude.ai/code. kharos can't create one from the CLI.
- Someone must be at the terminal to approve each launch unless you turn on auto mode. Auto mode is account-wide, so every session you run from then on starts in auto mode too.
- Each launch spends plan usage, and kharos's own follower reads cost a small amount of Haiku usage.
- Early-stage software, so expect rough edges.

Better fit: start the session directly on claude.ai/code. Pick the repository, paste the refactor instructions, and let it run. Tomorrow, open the session page in the browser to review the result. This needs no plugin, no terminal, and no notifications, which matches what you asked for. I did not check the current claude.ai/code UI or its Pro-plan limits, so confirm those on the site. The README's own table lists this option for the same case.
