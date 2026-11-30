Verdict: Do not adopt.

**Reasons:**
- **The tool says it isn't built for this case.** The README's "When to use something else" table lists "A stream of related tasks with shared context, followed on the web, desktop or phone" and "One goal across several repositories, with a pull request each". Both point to Claude Projects, not kharos. Your migration matches both rows.
- **No shared context between tasks.** `STRATEGY.md` says kharos "never fans one instruction out to several sessions or combines their results". Each launch is one isolated cloud session with its own routine. Four repositories would mean four unrelated sessions. You would have to copy any shared knowledge into each instruction yourself, for example the library's new interface that the API, web and mobile repos all consume.
- **No phone interface.** kharos runs inside a Claude Code terminal session and reports back there. It also has desktop notifications, a file, a command and Slack as outputs. `STRATEGY.md` rules out a dashboard. The Slack message with the default webhook option only goes out from inside a Claude Code session. Following from phones would mean using the claude.ai session pages anyway, which don't need kharos.
- **The shared library gives you an ordering problem that kharos won't handle.** The other three repos probably depend on a library change landing first. kharos has no notion of dependencies between sessions. Its scope excludes combining results, and its `--queue` option only waits for a free slot, not for another task's output.
- **Where it does help is narrow.** The README says it is for a person or script that needs to launch and track a cloud session from a terminal. Your need is coordination across repos, not a terminal launch-and-follow loop.

**Conditions and risks:** I'm recommending against adoption, so these only matter if you adopt it anyway, for example as a launcher.
- Each repository needs its own `/kharos:setup`, and all of them need the Claude GitHub App installed. In an organization, only an owner can do that.
- It requires a claude.ai login on a Pro, Max, Ultra, Team or Enterprise plan. API keys, Bedrock and Vertex don't work. On Team and Enterprise, an owner can disable cloud sessions, and then the tool doesn't work.
- Each launch spends plan usage. Outside auto mode, you approve two prompts per launch, and there's no "always allow".
- "Unblock all" starts every session on the account in auto mode. It also allows cloud permission prompts with nobody asked. I would not enable that on a migration touching four production repos.
- The project calls itself "early development". `/kharos:close` can't delete routines, so one leftover routine per launch builds up. Each routine has to be deleted by hand.
- It only follows sessions launched from its own login, so it isn't a team service. If several people drive the migration, each sees only their own sessions.
- I only read the README and `STRATEGY.md`. I didn't run the tool or review the `src/` code, so I haven't verified that it behaves as documented.

**Better fit:** Claude Projects. The kharos README names it for exactly this case: related tasks with shared context, followed on the web, desktop or phone, and one goal across several repositories with a pull request each. Before committing, check that your plan includes Projects. The README implies some plans don't. If yours doesn't, start the four sessions with plain `claude --cloud` or claude.ai/code, and put the migration plan and the library's interface in each prompt. You can follow all four from the Claude mobile app or claude.ai without extra tooling. Do the shared library first, so the other three build on its merged or pushed interface.
