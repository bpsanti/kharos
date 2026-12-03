// The cloud environment of a repository, saved on this machine. /kharos:setup drafts it and, on the person's yes,
// keeps it in kharos's configuration folder, next to the profiles and the declared accounts, one file per
// repository, and never in the repository. At each launch whose branch declares nothing, kharos carries it to the
// cloud in the commit of the launch's side branch, with the in-session setup hook (launch.ts), for a profile whose
// in-session setup is on: the yes that saves it turns that on in the profiles of the repository, once per account and
// profile, and a later answer of the person stands. The branch the launch starts from never changes. A
// .kharos/environment.json on the launch branch wins over it. Sharing it with the team is a step of its own, the pull
// request `kharos env share` opens (env-pr.ts).
//
// The file holds the declaration as it was shown, and the setup script: by its path and SHA-256 when it is the
// repository's own, which each launch reads from the repository, or whole when kharos drafted it, since the
// repository does not have it. Names of variables only, never a value: the declaration is checked as on a branch.

import fs from 'node:fs';
import path from 'node:path';
import { sha256 } from './body.ts';
import { CommandError } from './commands.ts';
import { normalizeRepo, repoSlug } from './config.ts';
import { DECLARATION_PATH, LEVEL, MAX_SCRIPT_BYTES, parseDeclaration, type Declaration } from './declaration.ts';
import { isObject, writeJsonAtomic } from './fsutil.ts';
import type { Paths } from './paths.ts';
import type { RemoteSettings } from './permissions.ts';
import { previewRows } from './preview.ts';

/** The setup script of a saved environment. */
export interface LocalScript {
  /** Its path in the repository, the one the declaration names. */
  path: string;
  /** `repository`: the repository's own file, read from the launch branch at each launch. `kharos`: drafted by kharos and kept here whole. */
  from: 'repository' | 'kharos';
  /** The SHA-256 of the script the person saw when they saved it, or reviewed it since. */
  sha256: string;
  /** The script itself, only when kharos drafted it. */
  text?: string;
  executable?: boolean;
}

export interface LocalEnvironment {
  version: 1;
  /** owner/name, as setup named it. */
  repo: string;
  saved_at: string;
  /** The branch and commit the draft was made on. */
  drafted_on: { revision: string; commit: string };
  /** When the person last kept a new version of the repository's script (`kharos env review`). */
  reviewed_at?: string;
  /** The text of .kharos/environment.json, as it was shown. */
  declaration: string;
  script: LocalScript | null;
  /**
   * The profiles the yes that saved it turned the in-session setup on for, as `<account>/<profile>`, each once, so a
   * later "off" on one of them stands. The file is shared by every account, hence the account in the key.
   */
  session_setup_applied_to?: string[];
}

export type LocalState =
  | { status: 'none' }
  | { status: 'saved'; env: LocalEnvironment; declaration: Declaration; file: string }
  | { status: 'invalid'; file: string; error: string };

const PART = /^[a-z0-9_.-]+$/;
const SHA256_RE = /^[0-9a-f]{64}$/;

/** owner/name of a GitHub repository, as kharos keys what it saves for it. */
export function repoKey(repo: string): string {
  const slug = repoSlug(normalizeRepo(repo)).toLowerCase();
  const parts = slug.split('/');
  if (parts.length !== 2 || parts.some((p) => !PART.test(p) || p === '.' || p === '..')) throw new CommandError(`${repo} is not a GitHub repository (owner/name)`);
  return slug;
}

/** Where the environment of a repository is saved: environments/<owner>/<name>.json of kharos's configuration folder. */
export function localFile(paths: Paths, repo: string): string {
  const [owner, name] = repoKey(repo).split('/') as [string, string];
  return path.join(paths.localEnvironments, owner, `${name}.json`);
}

/** The file, as a person reads it: under ~ when it is in the home folder. */
export function shownFile(paths: Paths, file: string): string {
  const rel = path.relative(paths.home, file);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? `~/${rel}` : file;
}

function str(v: unknown, what: string): string {
  if (typeof v !== 'string' || v === '') throw new Error(`${what} must be a non-empty string`);
  return v;
}

/** The record as kharos wrote it, or why it cannot be used; it never quotes what the file holds. */
function checkRecord(v: unknown, repo: string): { env: LocalEnvironment; declaration: Declaration } {
  if (!isObject(v) || v.version !== 1) throw new Error('it is not an environment kharos saved (version 1)');
  const saved = str(v.repo, '"repo"');
  if (saved.toLowerCase() !== repoKey(repo)) throw new Error('it is the environment of another repository');
  str(v.saved_at, '"saved_at"');
  const on = v.drafted_on;
  if (!isObject(on)) throw new Error('"drafted_on" must name the branch and the commit the draft was made on');
  str(on.revision, '"drafted_on.revision"');
  str(on.commit, '"drafted_on.commit"');
  if (v.reviewed_at !== undefined) str(v.reviewed_at, '"reviewed_at"');
  if (v.session_setup_applied_to !== undefined && (!Array.isArray(v.session_setup_applied_to) || v.session_setup_applied_to.some((x) => typeof x !== 'string'))) {
    throw new Error('"session_setup_applied_to" must be a list of profiles');
  }
  const text = str(v.declaration, '"declaration"');
  let declaration: Declaration;
  try {
    declaration = parseDeclaration(text);
  } catch (err) {
    throw new Error(`its ${DECLARATION_PATH}: ${(err as Error).message}`);
  }
  const s = v.script;
  if (s === null) {
    if (declaration.setup_script !== null) throw new Error(`its declaration names ${declaration.setup_script}, and it keeps no script`);
  } else {
    if (!isObject(s)) throw new Error('"script" must be an object or null');
    if (s.path !== declaration.setup_script) throw new Error('"script.path" is not the script its declaration names');
    if (s.from !== 'repository' && s.from !== 'kharos') throw new Error('"script.from" must be "repository" or "kharos"');
    if (typeof s.sha256 !== 'string' || !SHA256_RE.test(s.sha256)) throw new Error('"script.sha256" must be a SHA-256');
    if (s.from === 'kharos') {
      if (typeof s.text !== 'string' || Buffer.byteLength(s.text) > MAX_SCRIPT_BYTES) throw new Error(`"script.text" must be the script, of at most ${MAX_SCRIPT_BYTES / 1024} KB`);
      if (sha256(s.text) !== s.sha256) throw new Error('"script.text" is not the script that was shown when it was saved (its SHA-256 differs)');
    } else if (s.text !== undefined) throw new Error('"script.text" is kept only for a script kharos drafted');
    if (s.executable !== undefined && typeof s.executable !== 'boolean') throw new Error('"script.executable" must be true or false');
  }
  return { env: v as unknown as LocalEnvironment, declaration };
}

/** The environment saved for a repository: none, saved, or a file that cannot be used, with why. */
export function loadLocal(paths: Paths, repo: string): LocalState {
  let file: string;
  try {
    file = localFile(paths, repo);
  } catch {
    return { status: 'none' };
  }
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { status: 'none' };
    return { status: 'invalid', file, error: (err as Error).message };
  }
  try {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      throw new Error('it is not valid JSON');
    }
    return { status: 'saved', ...checkRecord(value, repo), file };
  } catch (err) {
    return { status: 'invalid', file, error: (err as Error).message };
  }
}

/** The saved environment, or null when there is none or it cannot be used. */
export function savedLocal(paths: Paths, repo: string): (LocalState & { status: 'saved' }) | null {
  const l = loadLocal(paths, repo);
  return l.status === 'saved' ? l : null;
}

export function saveLocal(paths: Paths, env: LocalEnvironment): string {
  checkRecord(env, env.repo);
  const file = localFile(paths, env.repo);
  writeJsonAtomic(file, env);
  return file;
}

/** Whether the yes that saved this environment turned the in-session setup on for this profile already. */
export function sessionSetupAppliedLocal(local: LocalState & { status: 'saved' }, who: string): boolean {
  return local.env.session_setup_applied_to?.includes(who) === true;
}

/** Records that the in-session setup was turned on for these profiles, once each, in the saved environment. */
export function markSessionSetupLocal(paths: Paths, repo: string, who: readonly string[]): void {
  const l = loadLocal(paths, repo);
  if (l.status !== 'saved') return;
  const known = l.env.session_setup_applied_to ?? [];
  const added = who.filter((w) => !known.includes(w));
  if (added.length) saveLocal(paths, { ...l.env, session_setup_applied_to: [...known, ...added] });
}

/** Deletes the saved environment of a repository; false when there was none. */
export function deleteLocal(paths: Paths, repo: string): boolean {
  const file = localFile(paths, repo);
  if (!fs.existsSync(file)) return false;
  fs.rmSync(file, { force: true });
  return true;
}

/** Every environment saved on this machine, each as loadLocal reads it. */
export function listLocal(paths: Paths): Array<{ repo: string; state: LocalState }> {
  const out: Array<{ repo: string; state: LocalState }> = [];
  let owners: string[];
  try {
    owners = fs.readdirSync(paths.localEnvironments).sort();
  } catch {
    return [];
  }
  for (const owner of owners) {
    let names: string[];
    try {
      names = fs.readdirSync(path.join(paths.localEnvironments, owner)).filter((n) => n.endsWith('.json')).sort();
    } catch {
      continue;
    }
    for (const name of names) {
      const repo = `${owner}/${name.slice(0, -'.json'.length)}`;
      try {
        repoKey(repo);
      } catch {
        continue;
      }
      out.push({ repo, state: loadLocal(paths, repo) });
    }
  }
  return out;
}

/**
 * Which declaration applies to a launch branch: the branch's own wins, and the saved one stands in only for a
 * branch that has none. A branch that could not be read is not taken for one without a declaration.
 * `file` is what to read as .kharos/environment.json; `local` the saved environment in use; `ignored` a saved one the branch outranks.
 */
export function effective(branch: RemoteSettings, local: LocalState): { file: RemoteSettings; local: (LocalState & { status: 'saved' }) | null; ignored: (LocalState & { status: 'saved' }) | null } {
  const saved = local.status === 'saved' ? local : null;
  if (branch.status === 'absent' && saved) return { file: { status: 'found', text: saved.env.declaration }, local: saved, ignored: null };
  return { file: branch, local: null, ignored: branch.status === 'found' ? saved : null };
}

/**
 * The setup script at `file` of the launch branch `where`: the one kharos drafted, kept in the saved environment, or
 * else the repository's. A drafted one the branch now has a file of its own in place of cannot be used, and says why.
 */
export function scriptOf(local: (LocalState & { status: 'saved' }) | null, where: string, file: string, read: (file: string) => RemoteSettings): RemoteSettings {
  const s = local?.env.script;
  if (!s || s.from !== 'kharos' || s.path !== file || s.text === undefined) return read(file);
  const blocked = draftedInTheWay(local, where, (f) => read(f).status === 'found');
  return blocked ? { status: 'unreadable', error: `${blocked.reason}; ${blocked.fix}` } : { status: 'found', text: s.text };
}

/**
 * A script kharos drafted that the launch branch `where` now has a file of its own at: kharos never writes the copy
 * over it, so the saved environment cannot be used there. `has` says whether the branch has a file at a path.
 */
export function draftedInTheWay(local: (LocalState & { status: 'saved' }) | null, where: string, has: (file: string) => boolean): { reason: string; fix: string } | null {
  const s = local?.env.script;
  if (!local || s?.from !== 'kharos' || !has(s.path)) return null;
  return {
    reason: `${where} has a file at ${s.path} now, which the script kharos drafted for ${localLabel(local.env.repo)} would replace`,
    fix: `delete the saved environment (kharos env delete ${repoSlug(local.env.repo)}) and draft it again with /kharos:setup`,
  };
}

/** A reader of the launch branch's files that reads each file once, so the checks and the script share one read. */
export function readOnce(read: (file: string) => RemoteSettings): (file: string) => RemoteSettings {
  const seen = new Map<string, RemoteSettings>();
  return (file) => {
    const known = seen.get(file);
    if (known) return known;
    const found = read(file);
    seen.set(file, found);
    return found;
  };
}

/** How a person reads the saved environment, in one phrase. */
export function localLabel(repo: string): string {
  return `the environment of ${repoSlug(repo)} saved on this machine`;
}

/** Lines of a text, the way a person counts them. */
export function lineCount(text: string): number {
  return text.replace(/\n$/, '').split('\n').length;
}

/** A list in one line of a preview, cut to `rows` rows, with how many it leaves out; the message before the question holds it whole. */
function capped(label: string, items: readonly string[], rows: number): string {
  if (items.length === 0) return `${label}none`;
  for (let n = items.length; n > 0; n--) {
    const rest = items.length - n;
    const line = `${label}${items.slice(0, n).join(', ')}${rest ? `, and ${rest} more` : ''}`;
    if (previewRows(line) <= rows) return line;
  }
  return `${label}${items.length}, in the message above`;
}

/** What the script line of a summary says about where the script comes from. */
export type ScriptOrigin = { path: string; from: 'repository' | 'kharos'; lines: number; paged: boolean } | null;

/**
 * The summary of an environment, short enough for the preview of a question: the network and its hosts, the
 * names of the variables, and the script, by path and number of lines. A list too long for its rows is cut and
 * says so; the message before the question holds it whole.
 */
export function summaryLines(d: Declaration, script: ScriptOrigin): string[] {
  const optional = new Set(d.variables.filter((v) => !v.required).map((v) => v.name));
  const where = script === null ? '' : script.from === 'repository' ? "the repository's" : `drafted by kharos${script.paged ? ', on the pages before' : ''}`;
  return [
    capped(`network: ${LEVEL[d.network.access]}; hosts: `, d.network.hosts, 1),
    capped('variables: ', d.variables.map((v) => (optional.has(v.name) ? `${v.name} (optional)` : v.name)), 2),
    script === null ? 'script: none' : `script: ${script.path} (${where}, ${script.lines} lines)`,
  ];
}

/** The fixed line of the question: what each session of the repository does at its start, or why it does not. */
export function startLine(script: string | null, refusal: string | null): string {
  if (script === null) return 'No setup script runs as its sessions start.';
  if (refusal) return `Its sessions will not run ${script} by themselves (${refusal}).`;
  return `Each of its sessions will run ${script} as it starts.`;
}
