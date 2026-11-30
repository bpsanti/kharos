Verdict: do not adopt.

Reasons:
- The tool's own design rules out this job. Its strategy doc says kharos "is not a scheduler" and that recurring launches are out of scope. Your request is a recurring 7:00 launch, which is the case it declines to cover.
- Nothing in it launches by itself. The README says commands that spend plan usage "can only be started by you," and an agent launches only when your instructions explicitly authorize it. A 7:00 launch with nobody present breaks that rule.
- It has no clock. kharos follows sessions after a person starts them; it has no mechanism to fire at a set time.
- The unattended path it does offer is the one you'd least want for dependency PRs. Making launches run with nobody at the keyboard requires "unblock all," which switches auto mode on for every session in your account and allows permission prompts inside cloud sessions with no person asked.
- Its own table lists "a task that repeats on a schedule" as a case for `/schedule`, not kharos.
- This directory is the kharos plugin source itself (no git repo, its own `package.json`), not your application repository, so I could not inspect your dependencies or check whether there is a test suite to gate the PR. That doesn't change the verdict, but it means the setup you'd need is not here.

Conditions and risks:
- If you still wanted kharos, it would need a machine that is awake and logged in at 7:00 to run something that launches Claude Code, plus the unblock-all setting above, which widens permissions for every session on the account. Treat that as a significant cost.
- Risks of an unattended dependency bot in any form: a bad upgrade that passes CI only because CI is weak, a PR nobody reads, and a permission setting that outlives the job. Require the PR to run your test suite and to stay unmerged until you review it.

Better fit:
- For the update itself, Dependabot or Renovate, both GitHub-native and scheduled, open dependency PRs with no AI usage and no permission changes. Renovate gives more control over grouping and schedules.
- If you want Claude to do the work too (for example, fix breakage from a major-version bump), use a scheduled cloud routine via `/schedule`, with a prompt that updates dependencies, runs the tests, and opens a PR. It runs in the cloud, so your machine doesn't need to be on. I have not checked the current `/schedule` options in this environment, so confirm its setup, limits, and whether it can open PRs on your repository before relying on it.
