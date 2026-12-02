// `kharos env-check`: the .kharos/environment.json and the setup script of a checkout, checked before a person
// commits them. It reads those two files and runs nothing but `bash -n`, which parses the script and executes
// none of it. /kharos:env-draft ends with it, so what it drafts has the shape a launch reads.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DECLARATION_PATH, LEVEL, manualParts, MAX_SCRIPT_BYTES, readNeeds, SECRET_RE, type Declaration } from './declaration.ts';
import { stampedScript } from './setup-hook.ts';

export interface DraftCheck {
  ok: boolean;
  lines: string[];
}

function read(file: string): { text: string } | { error: string } | null {
  try {
    if (!fs.statSync(file).isFile()) return { error: 'it is not a file' };
    return { text: fs.readFileSync(file, 'utf8') };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return code === 'ENOENT' || code === 'ENOTDIR' ? null : { error: code ?? 'error' };
  }
}

/** The lines of a script that are code, for checks a comment must not trip. */
function code(script: string): string {
  return script.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
}

function checkScript(root: string, d: Declaration, rel: string): { problems: string[]; notes: string[] } {
  const problems: string[] = [];
  const notes: string[] = [];
  const full = path.join(root, rel);
  const found = read(full);
  if (found === null) return { problems: [`${rel} does not exist`], notes };
  if ('error' in found) return { problems: [`${rel} cannot be read (${found.error})`], notes };
  // A clone on another machine follows no link out of the repository.
  if (path.relative(fs.realpathSync(root), fs.realpathSync(full)).startsWith('..')) return { problems: [`${rel} leads outside the repository`], notes };
  const { text } = found;
  if (!/^#!.*\b(?:ba)?sh\b/.test(text)) problems.push(`${rel} must start with a shell line such as "#!/bin/bash": it runs with Bash, pasted or in the session`);
  const size = Buffer.byteLength(stampedScript(text));
  if (size > MAX_SCRIPT_BYTES) problems.push(`${rel} is ${size} bytes to paste; a setup script holds up to ${MAX_SCRIPT_BYTES}`);
  if (text.includes('\r')) problems.push(`${rel} has carriage returns, which Bash does not read as line ends`);
  if (SECRET_RE.test(text)) problems.push(`${rel} holds something that looks like a credential; take it out (it is not shown here)`);
  const parsed = spawnSync('bash', ['-n', full], { encoding: 'utf8', timeout: 10_000 });
  if (parsed.error) notes.push(`${rel}: its syntax was not checked (bash could not start)`);
  else if (parsed.status !== 0) problems.push(`${rel} does not parse (bash -n, exit ${parsed.status ?? 'unknown'})`);
  const body = code(text);
  const used = d.variables.map((v) => v.name).filter((n) => new RegExp(`\\$\\{?[#!]?${n}\\b`).test(body));
  if (used.length) notes.push(`${rel} reads ${used.join(', ')}: pasted, a setup script runs before the environment's variables are set, so it must work without ${used.length === 1 ? 'it' : 'them'}`);
  if (/^\s*trap\s+(?!-\s)[^\n]*\b(?:EXIT|0)\s*(?:#.*)?$/m.test(body)) notes.push(`${rel} sets an EXIT trap, which replaces the line that says which version ran: with the in-session setup on, sessions run it again even when the environment did`);
  return { problems, notes };
}

export function checkDraft(root: string, shown: string = root, then: 'commit' | 'save' = 'commit'): DraftCheck {
  const lines = [`kharos env-check: ${shown}`];
  const file = read(path.join(root, DECLARATION_PATH));
  if (file === null) return { ok: false, lines: [...lines, `declaration: missing ${DECLARATION_PATH}`, 'result: not ready'] };
  const needs = readNeeds('error' in file ? { status: 'unreadable', error: file.error } : { status: 'found', text: file.text });
  if (needs.status !== 'declared') return { ok: false, lines: [...lines, `declaration: ${needs.status === 'none' ? 'missing' : needs.status} ${DECLARATION_PATH}${'error' in needs ? `: ${needs.error}` : ''}`, 'result: not ready'] };
  const d = needs.declaration;
  lines.push(`declaration: ok ${DECLARATION_PATH}`);
  const { problems, notes } = d.setup_script === null ? { problems: [], notes: [] } : checkScript(root, d, d.setup_script);
  lines.push(d.setup_script === null ? 'setup script: none, as declared' : problems.length ? `setup script: not ready ${d.setup_script}` : `setup script: ok ${d.setup_script}`);
  for (const p of problems) lines.push(`  problem: ${p}`);
  for (const n of notes) lines.push(`  note: ${n}`);
  lines.push(`network: ${LEVEL[d.network.access]}${d.network.hosts.length ? ` (${d.network.hosts.join(', ')})` : ''}`);
  for (const v of d.variables) lines.push(`variable: ${v.name} (${v.required ? 'required' : 'optional'})${v.purpose ? `: ${v.purpose}` : ''}`);
  const manual = manualParts(d);
  lines.push(`still manual on claude.ai/code: ${manual.length ? manual.join('; ') : 'nothing; a launch works on the "Default" environment with the in-session setup'}`);
  const ok = problems.length === 0;
  lines.push(ok ? `result: ready to review and ${then}` : 'result: not ready');
  return { ok, lines };
}
