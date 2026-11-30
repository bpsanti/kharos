**Verdict:** Do not adopt.

**Reasons:**
- **It refuses to schedule anything, by design.** `STRATEGY.md:76` says kharos is "not a scheduler, a merge bot, or a way to stop a session; it points to `/schedule`". Line 77 lists recurring launches as out of scope. Line 24 says "Nothing launches, re-arms, or retries by itself", and the README (line 181) says commands that spend usage "can only be started by you." A weekday 7:00 job would mean you, or your own cron wrapper, firing a launch every morning. That works against how the tool is built.
- **The README sends your exact case elsewhere.** In "When to use something else" (`README.md:38`), "A task that repeats on a schedule" maps to "A scheduled task (`/schedule`)".
- **Its main feature doesn't help you.** kharos is for launching sessions from a terminal and getting told mid-run when one asks a question or waits on a permission prompt. You review a finished PR later in the day, so you don't need live notices from an unattended 7:00 run.
- **It's immature and fragile for daily use.** The README says "Status: early development." Each launch creates its own routine, and you'd have to delete those by hand on the routine page because the tool can't (`README.md:158`). Every launch also asks you to approve the `RemoteTrigger` create and run calls unless you turn on account-wide auto mode.

**Conditions and risks:** These apply to the recommended alternative.
- **Plan:** Max supports cloud sessions and scheduled tasks. Use your claude.ai login. If `ANTHROPIC_API_KEY` is set, it overrides the login.
- **GitHub access:** Claude's side needs the Claude GitHub App installed on the repo, or `/web-setup`. In an organization, only an owner can install the app.
- **Cloud environment:** It must be able to install and build your dependencies, including any registry access or private-package credentials. Otherwise the run fails or opens a PR that doesn't build.
- **Unattended permissions:** kharos's docs note that sessions started by a routine begin in auto mode (`docs/permissions.md:18`). That's what you want for an unattended run, but the session can act without asking. Keep the instructions narrow: update dependencies, run the tests, open one PR, and never push to the default branch. Add branch protection so the PR is the only way in.
- **Time zone:** Confirm the routine's schedule is in your local time so it runs at 7:00 where you are.
- **Usage:** Each run spends Max plan usage. Big lockfile changes or long test runs can use a lot.
- **Pile-up:** If you don't merge a PR before the next run, the next day's run may open a second, overlapping PR. Tell it to update an existing open dependency PR instead of opening a new one.
- **Review:** CI on the PR is your safety net, so make sure tests run on it.

**Better fit:** A Claude Code scheduled task (routine) made with `/schedule`. Set it for 07:00, Monday to Friday, on this repository, with a prompt like: "Update dependencies, run the test suite, and open a pull request with a summary of the changes." It runs in the cloud on your Max plan, repeats with no one at a terminal, and leaves a PR for you to review. Dependabot or Renovate would also work if you only want version bumps without Claude making code changes. But you specifically want Claude to do it, so `/schedule` is the match.
