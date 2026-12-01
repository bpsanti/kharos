#!/usr/bin/env node
// kharos in-session setup, version 1. When a person turned it on, kharos writes this file as
// .claude/hooks/kharos-setup.mjs, with .claude/kharos-setup.json, on the side branch of each launch, and
// writes both again at the next launch: do not edit them there.
//
// Claude Code runs it as a SessionStart hook, and only in cloud sessions (CLAUDE_CODE_REMOTE=true). It runs the
// repository's declared setup script once on this machine, when the cloud environment did not run that same
// script already:
//
// - The environment says so with a stamp, an empty file named after the script's SHA-256 that the line
//   `kharos env-guide` adds to the pasted script writes when it ends well. The platform keeps it with its
//   cached copy of the disk, so a session from that cache has it too.
// - This hook writes the same stamp after its own run, or a .failed one, so a resume, a clear or a compaction
//   of the session does not run the script again. The machine is the session's, so that is once per session.
// - It runs only the script kharos read on the launch branch, by its SHA-256: a script the session changed
//   later is never run.
//
// The script's output goes to a file on this machine, never to the session's context. The names of declared
// variables that are not set are told to the session; a value is never read beyond whether it is empty.
//
// No dependency, Node.js 18 or newer. The functions are exported so kharos tests them.

import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Where the stamps are: kept with the platform's disk copy, and writable whoever runs the script. */
export const STAMP_DIR = '/var/tmp';
export const STAMP_PREFIX = 'kharos-setup-';

/** What kharos writes about this launch, next to the hooks folder this script is in. */
export const CONFIG_FILE = 'kharos-setup.json';

/** How long the script may run; kharos gives the hook itself a longer timeout, so the cut is reported. */
export const RUN_LIMIT_MS = 12 * 60_000;

/**
 * @typedef {{ script: string, sha256: string, variables: string[] }} SetupConfig
 * @typedef {{ code: number | null, timedOut: boolean, error?: string }} RunResult
 * @typedef {{
 *   root: string, config: SetupConfig, env: Record<string, string | undefined>, source?: string,
 *   stampDir?: string, limitMs?: number,
 * }} SetupInput
 * @typedef {{ setup: 'ran' | 'already' | 'failed' | 'refused', missing: string[], text: string | null }} SetupResult
 */

/**
 * @param {unknown} v
 * @returns {SetupConfig}
 */
export function readSetupConfig(v) {
  const o = /** @type {Record<string, unknown>} */ (typeof v === 'object' && v !== null && !Array.isArray(v) ? v : {});
  const script = o.script;
  const sha256 = o.sha256;
  const variables = o.variables ?? [];
  if (o.version !== 1) throw new Error('"version" must be 1');
  if (typeof script !== 'string' || script === '' || path.isAbsolute(script) || script.split('/').includes('..')) throw new Error('"script" must be a path in the repository');
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) throw new Error('"sha256" must be a SHA-256');
  if (!Array.isArray(variables) || variables.some((x) => typeof x !== 'string')) throw new Error('"variables" must be a list of names');
  return { script, sha256, variables: /** @type {string[]} */ (variables) };
}

/** @param {string} file */
function digestOf(file) {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  } catch {
    return null;
  }
}

/** @param {string} file */
function touch(file) {
  try {
    fs.writeFileSync(file, '', { mode: 0o644 });
  } catch {
    // Without the stamp the next start runs the script again, which is only slower.
  }
}

/** A setup script of another version that this machine's disk copy was built with. */
function ranAnother(/** @type {string} */ dir, /** @type {string} */ sha256) {
  try {
    return fs.readdirSync(dir).some((f) => f.startsWith(STAMP_PREFIX) && /^[0-9a-f]{64}$/.test(f.slice(STAMP_PREFIX.length)) && !f.endsWith(sha256));
  } catch {
    return false;
  }
}

/**
 * Runs the script with bash in the clone, its output in a file only its user reads. Its own process group is
 * cut at the limit; what it leaves in the background when it ends by itself stays up for the session.
 * @param {string} script
 * @param {string} root
 * @param {Record<string, string | undefined>} env
 * @param {string} log
 * @param {number} limitMs
 * @returns {Promise<RunResult>}
 */
function run(script, root, env, log, limitMs) {
  return new Promise((resolve) => {
    /** @type {number | 'ignore'} */
    let out = 'ignore';
    try {
      // Another user's file of that name is not followed into or appended to.
      fs.rmSync(log, { force: true });
      out = fs.openSync(log, 'wx', 0o600);
    } catch {
      // The script runs all the same, with its output nowhere.
    }
    const child = spawn('bash', [script], { cwd: root, env, detached: true, stdio: ['ignore', out, out] });
    if (typeof out === 'number') fs.closeSync(out);
    let timedOut = false;
    const kill = () => {
      try {
        process.kill(-(/** @type {number} */ (child.pid)), 'SIGKILL');
      } catch {
        // it ended already
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, limitMs);
    const stop = () => {
      kill();
      process.exit(1);
    };
    process.once('SIGTERM', stop);
    process.once('SIGINT', stop);
    const done = (/** @type {RunResult} */ r) => {
      clearTimeout(timer);
      process.off('SIGTERM', stop);
      process.off('SIGINT', stop);
      resolve(r);
    };
    child.on('error', (err) => done({ code: null, timedOut: false, error: /** @type {NodeJS.ErrnoException} */ (err).code ?? 'error' }));
    child.on('exit', (code) => done({ code, timedOut }));
  });
}

/**
 * Runs the declared setup script when this machine never did, and says what the session must know; `text`
 * is null when there is nothing to say.
 * @param {SetupInput} input
 * @returns {Promise<SetupResult>}
 */
export async function setUp(input) {
  const { root, config, env } = input;
  const dir = input.stampDir ?? STAMP_DIR;
  const stamp = path.join(dir, `${STAMP_PREFIX}${config.sha256}`);
  const missing = config.variables.filter((name) => !env[name]);
  const names = missing.length
    ? `The repository declares ${missing.length === 1 ? 'a variable that is' : 'variables that are'} not set here: ${missing.join(', ')}. Only a person can set ${missing.length === 1 ? 'it' : 'them'}, in the environment's settings on claude.ai/code.`
    : null;
  /** @type {(setup: SetupResult['setup'], said: string | null, quiet?: boolean) => SetupResult} */
  const result = (setup, said, quiet = false) => {
    const parts = quiet ? [] : [said, names].filter((x) => x !== null);
    if (parts.length && (setup === 'failed' || setup === 'refused' || names)) parts.push('Say so in your final report.');
    return { setup, missing, text: parts.length ? `kharos environment: ${parts.join(' ')}` : null };
  };
  // After a resume, a clear or a compaction of the same session it was said already.
  const again = input.source !== undefined && input.source !== 'startup';
  if (fs.existsSync(stamp)) return result('already', null, again);
  if (fs.existsSync(`${stamp}.failed`)) return result('failed', `the setup script ${config.script} failed when this session started; its output is in ${stamp}.log.`, again);

  const script = path.join(root, config.script);
  const digest = digestOf(script);
  if (digest !== config.sha256) {
    return result('refused', `the setup script ${config.script} was not run: ${digest === null ? 'it cannot be read in this clone' : 'it is not the one kharos read on the launch branch'}.`, again);
  }
  const earlier = ranAnother(dir, config.sha256);
  const limitMs = input.limitMs ?? RUN_LIMIT_MS;
  const r = await run(script, root, env, `${stamp}.log`, limitMs);
  if (r.code === 0 && !r.timedOut) {
    touch(stamp);
    const why = earlier ? 'the environment ran another version of it' : 'the environment did not run it';
    return result('ran', `the setup script ${config.script} ran as this session started, since ${why}, and ended well.`);
  }
  touch(`${stamp}.failed`);
  const how = r.timedOut ? `did not end within ${Math.round(limitMs / 60_000)} minutes and was stopped` : r.error ? `could not start (${r.error})` : `failed with exit code ${r.code ?? 'unknown'}`;
  return result('failed', `the setup script ${config.script} ran as this session started and ${how}, so a tool or dependency may be missing; its output is in ${stamp}.log.`);
}

/**
 * The hook's JSON answer, or null for none.
 * @param {SetupResult} r
 */
export function setupOutput(r) {
  if (r.text === null) return null;
  return { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: r.text }, systemMessage: r.text };
}

async function main() {
  if (process.env.CLAUDE_CODE_REMOTE !== 'true') return;
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  let source;
  try {
    source = JSON.parse(raw)?.source;
  } catch {
    // An input that cannot be read says nothing about the source: the hook still sets the machine up.
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  let config;
  try {
    config = readSetupConfig(JSON.parse(fs.readFileSync(path.join(here, '..', CONFIG_FILE), 'utf8')));
  } catch (err) {
    process.stderr.write(`kharos: ${CONFIG_FILE} cannot be used: ${/** @type {Error} */ (err).message}\n`);
    process.exitCode = 1;
    return;
  }
  const r = await setUp({ root: path.join(here, '..', '..'), config, env: process.env, ...(typeof source === 'string' ? { source } : {}) });
  const out = setupOutput(r);
  if (out) process.stdout.write(JSON.stringify(out) + '\n');
}

/** Whether Node.js runs this file itself (not an import); the main module's URL has its links resolved. */
function isMain() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) await main();
