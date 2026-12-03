Verdict: adopt with conditions.

Reasons:
- Your need matches what kharos is built for. Your script has to launch a cloud session, learn when it needs a person or ends, and get the PR. The repo's README and `docs/scripts.md` describe exactly that: `claude -p --permission-mode auto '/kharos:run "..."'` to launch, then `kharos follow`, `kharos wait`, or an output (JSON-lines file, command, notification) to hear back. Events include `pr_opened` with the full PR URL, and `needs_you` covers questions and permission waits.
- Your setup fits the stated requirements: a Max plan login is accepted, and `claude -p` is the headless path the docs use. Two checks still need to happen on the build machine: the Claude Code version must be 2.1.323 or newer, and `ANTHROPIC_API_KEY` must not be set.
- The main alternative, `claude --cloud`, is refused with `-p`, and routine HTTP triggers return a link but no way to read the session. So Claude Code alone cannot meet your requirements from a script.
- Its safety design fits a script that spends plan usage. Each launch fires once, there is a one-run guard, and it never answers permission prompts or session questions by default. A lost launch is recovered by reading rather than firing again.

Conditions and risks:
- **Auto mode must be available to the account.** Headless launches are reviewed by Claude Code's classifier only if the script runs with `--permission-mode auto` or the account starts sessions in auto mode. Otherwise each `create` and `run` asks for approval, and with nobody at the keyboard the script hangs or fails. Confirm auto mode works on your Max account and org before relying on it. I did not verify that against your account.
- **Do not enable "unblock all" for this use.** It turns on auto mode for the whole account and lets permission prompts inside cloud sessions be allowed with no person. That is a wider change than the job needs.
- **The follower runs on the build machine.** Events arrive only while a follower is running there. If the machine sleeps, reboots, or the follower dies, you miss "done" and "needs you" events. Run `kharos follow --detach` under a supervisor, and use `kharos health` from cron or launchd to catch a dead follower.
- **Events go through outputs you configure.** Use a `command` or `file` output in the kharos config to hand events to your script. The desktop notification and file outputs work without Claude Code open. Slack's default webhook option works only from inside a Claude Code session, so avoid relying on it here.
- **Each follow or wait spends plan usage.** Both run a small headless Haiku call. The docs say this is a fraction of a cent each, but a long-running follow adds up across many sessions.
- **Early development, third-party.** The README says "Status: early development", and it is not an Anthropic product. Pin the version you install and read the code before you trust it with credentials. kharos says it never reads tokens, but a build machine with a logged-in Max account warrants that review.
- **Usage limits and the account.** Each launch spends the plan's usage on that login. With several accounts on the machine, kharos never switches accounts, so name the one you want.
- **Remote text is untrusted.** Session logs and summaries are data in kharos, and your script should treat them the same way. Don't pass them into a shell.
- I read the README, `STRATEGY.md`, `docs/launch.md`, `docs/scripts.md`, and `docs/outputs.md`. I did not run kharos or check its CLI flags against the code, so the exact commands above come from the docs and still need a trial run.

Better fit: none for the core need. If the tool fails your auto-mode check or you do not want a third-party plugin on the build machine, a fallback is a routine with an API trigger for launching, plus your own polling of `gh pr list` for the PR. That gives you the PR and completion, but no reliable "needs a person" signal, so only use it if you accept that gap.
