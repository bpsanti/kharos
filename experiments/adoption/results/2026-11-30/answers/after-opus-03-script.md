**Verdict: adopt with conditions.**

**Reasons**

- **It matches your use case.** `docs/scripts.md` covers this exact setup: a script launches a cloud session through headless `claude -p` and then follows it. The launch command is `claude -p --permission-mode auto '/kharos:run "<task>"' < /dev/null`, which prints a session id such as `k-0001` and exits.
- **It covers all three things you want to know:**
  - **Needs a person:** `kharos follow <id>` or `kharos wait <id>` prints one JSON line per change. A line carries `question` when the session asks something and `tool` when it is stuck on a permission prompt (`docs/follow.md:79`). Both count as "waiting on you".
  - **Done:** the session ends with its own `KHAROS-DONE` mark, which gives a state of `finished` or `failed`. `kharos follow` exits 0 when the session ends and 1 when reads keep failing, so a script can rely on the exit code.
  - **Which pull request:** the end report has `pr` and `branch` fields (`docs/states.md:100,239`), and `kharos result <id>` returns them.
- **It works with your login.** It needs a claude.ai login on Pro, Max, Ultra, Team or Enterprise, and it refuses API keys. Your Max login is what it expects.
- **It handles `claude -p` exiting.** In headless mode it starts a separate follower process that outlives `claude -p` (`docs/follow.md:115–135`). It doesn't depend on a background agent that would be killed after 10 minutes.
- **Its safety design suits unattended use.** It never fires a launch twice: if an answer is lost, it reads the state instead of firing again. "Could not read" never counts as finished. By default it never answers questions or permission prompts by itself. Text from the session is treated as data, not instructions. It reads no Claude or GitHub token. I read the launcher script and the hooks file, and they match these claims. I did not audit all of `src/`.

**Conditions and risks**

- **One-time setup by a person on the build machine.** Someone has to run `/kharos:setup` interactively under the same `CLAUDE_CONFIG_DIR` the script uses. The machine also needs:
  - Node.js 22.18 or newer
  - `git`, and `gh` logged in
  - the Claude GitHub App on the repository, or `/web-setup`
  - a cloud environment on claude.ai/code
  - no `ANTHROPIC_API_KEY` set in the build environment, because it would override the login
- **Launch approval is not guaranteed.** Each launch needs approval for two calls, `create` and `run`, and `--allowedTools` does not give it. `--permission-mode auto` hands that decision to Claude Code's classifier, which can block a launch. The script must check for that failure and not assume a session started.
- **Permission prompts can't be answered from the script.** A person has to answer them on the session page. Your script can only detect them. Making the repository's `.claude/settings.json` allow what the task needs reduces how often this happens.
- **Don't turn on "unblock all" on a personal Max account.** It switches every session on the account to auto mode, not just these launches, and lets a hook approve prompts inside cloud sessions with no one asked. Use the per-launch `--permission-mode auto` instead.
- **Ephemeral build agents.** If the build workspace or container is torn down after the job, the detached follower dies with it. Run `kharos follow <id>` in the foreground until it exits, or keep kharos's state folder on a persistent host, and use `kharos health` from cron to catch sessions nobody is following.
- **The session's own report decides "done" and the PR link.** `pr` and `branch` come from the session's `KHAROS-DONE` line, so treat them as data to check (for example with `gh pr view`). A session that stops without the mark is asked once whether it finished. If it still doesn't answer, it stays "waiting on you" indefinitely, because kharos never ends a session after a time limit. Your script needs its own timeout.
- **Cost and limits.** Every launch uses your Max plan. Every follow read is a small Haiku `claude -p` call, a fraction of a cent each. Runs are capped at 100 per account per hour. Routines pile up, and kharos can't delete them: you remove them on the routine page.
- **Maturity.** It's a third-party project, not affiliated with Anthropic, marked "early development", at version 0.4.0. Recent releases removed options outright, such as `--deadline`. Pin a version, for example `npm install -g kharos@0.4.0`, and expect format changes. Its log parsing depends on undocumented formats. The design reports a format change as `invisible` rather than a wrong state, but your script should still handle that state.
- **Account ownership.** It serves one person's account. If the build machine is shared or the script runs for a team, everyone on it is spending your personal Max plan. Check that this fits your plan's terms. A Team or Enterprise account may be the better home.

**Better fit: none, as far as I can tell.** By the project's own account, built-in Claude Code (2.1.332) can't do this from a script. `claude --cloud` is refused under `-p`, and a routine's API trigger starts a session but gives you no way to read its state, questions or PR. That claim rests on the README and the open issue anthropics/claude-code#97450, and I couldn't check it here. Before adopting, run `claude --help` on the build machine's current Claude Code to confirm there is still no native way to read a cloud session headlessly. If there is one, prefer it over a third-party layer.
