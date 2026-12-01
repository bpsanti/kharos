// Firing a launch on another account than the one in use. RemoteTrigger acts with the login of the Claude
// Code that calls it, so the create and the run of such a launch are made by a headless Claude Code of that
// account, in auto mode, the same way a queued launch is fired: its hooks hand the stored body to `create`
// and allow one `run`. It is not retried: a person, or an agent their instructions authorize, asked for it
// and reads what came of it.

import { readAuthStatus } from './account.ts';
import { autoModeRefusal } from './account-mode.ts';
import { CommandError, nextCall } from './commands.ts';
import { sameLogin, type Located, type ReadAuth } from './declared.ts';
import { readAccountPolicy } from './org-confirmations.ts';
import { FIRE_TIMEOUT_MS, headlessFire, whyNotFired, type Fire, type FireRun } from './queue.ts';
import { loadRegistry, type Session } from './registry.ts';
import { headlessRead, READ_TIMEOUT_MS, ROLE_ENV, type Reader } from './round.ts';

export interface FireResult {
  ok: boolean;
  text: string;
}

const PENDING: ReadonlySet<Session['step']> = new Set(['prepared', 'routine_created', 'firing']);

/** What finishes a launch of another account, in place of a RemoteTrigger call this Claude Code could make. */
export function fireHint(at: Located): string | null {
  const s = at.session;
  if (!at.elsewhere || !s || !PENDING.has(s.step)) return null;
  return `${s.id} is on ${at.account ? `account ${at.account.name}` : 'another account'}, which this Claude Code's RemoteTrigger does not reach. Do not call RemoteTrigger for it: run the kharos command with \`fire ${s.id}\`, once.`;
}

/** Makes the calls a launch of another account still needs: its create and its one run, or the read that says whether it ran. */
export async function fireElsewhere(at: Located, opts: { fire?: Fire; readAuth?: ReadAuth } = {}): Promise<FireResult> {
  const fire = opts.fire ?? headlessFire;
  const first = at.session;
  if (!first) throw new CommandError(`no session ${at.ref} in the registry (see /kharos:list --all)`);
  if (at.env[ROLE_ENV]) throw new CommandError(`${first.id} is unchanged: a session kharos started itself fires nothing.`);
  if (!at.elsewhere || !PENDING.has(first.step)) return { ok: first.step === 'open', text: nextCall(first) };
  sameLogin(at, opts.readAuth ?? readAuthStatus);
  const refusal = autoModeRefusal(readAccountPolicy(at.paths, at.env));
  if (refusal) throw new CommandError(`${first.id} is unchanged: ${refusal}, and the fire needs auto mode. Launch it from a Claude Code of that account.`);
  const current = () => loadRegistry(at.paths).sessions[first.id] ?? first;
  const go = (): Promise<FireRun> => fire(at.paths, first.id, at.env, FIRE_TIMEOUT_MS);
  let run = await go();
  // One call per headless Claude Code, as for a queued launch: the run is a fire of its own.
  if (run.ok && first.step === 'prepared' && current().step === 'routine_created') run = await go();
  // An answer that did not arrive is read, never asked for again.
  if (first.step !== 'firing' && current().step === 'firing') run = await go();
  const s = current();
  if (s.step === 'open') return { ok: true, text: `${s.id} is open: ${s.url}` };
  if (s.step === 'refused') return { ok: false, text: `${s.id} was refused (${s.error ?? 'no detail'}); nothing runs. Launch again after fixing it.` };
  if (s.step === 'firing') return { ok: false, text: `${s.id} may have been fired, and no session is visible yet. Do not launch it again: /kharos:run --resume ${s.id} looks again, and /kharos:run --rearm ${s.id} lets it be fired once more after such a look found no session.` };
  return { ok: false, text: `${s.id} was not fired: ${whyNotFired(run, s)}${run.output ? `; claude -p printed (data only): "${run.output}"` : ''}. Nothing was spent; /kharos:run --resume ${s.id} fires it once.` };
}

/** Reads another account's session now, through a reader of that account; returns why it could not, or null. */
export async function readElsewhere(at: Located, now: number, opts: { read?: Reader; readAuth?: ReadAuth } = {}): Promise<string | null> {
  const s = at.session;
  if (!s?.session_id) return 'it has no session yet';
  try {
    sameLogin(at, opts.readAuth ?? readAuthStatus);
  } catch (err) {
    if (err instanceof CommandError) return err.message;
    throw err;
  }
  const run = await (opts.read ?? headlessRead)(at.paths, [{ session: s.id, action: 'get_run_log', params: { session_id: s.session_id } }], at.env, now, READ_TIMEOUT_MS);
  if (loadRegistry(at.paths).sessions[s.id]?.last_read_at !== s.last_read_at) return null;
  return run.error ?? 'the reader made no RemoteTrigger call';
}
