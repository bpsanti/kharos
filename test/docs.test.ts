// The README and docs against the code: every kharos command and flag they cite exists, in the CLI help or in
// the plugin's commands, and every relative link leads to a file and a heading that exist.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { actionNames } from '../src/actions.ts';
import { COMMAND_FLAGS } from '../src/cli.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = ['README.md', ...fs.readdirSync(path.join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).sort().map((f) => `docs/${f}`)];
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** The documents whose flags are all kharos's own; the others also cite flags of claude, git and npm alone. */
const FLAGS_ARE_KHAROS = new Set(['README.md', 'docs/commands.md']);

type Flags = Map<string, Set<string>>;
const FLAG = /--[a-z][a-z-]*/g;
const flagsOf = (text: string) => [...text.matchAll(FLAG)].map((m) => m[0].slice(2));

/** Each command of `kharos help` with the flags it lists. A part of a line that starts with no command is more of the one before it. */
function parseHelp(usage: string): Flags {
  const commands: Flags = new Map();
  const lines: string[] = [];
  for (const line of usage.split('\n').slice(1)) {
    if (/^ {4,}/.test(line) && lines.length) lines[lines.length - 1] += ` ${line.trim()}`;
    else lines.push(line.trim());
  }
  for (const line of lines) {
    let current: Set<string> | null = null;
    for (const part of line.split(' | ')) {
      const name = /^(permissions [a-z-]+|[a-z][a-z-]*)/.exec(part)?.[0];
      if (name) {
        current = commands.get(name) ?? new Set();
        commands.set(name, current);
      }
      for (const flag of flagsOf(part)) current?.add(flag);
    }
  }
  // The CLI takes it, and the help does not list itself.
  commands.set('help', new Set());
  return commands;
}

/** Each plugin command with the flags of its argument-hint. */
function pluginCommands(): Flags {
  return new Map(
    actionNames(ROOT).map((name) => {
      const hint = /^argument-hint: (.*)$/m.exec(read(`skills/${name}/SKILL.md`))?.[1] ?? '';
      return [name, new Set(flagsOf(hint))];
    }),
  );
}

/** The code of a Markdown text: fenced blocks line by line, and inline spans. */
function codeOf(markdown: string): string[] {
  const code: string[] = [];
  const rest = markdown.replace(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```/gm, (_all, body: string) => {
    code.push(...body.split('\n').map((l) => l.trim()).filter(Boolean));
    return '';
  });
  for (const m of rest.matchAll(/`([^`\n]+)`/g)) code.push((m[1] as string).replaceAll('\\|', '|'));
  return code;
}

/** Commands of kharos in a piece of code, each with the text after it up to the next one or the end of its shell command. */
function citations(code: string): Array<{ plugin: boolean; name: string; rest: string }> {
  const out: Array<{ plugin: boolean; name: string; rest: string }> = [];
  // `kharos` runs where a command can start; elsewhere it is a word of a quoted text.
  const re = /((?<![\w.])\/kharos[: ]|(?<=^|[|&;!(] ?)kharos )([a-z][a-z-]*)/g;
  const found = [...code.matchAll(re)];
  found.forEach((m, i) => {
    const start = (m.index ?? 0) + m[0].length;
    const tail = code.slice(start, found[i + 1]?.index);
    out.push({ plugin: (m[1] as string).startsWith('/'), name: m[2] as string, rest: tail.split(/ [|&;<] | #/)[0] as string });
  });
  return out;
}

/**
 * The problems of the kharos commands and flags a document cites; empty when all exist. `alone` also checks
 * a flag cited with no command, which in some documents is a flag of another program.
 */
export function citedProblems(markdown: string, cli: Flags, plugin: Flags, alone = true): string[] {
  const problems: string[] = [];
  const known = new Set([...cli.values(), ...plugin.values()].flatMap((s) => [...s]));
  for (const code of codeOf(markdown)) {
    for (const c of citations(code)) {
      const sub = /^ ([a-z][a-z-]*)/.exec(c.rest)?.[1];
      const name = !c.plugin && c.name === 'permissions' ? `permissions ${sub ?? ''}` : c.name;
      const flags = (c.plugin ? plugin : cli).get(name);
      const shown = `${c.plugin ? '/kharos:' : 'kharos '}${name}`;
      if (!flags) problems.push(`${shown} does not exist (in: ${code})`);
      // What is quoted is an instruction or a message, not the command's own flags.
      else for (const flag of flagsOf(c.rest.replace(/"[^"]*"/g, '""'))) if (!flags.has(flag)) problems.push(`${shown} has no --${flag} (in: ${code})`);
    }
    // A flag cited alone (`--ask-stop`, `--profile <name>`) must be a flag of some command.
    const flag = alone ? /^--([a-z][a-z-]*)(?: <[^>]+>| [\w.-]+)?$/.exec(code)?.[1] : undefined;
    if (flag && !known.has(flag)) problems.push(`--${flag} is a flag of no kharos command`);
  }
  return problems;
}

/** A GitHub heading anchor. */
export function slug(heading: string): string {
  return heading
    .trim()
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

function headings(file: string): Set<string> {
  const text = read(file).replace(/^```[\s\S]*?^```/gm, '');
  const seen = new Map<string, number>();
  const out = new Set<string>();
  for (const m of text.matchAll(/^#{1,6} (.+)$/gm)) {
    const s = slug(m[1] as string);
    const n = seen.get(s) ?? 0;
    seen.set(s, n + 1);
    out.add(n === 0 ? s : `${s}-${n}`);
  }
  return out;
}

/** The relative links of a document that lead nowhere. */
export function brokenLinks(file: string): string[] {
  const text = read(file).replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]*`/g, '');
  const targets = [...text.matchAll(/\]\(([^)\s]+)\)/g), ...text.matchAll(/(?:src|srcset|href)="([^"]+)"/g)].map((m) => m[1] as string);
  return targets
    .filter((t) => !/^[a-z]+:/.test(t))
    .flatMap((t) => {
      const [rel, anchor] = t.split('#');
      const target = rel ? path.posix.normalize(path.posix.join(path.posix.dirname(file), rel)) : file;
      if (!fs.existsSync(path.join(ROOT, target))) return [`${file}: ${t}: no such file`];
      if (anchor !== undefined && target.endsWith('.md') && !headings(target).has(anchor)) return [`${file}: ${t}: no such heading`];
      return [];
    });
}

const help = () => parseHelp(execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src/cli.ts'), 'help'], { encoding: 'utf8' }));

test('docs: the help lists every command with the flags the CLI takes', () => {
  const listed = help();
  for (const [name, spec] of Object.entries(COMMAND_FLAGS)) {
    assert.ok(listed.has(name), `kharos help lists ${name}`);
    assert.deepEqual([...(listed.get(name) as Set<string>)].sort(), [...spec.booleans, ...spec.values].sort(), `flags of ${name}`);
  }
});

for (const file of DOCS) {
  test(`docs: every kharos command and flag cited in ${file} exists`, () => {
    assert.deepEqual(citedProblems(read(file), help(), pluginCommands(), FLAGS_ARE_KHAROS.has(file)), []);
  });
  test(`docs: every relative link of ${file} leads to a file and heading that exist`, () => {
    assert.deepEqual(brokenLinks(file), []);
  });
}

test('docs: the README names every plugin command', () => {
  for (const name of pluginCommands().keys()) assert.match(read('README.md'), new RegExp(`/kharos:${name}\\b`));
});

test('docs: a command or flag that does not exist is reported', () => {
  const problems = (md: string) => citedProblems(md, help(), pluginCommands());
  assert.equal(problems('Run `/kharos:watch`.').length, 1);
  assert.equal(problems('Run `kharos due`.').length, 1);
  assert.equal(problems('Run `/kharos:close k-0001 --stopped`.').length, 1);
  assert.equal(problems('Run `kharos close <id> --deadline 10`.').length, 1);
  assert.equal(problems('Take `--deadline`.').length, 1);
  assert.equal(problems('```\n/kharos:run "x" --deadline 5\n```').length, 1);
  assert.equal(problems('Run `kharos permissions show`.').length, 1);
  assert.deepEqual(problems('Run `/kharos:close k-0001 --ask-stop`, `kharos log <id> --full`, `/kharos run "use --deadline"`.'), []);
});
