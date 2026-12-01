**Verdict: adopt with conditions.**

I read the docs, hooks, follower agent and launcher script, and grepped the source for network calls. I did not run the tool or its tests, and I could not check its claims about what Claude Code lacks natively.

**Reasons**
- **It targets your workflow.** `/kharos:run "<task>"` launches a cloud session from your interactive session, and a background follower reports back there when it asks a question, hits a permission prompt, or ends. `/kharos:result <id>` and `/kharos:log <id>` read the outcome in place.
- **Max is a supported plan.** It needs a claude.ai login, not an API key, and `ANTHROPIC_API_KEY` must be unset.
- **Its design is conservative.** It uses only the built-in `RemoteTrigger` tool and the stock `claude` binary, fires each launch once, and treats session text as data. The only outbound fetch I found in `src/` is a GitHub release check, which is consistent with its no-token claim.
- **One of your three needs is only half met.** You are told about a permission prompt in the terminal (tool name and category), but you must answer it on the session's web page. Questions you can answer in place with `/kharos:send`.
- **It is immature.** It is v0.4.0, "early development", single author and not affiliated with Anthropic. Both 0.3 and 0.4 removed commands and config keys.

**Conditions and risks**
- **Prerequisites:** Claude Code 2.1.323 or newer, Node 22.18 or newer, `gh` logged in, a GitHub repository with a commit, and the Claude GitHub App or `/web-setup` for access.
- **Launch friction:** outside auto mode, every launch asks for two approvals with no "always allow", plus one for the follower's `kharos wait`. A script-style day of launches realistically means running your account in auto mode.
- **Keep the `as-is` permission mode.** "Unblock all" puts every session of your account in auto mode and installs a hook that allows every prompt in cloud sessions with nobody asked.
- **Usage:** each cloud session spends plan usage, and following adds a Haiku `claude -p` read every 15–60 seconds while sessions are open. The docs put a read at a fraction of a cent; kharos cannot show what a session cost.
- **Delivery:** a report arrives up to about a minute late, and only when your session takes its next turn. Closing Claude Code kills the follower agents; a detached process takes over at the next turn end of any session.
- **Result fidelity:** log messages are cut to about 2,000 characters, so the final report is reassembled in parts. Work comes back as a branch or pull request, not as files in your checkout.
- **Fragility:** state is parsed from undocumented log formats. The stated failure mode is "invisible" rather than a false "finished", but a Claude Code update can break following.
- **Residue:** it cannot stop a cloud session or delete a routine, so each launch leaves a disabled routine to delete by hand. Its hooks run in every session, including a Stop hook each turn that can spawn detached processes.
- **Before installing:** run a current `claude --help` to confirm the gap still exists. The claim that Claude Code cannot read cloud session state from a terminal is pinned to 2.1.332 and an open issue; if that has shipped natively, prefer the native feature.

**Better fit:** none for the full requirement, as far as the repository shows. Plain `claude --cloud "<task>"` only fits if you are willing to watch sessions on claude.ai/code instead of being told in the terminal.
