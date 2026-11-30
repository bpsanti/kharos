Verdict: do not adopt.

Reasons:
- kharos is built to launch a session only when you type the command. Its docs say "Commands that spend plan usage or change state can only be started by you" and "An agent launches a session only when your instructions explicitly authorize it" (README.md, "Commands"). A 7:00 weekday trigger is the opposite of that.
- It does not schedule anything. STRATEGY.md lists "It is not a scheduler" and puts "Recurring launches" out of scope. Its routines are created disabled with a run date a year ahead, so they never fire on their own (docs/launch.md, step 2).
- The README sends your exact case elsewhere: "A task that repeats on a schedule → A scheduled task (`/schedule`)." It also lists `/schedule` as the place for recurring work.
- This directory is the kharos plugin's own source (a `package.json`, `skills/`, `docs/`), not a dependency-managed application repository. So the tool would not even be pointed at the repo you want updated.

Conditions and risks:
- Adopting it would mean either typing `/kharos:run` by hand every morning, which defeats the 7:00 requirement, or working around its one-fire rule. Working around it is not a path I would recommend.
- kharos also needs the Claude GitHub App or `/web-setup`, a cloud environment, and a `gh` login. Those would be needed for any cloud-based option.
- It is early development (README: "Status: early development"), so it is a poor base for an unattended daily job.
- I did not verify the current `/schedule` feature's behavior, limits, or Max-plan usage. Check its docs before you rely on it.

Better fit:
- Use `/schedule` (a scheduled cloud routine) for the 7:00 weekday run. It is the tool the kharos README names for recurring work. Its prompt would tell Claude to update dependencies, run the test suite, and open a pull request against your real repository. The pull request then gives you the review step you described.
- If you want the dependency updates without Claude's judgment, Dependabot or Renovate open dependency pull requests on a schedule with no plan usage. Pick one of these only if you don't need Claude to do the upgrades and fix breakage itself.
