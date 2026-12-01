// What a repository declares its cloud environment needs, in .kharos/environment.json: the setup script, the
// network access level, the hosts and the names of the variables. Never a value: a declaration that holds
// anything else is refused, so a secret typed there by mistake stops here instead of travelling further.
// schema/environment.schema.json describes the same shape for editors; this module is the validator that runs.
// Without the file, kharos keeps the convention and the reading of documents of environment.ts.

import { clean, sha256 } from './body.ts';
import type { RemoteSettings } from './permissions.ts';

export const DECLARATION_PATH = '.kharos/environment.json';

/** A setup script pasted on claude.ai/code is a file of up to 64 KB. */
export const MAX_SCRIPT_BYTES = 64 * 1024;

const PURPOSE_MAX = 300;

export type NetworkAccess = 'none' | 'limited' | 'full';

export interface DeclaredVariable {
  name: string;
  required: boolean;
  purpose: string;
}

export interface Declaration {
  /** The path of the setup script in the repository; null when it declares that it needs none. */
  setup_script: string | null;
  /** `hosts` are the ones beyond the list that "Limited" allows by default. */
  network: { access: NetworkAccess; hosts: string[] };
  variables: DeclaredVariable[];
}

export class DeclarationError extends Error {}

function obj(v: unknown, where: string, keys: readonly string[]): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new DeclarationError(`${where} must be an object`);
  for (const k of Object.keys(v)) {
    if (k === 'value' || k === 'values' || k === 'default') throw new DeclarationError(`${where} must not have "${k}": the file holds names only, never a value`);
    if (!keys.includes(k)) throw new DeclarationError(`${where} has an unknown field "${clean(k, 60)}" (known: ${keys.filter((x) => x !== '$schema').join(', ')})`);
  }
  return v as Record<string, unknown>;
}

const HOST_RE = /^(?:\*\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/;
const VARIABLE_RE = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;

/** A path inside the repository that is safe to show and to pass to a shell unquoted. */
function isRepoPath(v: string): boolean {
  return /^[\w.-]+(?:\/[\w.-]+)*$/.test(v) && v.length <= 200 && !v.startsWith('-') && !v.split('/').some((p) => p === '..' || p === '.' || p === '.git');
}

/** Text that looks like a credential, wherever it is in a file kharos reads or a person is about to commit. */
export const SECRET_RE = /\b(?:gh[pousr]_|github_pat_|sk-|xox[abprs]-|AKIA|glpat-|npm_)[A-Za-z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/;

function purpose(v: unknown, where: string): string {
  if (v === undefined) return '';
  if (typeof v !== 'string') throw new DeclarationError(`${where} must be a string`);
  const text = clean(v, PURPOSE_MAX);
  if (SECRET_RE.test(text) || /\b[A-Z][A-Z0-9_]*\s*=\s*\S/.test(text)) throw new DeclarationError(`${where} looks like it holds a value; say what the variable is for, and nothing of what it holds`);
  return text;
}

function strings(v: unknown, where: string): string[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new DeclarationError(`${where} must be a list of strings`);
  return v as string[];
}

function once(names: string[], where: string): void {
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice !== undefined) throw new DeclarationError(`${where} names ${twice} twice`);
}

/** The declaration in a file's text; throws DeclarationError with what to fix, never quoting a value. */
export function parseDeclaration(text: string): Declaration {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    // The parser's own message quotes the text around the mistake, which may be anything.
    throw new DeclarationError('it is not valid JSON');
  }
  const o = obj(v, 'the file', ['$schema', 'setup_script', 'network', 'variables']);

  let script: string | null = null;
  if (o.setup_script !== undefined && o.setup_script !== null) {
    if (typeof o.setup_script !== 'string' || !isRepoPath(o.setup_script)) throw new DeclarationError('"setup_script" must be the path of a file in the repository, such as "tools/cloud/bootstrap.sh"');
    script = o.setup_script;
  }

  const n = obj(o.network ?? {}, '"network"', ['access', 'hosts']);
  const access = n.access ?? 'limited';
  if (access !== 'none' && access !== 'limited' && access !== 'full') throw new DeclarationError('"network.access" must be "none", "limited" or "full"');
  const hosts = strings(n.hosts, '"network.hosts"');
  hosts.forEach((h, i) => {
    if (!HOST_RE.test(h)) throw new DeclarationError(`"network.hosts[${i}]" must be a lowercase host name such as "cdn.example.com" or "*.example.com", with no scheme, port or path`);
  });
  once(hosts, '"network.hosts"');
  if (access === 'none' && hosts.length) throw new DeclarationError('"network.hosts" must be empty with "access": "none"');

  if (o.variables !== undefined && !Array.isArray(o.variables)) throw new DeclarationError('"variables" must be a list of objects with a "name"');
  const variables = ((o.variables ?? []) as unknown[]).map((x, i): DeclaredVariable => {
    const at = `"variables[${i}]"`;
    const d = obj(x, at, ['name', 'required', 'purpose']);
    if (typeof d.name !== 'string' || !VARIABLE_RE.test(d.name)) throw new DeclarationError(`${at}.name must be the name of an environment variable, with no value`);
    if (d.required !== undefined && typeof d.required !== 'boolean') throw new DeclarationError(`${at}.required must be true or false`);
    return { name: d.name, required: d.required !== false, purpose: purpose(d.purpose, `${at}.purpose`) };
  });
  once(variables.map((x) => x.name), '"variables"');
  return { setup_script: script, network: { access, hosts }, variables };
}

/** What the branch says: a declaration, none, one that cannot be used, or a branch kharos could not read. */
export type Needs =
  | { status: 'declared'; declaration: Declaration }
  | { status: 'none' }
  | { status: 'invalid'; error: string }
  | { status: 'unreadable'; error: string };

export function readNeeds(file: RemoteSettings): Needs {
  if (file.status === 'unreadable') return { status: 'unreadable', error: file.error };
  if (file.status === 'absent') return { status: 'none' };
  try {
    return { status: 'declared', declaration: parseDeclaration(file.text) };
  } catch (err) {
    if (err instanceof DeclarationError) return { status: 'invalid', error: err.message };
    throw err;
  }
}

/** Where the branch keeps the setup script: the declared path, none when it declares none, or the convention without a declaration. */
export function scriptPathOf(needs: Needs, convention: string): string | null {
  if (needs.status === 'declared') return needs.declaration.setup_script;
  return needs.status === 'invalid' ? null : convention;
}

export const LEVEL: Record<NetworkAccess, 'None' | 'Limited' | 'Full'> = { none: 'None', limited: 'Limited', full: 'Full' };

/**
 * What the declaration needs that only the environment's settings on claude.ai/code hold, since no official
 * surface sets it and the in-session setup cannot: an access level other than the default, hosts, variables.
 */
export function manualParts(d: Declaration): string[] {
  const required = d.variables.filter((v) => v.required).map((v) => v.name);
  return [
    ...(d.network.access !== 'limited' ? [`network access ${LEVEL[d.network.access]}`] : []),
    ...(d.network.access === 'limited' && d.network.hosts.length ? [`allowed domains ${d.network.hosts.join(', ')}`] : []),
    ...(required.length ? [`${required.length === 1 ? 'the value of' : 'the values of'} ${required.join(', ')}`] : []),
  ];
}

/** Changes when what a person sets by hand changes, and not when a text or the order does. */
export function needsDigest(d: Declaration): string {
  const hosts = d.network.access === 'limited' ? [...d.network.hosts].sort() : [];
  return sha256(JSON.stringify([d.network.access, hosts, d.variables.filter((v) => v.required).map((v) => v.name).sort()]));
}

/** What a person confirmed about one environment, for one repository and revision (state.ts). */
interface Confirmed {
  environment: string;
  script_sha256: string | null;
  needs_sha256?: string | null;
}

/** What nobody confirmed yet of what an environment needs: the script it must run, and what only a person sets. */
export interface Open {
  script: boolean;
  manual: string[];
  /** The same environment was confirmed before, and what the repository needs changed since. */
  changed: boolean;
}

/** `script` is the setup script's text on the branch, null when there is none or the session runs it by itself. */
export function openNeeds(needs: Needs, script: string | null, confirmed: Confirmed | null, environment: string): Open {
  const same = confirmed !== null && confirmed.environment === environment;
  const d = needs.status === 'declared' ? needs.declaration : null;
  const manual = d ? manualParts(d) : [];
  const scriptOpen = script !== null && !(same && confirmed.script_sha256 === sha256(script));
  const manualOpen = manual.length > 0 && !(same && confirmed.needs_sha256 === (d && needsDigest(d)));
  return { script: scriptOpen, manual: manualOpen ? manual : [], changed: same && (scriptOpen || manualOpen) };
}
