Verdict: adopt with conditions.

Reasons:
- The tool matches your three needs. Its docs describe a headless path, `claude -p "/kharos:run ..."` with `--permission-mode auto` and `< /dev/null`, that launches the session and returns. A follower then reports when the session asks a question (`KHAROS-QUESTION`), when a permission prompt is waiting on a person (`session.waiting_permission`), when it finishes (`KHAROS-DONE`, `session.finished`), and which pull request it opened (`session.pr_opened`, `pr` field).
- Your setup is one of the supported shapes. A Max plan is listed as a requirement, and a headless launch on your own login is the documented case. The docs say it is "not a team service," so one build machine under one login fits. A machine serving several people or accounts does not.
- The "needs a person" handling is built in. Sessions that wait on a person are not auto-closed or silently stuck, and a reminder repeats every 120 minutes. The script gets a notice rather than having to guess from logs.
- The one-fire guarantee matters for a script. The docs say a launch is created disabled and `run` is refused a second time, so a retry loop in your script cannot start duplicate paid sessions through kharos. That protection covers only launches kharos knows about, so launch only through this path.
- I read the README, STRATEGY.md and docs/states.md, not the source or tests. The verdict rests on those documents.

Conditions and risks:
- Requirements on the build machine: Claude Code 2.1.323 or newer, Node.js 22.18 or newer, and no `ANTHROPIC_API_KEY` set (it overrides the login and breaks the launch). The Claude GitHub App must be installed on the repository, or the account must use `/web-setup`. A cloud environment must exist. Run `/kharos:setup` and `/kharos:doctor` once on that machine.
- The plugin must be installed for the same Claude account the script uses. If the script sets `CLAUDE_CONFIG_DIR`, kharos keeps separate state for that folder, so set it the same way in every run.
- Auto mode must be available to your account, because a headless launch needs `--permission-mode auto` (or unblock all). I could not verify from these files whether your Max plan and org settings allow it. Check it before relying on the script.
- kharos never answers a permission prompt by default. Any session that hits a prompt waits for a person on the session page, so the script cannot fully automate those cases. Unblock all, which is opt-in, changes that, and it is a broader permission than you may want on a build machine.
- The script needs to keep the follower alive. A headless `claude -p` exits right after launch, and the follower then runs as its own process. The simplest reliable pattern is for the script to run `kharos follow <id>` in the foreground and read its JSON lines until the session ends. Then the script's own lifetime is the session's lifetime. `kharos health` (exit 1 when a follower is missing) is available for a scheduled check. I did not verify how the script should capture the session id from `claude -p` output. Check that before wiring it up.
- Each read costs a small amount of plan usage, and each session counts against your plan like any other session. Cap how many sessions the script can launch at once with `watch.max_open` (default 10).
- The tool says it is in "early development." Pin a version and read `CHANGELOG.md` before each update.
- Session output is treated as data, and the script should treat it the same way. Don't pass session text into a shell command or a model prompt without checking it.

Better fit: none clearly better for this case. `claude --cloud "<task>"` launches a session without any way to learn about questions, completion or the pull request, so you would have to build that yourself. Scheduled tasks (`/schedule`) don't fit because this is an on-demand launch from a script. Claude Projects doesn't fit because it is not driven from a script.
