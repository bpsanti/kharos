Verdict: do not adopt.

Reasons:
- **It does not share context between tasks.** kharos launches each cloud session separately and follows it. Its own strategy says it "is not an orchestrator: it never fans one instruction out to several sessions or combines their results" (STRATEGY.md, Scope). Your four tasks need shared context, so kharos would leave that part to you.
- **Your migration is the case it names as out of scope.** The README's "When to use something else" table lists "A stream of related tasks with shared context, followed on the web, desktop or phone" and "One goal across several repositories, with a pull request each" as Claude Projects. Both of your requirements appear there.
- **It does not work from a phone.** Its outputs are a desktop notification, a file, a command, and Slack. Slack with the default webhook option only posts from inside a Claude Code session (docs/follow.md and outputs.md). Replies go through `/kharos:send` in a terminal. The only phone path is the session page itself, for permission prompts.
- **It depends on a local machine.** Reports come into a Claude Code session. Detached follower processes can keep running without one, but only for headless launches, and then nothing reaches you on a phone unless a configured output does.
- **It is early development** (README, "Status"), and it needs a claude.ai login on a paid plan. API keys do not work.

Conditions and risks (only if you still want it after the above):
- Each of the four repos needs its own launch, its own Claude GitHub App access, and a cloud environment. Setup takes about 6 to 8 minutes per run on an account that is already set up.
- Each launch spends plan usage, and each launch is fired once by design. Re-running a launch means a new routine.
- Cross-repo ordering (API before client, shared library before both) and the contract between the four PRs are entirely manual. Each session only sees its own repo.
- A permission prompt stops a session until someone answers it on the session page. Unblock all reduces that, but it turns on auto mode for every session on the account.
- Team or Enterprise owners can disable cloud sessions, which removes the `RemoteTrigger` tool and breaks the whole flow.
- Phone alerts are unreliable, because the Slack path depends on a Claude Code session being active.

Better fit: Claude Projects, which the kharos README itself names for this exact case: shared context across related tasks, followed from web, desktop or phone, and one goal across several repositories with a PR each. I have not verified Projects' current features or plan availability myself. The strategy doc also says Projects is not available on every plan, so check that your plan includes it first.

I only read the repository's docs and strategy files. I did not run kharos or check the Claude Projects product.
