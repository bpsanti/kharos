// A pull request that carries kharos's hook files. Each launch's side branch kharos/<id> holds one commit with
// them, and a pull request opened outside the session (on github.com, say) can carry that commit without the
// guard seeing it. Wherever kharos sees a pull request, it reads the files of it with the person's own gh and
// warns; it never blocks or closes the pull request.

import type { Gh, Outcome, PullRequestState } from './forge.ts';
import { SETTINGS_PATH } from './settings.ts';

/** The files kharos puts in a side commit that name themselves: a hook script, the rules or the setup config. */
const OWN_FILE_RE = /^(?:\.claude\/hooks\/kharos-[^/]+\.mjs|\.claude\/kharos-permissions\.json|\.claude\/kharos-setup\.json)$/;
/** A line of settings.json that names one of kharos's hook scripts. */
const HOOK_ENTRY_RE = /\.claude\/hooks\/kharos-[\w.-]+\.mjs/;

/** settingsError: why the diff of .claude/settings.json could not be read, when the files list names others of kharos's files. */
export type PullRequestFiles = (url: string) => Outcome<{ found: string[]; settingsError?: string }>;

function lastLine(r: { stderr: string; status: number | null; error?: string }): string {
  if (r.error) return r.error;
  return (r.stderr.trim().split('\n').pop() ?? '').slice(0, 200) || `gh exited with ${r.status}`;
}

/** Whether the diff of a pull request adds a kharos hook entry to .claude/settings.json. */
export function diffAddsHookEntry(diff: string): boolean {
  let inSettings = false;
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) inSettings = line.endsWith(` b/${SETTINGS_PATH}`);
    else if (inSettings && line.startsWith('+') && !line.startsWith('+++') && HOOK_ENTRY_RE.test(line)) return true;
  }
  return false;
}

/** The kharos hook files a pull request carries, read with `gh pr view --json files` (and its diff for settings.json). */
export function pullRequestFilesReader(gh: Gh): PullRequestFiles {
  return (url) => {
    const m = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)$/.exec(url);
    if (!m) return { ok: false, error: 'not the URL of a GitHub pull request' };
    const r = gh(['pr', 'view', url, '--json', 'files']);
    if (r.status !== 0) return { ok: false, error: lastLine(r) };
    let paths: string[];
    try {
      const v = JSON.parse(r.stdout) as { files?: { path?: unknown }[] };
      paths = (v.files ?? []).map((f) => f.path).filter((p): p is string => typeof p === 'string');
    } catch {
      return { ok: false, error: 'gh gave no list of files' };
    }
    const found = paths.filter((p) => OWN_FILE_RE.test(p)).sort();
    if (paths.includes(SETTINGS_PATH)) {
      const d = gh(['pr', 'diff', url]);
      if (d.status !== 0) return found.length ? { ok: true, found, settingsError: lastLine(d) } : { ok: false, error: lastLine(d) };
      if (diffAddsHookEntry(d.stdout)) found.push(SETTINGS_PATH);
    }
    return { ok: true, found: found.sort() };
  };
}

/**
 * The warning for a pull request that carries kharos's files: the files are named and what to do comes right
 * after them, so it survives a reason cut short; the advice fits where the pull request stands.
 */
export function hookFilesWarning(url: string, found: readonly string[], settingsUnchecked = false, state: PullRequestState = 'open'): string {
  const files = found.join(', ');
  const unchecked = settingsUnchecked ? `; ${SETTINGS_PATH} could not be checked${state === 'closed' ? '' : ', remove the kharos hook entry from it too if it adds one'}` : '';
  if (state === 'closed') return `the pull request ${url}, closed without merging, carried kharos's hook files (${files})${unchecked}`;
  if (state === 'merged') return `the pull request ${url} was merged with kharos's hook files (${files}): remove them from the branch it was merged into${unchecked}. They are the commit of a launch's side branch and run in every cloud session of that branch`;
  return `the pull request ${url} carries kharos's hook files (${files}): remove them before merging${unchecked}. They are the commit of a launch's side branch and would run in every cloud session once merged (git rm them, or take that commit out with git rebase --onto <base> <side commit>, then push again)`;
}

/** The line a check adds, or null when the pull request is clean or gh could not tell. */
export function hookFilesLine(read: PullRequestFiles, url: string, state: PullRequestState = 'open'): string | null {
  const r = read(url);
  return r.ok && r.found.length ? hookFilesWarning(url, r.found, r.settingsError !== undefined, state) : null;
}

