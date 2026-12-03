**Verdict: adopt with conditions.**

**Reasons**

- Your two needs map onto what this tool does. Launching with nobody approving is covered by your account's auto mode, or by `claude -p --permission-mode auto` for a script (`docs/scripts.md`). Knowing when a session needs you is the part Claude Code lacks: its docs say a script cannot read a cloud session's state (`README.md`, anthropics/claude-code#97450). This tool adds that, through `/kharos:list`, `kharos wait`, and events for `waiting_answer` and `waiting_permission` (`docs/follow.md`, `docs/states.md`).
- You already run auto mode, so you don't need unblock-all. Its extra parts (a permission hook that allows every prompt inside cloud sessions) are a separate decision you haven't asked for. Without them, a session that hits a permission prompt just waits on the session page, and kharos reports it (`docs/permissions.md`).
- It guards against paying twice. Each launch makes a disabled routine, and a second `run` is refused (`docs/launch.md`). That matters for unattended scripts, since every launch spends plan usage.
- It is built around official surfaces only (`RemoteTrigger`, the `claude` binary, your own `gh`), and it never reads or stores your login token (`README.md`).

**Conditions and risks**

Conditions for it to work here:
- Claude Code 2.1.323 or newer, a claude.ai login on your Max plan, `ANTHROPIC_API_KEY` unset, Node 22.18 or newer, and `gh` logged in (`README.md`, Requirements).
- The Claude GitHub App installed on the target repository, and a cloud environment on claude.ai/code.
- Scripts must pass `< /dev/null` and `--permission-mode auto` (`docs/scripts.md`).

Risks:
- **Early development.** The README says "Status: early development." I read the docs and the repository layout; I did not install it or run its test suite, so the behaviour above is what the docs claim, not something I observed.
- **Classifier refusals.** A launch the classifier blocks stops at "routine created" and waits for `/kharos:run --resume <id>`, which a person has to run. A script that assumes every launch went through will misreport. Check `kharos show`/`list` after each launch.
- **Cost and runaway loops.** A buggy script can keep launching. Cap launches in the script itself, and keep `watch.max_open` low.
- **Queued launches fire with nobody present.** `--queue` retries on its own, up to three times (`docs/launch.md`). Don't use it unattended unless you accept that.
- **Bypass guard.** Calling `RemoteTrigger run` by hand on a routine id from the claude.ai page starts another paid session that kharos does not track (`docs/launch.md`).
- **Prompts still stop sessions.** Managed ask rules and repeated classifier blocks produce prompts that need an answer on the session page. A script's "done" check should treat `waiting_permission` as blocked, not finished.
- **Mid-run messages can be refused** by the classifier if they change a launch's rules (`docs/launch.md`).
- **Publishing.** On a public repository, the pull request can carry the session link (`docs/setup.md`, commit identity).

**Better fit**

Nothing clearly fits better. `/schedule` is simpler if the work is recurring and needs no follow-up, and Claude Projects suits related tasks you want to follow on the web (`README.md`, When to use something else). For ad-hoc launches you want to follow from a terminal or script, this tool is the fit.
