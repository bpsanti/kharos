**Verdict:** Do not adopt.

**Reasons:**
- **The tool's own README sends your case elsewhere.** Its "When to use something else" table (`README.md:31-40`) has two rows that describe you almost word for word. "A stream of related tasks with shared context, followed on the web, desktop or phone" points to Claude Projects. So does "One goal across several repositories, with a pull request each". kharos lists itself only for launching and following from the terminal, or for sending notices to another system.
- **It can't share context between tasks.** Each launch is one cloud session with its own routine. `STRATEGY.md:74` says it "never fans one instruction out to several sessions or combines their results". Your API, web, mobile and shared-library tasks would each start with no knowledge of the others, so you would be carrying context between them by hand.
- **It's set up one repository at a time.** Setup takes "a Claude account from zero to ready for one repository" (`docs/setup.md:3`), and each profile has one repository (`docs/permissions.md:15`). You would need four separate setups and four separately followed sessions. Nothing would tie them together as one migration.
- **It isn't built for a team.** It "serves one person running cloud sessions on their own claude.ai plan" and "follows only sessions launched from its own login" (`STRATEGY.md:8, 75`). If several of you need to follow the migration, it doesn't fit.
- **Following from a phone isn't what it's designed for.** You launch, follow and reply from Claude Code in a terminal (`/kharos:send`, `/kharos:list`). The strategy rules out a web dashboard. It can send events to Slack (`docs/outputs.md`), so you could get alerts on a phone. But answering a session or seeing the overall picture still means going back to a terminal or opening each session's page.
- **It's immature.** The README says "Status: early development", and the project isn't affiliated with Anthropic.

**Conditions and risks:** These apply only if you used it anyway, for example as a terminal alert layer on top of four separate sessions.
- You would need four profiles and the Claude GitHub App installed on all four repositories. In an organisation, only an owner can install it.
- Everyone involved needs a Pro, Max, Ultra, Team or Enterprise login. API keys, Bedrock and Vertex don't work, and `ANTHROPIC_API_KEY` must not be set.
- The risks:
  - The shared-library PR could drift out of step with the three PRs that use it, because no session knows what the others changed.
  - Alerts go to whoever launched each session.
  - Every launch uses plan usage.
  - The opt-in "unblock-all" mode switches every session on the account to auto mode, not just the ones kharos launched.

**Better fit:** Claude Projects. According to kharos's own documentation, it covers both things you asked for: one goal across several repositories with a pull request in each, and related tasks that share context, followed on the web, desktop or phone. I haven't checked how Claude Projects behaves beyond what this repository says about it. Check that it's available on your plan; kharos's strategy notes it isn't on every plan.
