// The account a launch belongs to, read from `claude auth status` of the official binary.
// Only a hash is kept: the binary shows no token, and no field of its output is stored in clear.

import { spawnSync } from 'node:child_process';
import { sha256 } from './body.ts';

export interface AuthStatus {
  loggedIn: boolean;
  authMethod: string | null;
  subscriptionType: string | null;
  account: string | null;
  /** The login, only to say which account a check is about; never stored. */
  email?: string | null;
  /** The organization's name, only to show it and to suggest an account name; never stored. */
  orgName?: string | null;
}

/** The `subscriptionType` values of `claude auth status` whose accounts can run cloud sessions, in the order the plans are named. */
export const CLOUD_PLANS = ['pro', 'max', 'ultra', 'team', 'enterprise'] as const;

/** The same plans as a person reads them; a test keeps it naming every plan of CLOUD_PLANS. */
export const CLOUD_PLAN_NAMES = 'Pro, Max, Ultra, Team or Enterprise';

/**
 * The plans of one person, with no company behind the account: Claude Code's server-managed settings exist only on
 * Team and Enterprise plans, so an account on one of these has no organization settings. `ultra` is not one of them
 * until it is known to be a plan of one person.
 */
export const INDIVIDUAL_PLANS = ['pro', 'max'] as const;
export type IndividualPlan = (typeof INDIVIDUAL_PLANS)[number];

/** The plan of a claude.ai login, as `claude auth status` names it, or null when there is none to read. */
export function accountPlan(auth: AuthStatus | null): string | null {
  return auth?.loggedIn && auth.authMethod === 'claude.ai' ? auth.subscriptionType : null;
}

/** The plan when it is one of INDIVIDUAL_PLANS, otherwise null (Team, Enterprise, Ultra, or a plan that cannot be read). */
export function individualPlan(plan: string | null): IndividualPlan | null {
  return (INDIVIDUAL_PLANS as readonly string[]).includes(plan ?? '') ? (plan as IndividualPlan) : null;
}

/** A plan as a person reads it: `max` is Max. */
export function planName(plan: string): string {
  return plan.charAt(0).toUpperCase() + plan.slice(1);
}

export function claudeBin(env: NodeJS.ProcessEnv = process.env): string {
  return env.KHAROS_CLAUDE_BIN || 'claude';
}

/** Parses `claude auth status` JSON output into what kharos needs. */
export function parseAuthStatus(raw: string): AuthStatus {
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { loggedIn: false, authMethod: null, subscriptionType: null, account: null, email: null, orgName: null };
  }
  const org = typeof v.orgId === 'string' ? v.orgId : '';
  const email = typeof v.email === 'string' ? v.email : '';
  return {
    loggedIn: v.loggedIn === true,
    authMethod: typeof v.authMethod === 'string' ? v.authMethod : null,
    subscriptionType: typeof v.subscriptionType === 'string' ? v.subscriptionType : null,
    // Organization and login together: two people in the same organization see different routines.
    account: org || email ? 'sha256:' + sha256(`${org}\n${email}`).slice(0, 32) : null,
    email: email || null,
    orgName: typeof v.orgName === 'string' && v.orgName ? v.orgName : null,
  };
}

export function readAuthStatus(env: NodeJS.ProcessEnv = process.env): AuthStatus | null {
  const r = spawnSync(claudeBin(env), ['auth', 'status'], { encoding: 'utf8', timeout: 15_000, env });
  if (r.error || typeof r.stdout !== 'string' || r.stdout.trim() === '') return null;
  return parseAuthStatus(r.stdout);
}
