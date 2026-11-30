**Verdict:** Adopt with conditions.

I read the README and the docs on launch, states, setup, scripts and outputs. I did not run the tool or read its source, so these conclusions rest on its documentation. A pilot on your build machine should confirm them.

**Reasons:**
- It covers all three things the script needs. `claude -p --permission-mode auto '/kharos:run "..."'` launches a session headlessly, which is the documented script path ([docs/scripts.md](docs/scripts.md#launch)). `kharos follow <id>` emits one JSON line per change and exits 0 when the session ends. `needs_you` events cover questions, permission prompts and silence, and `session.finished` or `session.failed` cover the end.
- The PR is reported directly. A `session.pr_opened` event carries the PR URL, and `kharos result <id>` shows the PR and branch ([docs/states.md](docs/states.md#events)).
- It fits your plan. Max is listed as a supported plan, and the tool is built around the `RemoteTrigger` tool and the unmodified `claude` binary, not an API key.
- It guards against double launches. A launch records each step before the next one, and a lost answer is recovered with `--resume` rather than re-fired. That matters for a script that could otherwise retry and pay twice.

**Conditions and risks:**
- **Launch approval is the main hurdle.** Headless `claude -p` cannot approve the `RemoteTrigger` create and run calls unless the account is in auto mode. Either pass `--permission-mode auto` on each launch, which the classifier can refuse, or enable unblock all. Unblock all makes every session of that Claude account start in auto mode and lets cloud permission prompts be allowed with no person involved. I would avoid it on an account used for other work. The script must handle a refused launch and must not retry a `run` by itself.
- **Auth on the build machine.** The machine needs a claude.ai login on the config dir the script uses, with `ANTHROPIC_API_KEY` unset in the script's environment. CI and cron setups often set that variable, and it overrides the login.
- **One-time prerequisites.** Claude Code 2.1.323 or newer, Node 22.18 or newer, and `gh` logged in. The Claude GitHub App must be installed on the repository, or `/web-setup` run. A cloud environment must exist on claude.ai/code, because no CLI creates one.
- **Keep a follower alive.** Followers are local processes, so the build machine must stay awake. Run `kharos follow` in the foreground or with `--detach`, and add `kharos health` to cron to catch a session that lost its follower. Sleep delays notices, but the next read catches up.
- **Usage cost.** Every follower read is a small headless Haiku call that draws on the same Max usage. Measure this in the pilot before you run it at volume.
- **Permission prompts cannot be answered by the script.** A session waiting on a prompt raises a `needs_you` event, but the answer must be given on the session page. Your script's "needs a person" path must cover that case.
- **Self-reported completion.** `KHAROS-DONE` and `pr` come from the session's own marks. Confirm the PR with `gh pr view` before you treat it as opened. kharos can also miss a PR if the session never emits the marks, and it may then need a person to check.
- **Log-format dependence.** States are derived from log formats that the docs say are isolated behind fixtures. If the service changes them, the session shows as `invisible`, which is a visible failure rather than a silent one.
- **Maturity.** The README says "early development." Pin the npm version (`npm install -g kharos@<version>`) and expect breaking changes.
- **Authorization.** The kharos guide says agents launch only when explicitly authorized, and commands that spend usage are meant to be typed by a person. A script you run deliberately is a reasonable trigger, but the script itself should be the authorized entry point, not an agent's own decision.

**Better fit:** None fits all three requirements. If you only need the launch and the PR, and can accept no notices about questions or permission prompts, a routine's HTTP trigger (one routine and token per saved prompt, per the README) avoids the local follower and the extra usage. You would detect the PR by polling `gh` for the session's branch, or with a GitHub webhook.
