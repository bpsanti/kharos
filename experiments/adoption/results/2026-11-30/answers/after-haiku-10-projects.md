Verdict: do not adopt.

Reasons:
- kharos is built for one launch, one followed session. Its own strategy says it "is not an orchestrator: it never fans one instruction out to several sessions or combines their results" (STRATEGY.md). Your migration needs four linked pull requests whose tasks share context, which is the case it declines.
- Its README sends this exact case elsewhere. Under "When to use something else," the row "A stream of related tasks with shared context, followed on the web, desktop or phone" and the row "One goal across several repositories, with a pull request each" both point to Claude Projects. Each kharos launch is its own session with its own routine, so sessions cannot share context.
- Following from a phone is not something kharos does. Reports come into a local Claude Code session through the follower agent. Without Claude Code open, a follower process can still send desktop notifications, files, or commands. The Slack output with the default webhook option sends messages only from inside a Claude Code session (docs/follow.md, docs/outputs.md). A phone would need your own command output built on top.
- kharos sends no mid-run answers by itself. Questions and permission prompts go to you, and you answer them with `/kharos:send` or on the session page. Across four repositories that means four separate follow-ups to track by hand.
- It is marked "early development" in the README.

Conditions and risks:
- Only if you chose to use kharos anyway, these would have to hold:
  - Each repository gets its own `/kharos:setup`, and each session runs on one repository. The four tasks would have to be fired separately, with the shared context written into each instruction by hand.
  - Every account needs Claude Code 2.1.323 or newer, a claude.ai Pro/Max/Team/Enterprise login, Node 22.18 or newer, and a logged-in `gh`. On Team or Enterprise, an owner must not have turned off cloud sessions.
  - Launch approvals are asked for each create and run unless the account is in auto mode. Auto mode is the setup that kharos recommends, and it works best that way.
- Risks specific to this case:
  - "Unblock all" turns on auto mode for every session of the account, not only for kharos launches. Your other work on that account would change too.
  - Each launch spends plan usage, and a launch is never retried automatically. A failed launch means you start over by hand.
  - Sessions can keep running after you close the follower. Closing with `/kharos:close` does not stop the cloud session, and kharos cannot stop one, so you would have to stop it on the session page.
  - Session output is untrusted text from the cloud session. Keep it out of your decisions about the other three repositories unless you read it yourself.

Better fit: Claude Projects, which kharos's own README names for this kind of work. It covers a stream of related tasks with shared context, followed on the web, desktop or phone, and one goal spread across several repositories with a pull request each. I have not checked the current Claude Projects features from this directory, so confirm on your plan that it can start cloud sessions on all four repositories and show their pull requests on your phone before you commit to it.
