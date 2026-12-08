// Which calls the kharos mod draws: the arguments of /kharos:list it answers, and the `kharos setup` commands
// whose list it draws under the call. Pure, so the tests of the CLI can run it too.

/** The arguments of /kharos:list the mod draws: none or --all; anything else goes to the skill, which explains. */
export function listArgs(args: string): string[] | null {
  const words = args.trim().split(/\s+/).filter((w) => w !== '');
  if (words.length === 0) return [];
  if (words.length === 1 && words[0] === '--all') return ['--all'];
  return null;
}

/**
 * The repository of a `kharos setup` command that prints the checklist, as the setup skill runs it
 * (`/bin/sh ".../scripts/kharos" setup --repo owner/name ...`); null for any other command, and for one that
 * prints data instead (`--json`, `--last`).
 */
export function setupRepo(command: unknown): string | null {
  if (typeof command !== 'string' || !/(^|[\s/"'])kharos["']?\s+setup\s/.test(command)) return null;
  if (/\s--(last|json)\b/.test(command)) return null;
  const repo = /\s--repo[\s=]+["']?([\w.-]+\/[\w.-]+)/.exec(command);
  return repo ? (repo[1] ?? null) : null;
}
