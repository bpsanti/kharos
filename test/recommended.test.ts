// The questions that live in the skills' own text: each puts the answer that makes kharos easier to use first,
// labeled recommended, never answers for the person, and keeps out of the easy path what only the person can say.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..');
const skill = (name: string) => fs.readFileSync(path.join(ROOT, 'skills', name, 'SKILL.md'), 'utf8');
/** The text of one `next:` item of the setup skill, up to the next item. */
function item(text: string, next: string): string {
  const at = text.indexOf(`   - \`next: ${next}\``);
  assert.ok(at >= 0, next);
  const end = text.indexOf('\n   - ', at + 1);
  return text.slice(at, end < 0 ? undefined : end);
}

test('setup skill: the permission question offers unblock all first, labeled recommended, and only the token turns it on', () => {
  const t = item(skill('setup'), 'ask-permissions');
  assert.match(t, /in its order: the recommended one first, labeled \(recommended\), which is `unblock-all` whenever it is offered/);
  assert.match(t, /each with its one-line "does" and "trade-off" in the description/);
  assert.match(t, /the whole text the output prints after "Unblock all, everything it frees", exactly as printed, never a summary of it/);
  assert.match(t, /as the preview of the yes option, which comes first, labeled \(recommended\)/);
  assert.match(t, /after the others and never labeled recommended/, 'the statement stays out of the easy path');
  assert.match(t, /never pick it for the person/);
  assert.match(t, /The label changes only the order and the wording: it never answers for the person, and nothing is turned on until they pick it and setup runs with its token\./);
  assert.match(t, /with `--unblock-expect <the token it printed>`/);
});

test('setup skill: the initial commit, the draft and the in-session setup put their recommended answer first; facts only the person knows get none', () => {
  const s = skill('setup');
  const commit = item(s, 'ask-initial-commit');
  assert.match(commit, /with Yes \(recommended\) first, then No\./);
  assert.match(commit, /Only on an explicit yes, run `kharos repo-init/);
  assert.match(commit, /Never write to the repository without that yes\./);
  const draft = item(s, 'ask-env-draft');
  assert.match(draft, /as it is, with Yes \(recommended\) first, then No\./);
  const ready = item(s, 'ask-environment-ready');
  assert.match(ready, /offer it too, first and labeled \(recommended\), with its "does" and "trade-off" lines, exactly as printed/);
  assert.match(ready, /Never pick it for the person\./);
  assert.match(ready, /Yes and no say what the environment has, which only the person knows: neither is labeled recommended/);
  assert.match(item(s, 'ask-adopt'), /with no option labeled recommended: only the person knows/);
  assert.match(item(s, 'ask-accounts'), /No option is labeled recommended: only the person knows which accounts are theirs\./);
  assert.match(item(s, 'ask-accounts'), /Never declare an account the person did not pick, never pick one for them/);
});

test('setup skill: the pull request of the draft is a choice with no typed answer, the files paged over the previews, yes first, and only a pick of yes counts', () => {
  const t = item(skill('setup'), 'ask-env-draft');
  assert.match(t, /run `kharos env-draft show --repo <owner\/repo> --revision <the branch> --from-reading`, with the `Could not determine` lines of the reading on stdin/);
  assert.match(t, /Second question, when its last line is `next: ask-env-pr`: one AskUserQuestion call laid out exactly as `show` prints it, so the person chooses with no typed answer and sees the files whole when choosing\./);
  assert.match(t, /`show` pages the files over the options of up to three questions \(each page is the preview of its option, exactly as printed between its markers\), and the last question is the yes or no: "Yes, open the pull request" \(recommended\), "Show the files whole first", "No"/);
  assert.match(t, /Before the call, in the same message, write each file whole, .* a second way to read them, never the only one/);
  assert.match(t, /Never shorten a file or a page\./);
  assert.match(t, /When `show` says the files do not fit the previews, first end your turn with one message/);
  assert.match(t, /Only a pick of the yes option is the yes\. A page, Other, a note, a change the person asks for, a dismissed question, or an answer given by itself because the question timed out is not one/);
  assert.match(t, /On yes, run the command it prints after "Yes runs:", exactly as printed/);
  assert.doesNotMatch(t, /do not use AskUserQuestion here/);
});

test('setup skill: text to confirm is written before the question, each option that carries it says a cut preview did not show all of it, and reading it first is not a yes', () => {
  const s = skill('setup');
  const perm = item(s, 'ask-permissions');
  assert.match(perm, /gives its note, when the output prints one, word for word \(the parts it leaves out here\)/);
  assert.match(perm, /When the output does not offer `unblock-all` \(it has nothing to change without the statement below\), do not offer it: offer as-is, recommended, and the option with the statement\./);
  assert.match(perm, /write it whole before the question too, say in the description of each option that carries it that a preview cut short did not show all of it, and offer "Read all of it first" as an option of its own; that option is not a yes/);
  assert.match(item(s, 'ask-environment-ready'), /and written before the question too; its description says that picking it turns it on for this profile, and that a preview cut short did not show all of it/);
  assert.match(skill('permissions'), /offer "Read all of it first" as an option of its own, which is not a yes/);
});

test('permissions skill: the yes of on comes first, labeled recommended; the statement and off get no recommendation', () => {
  const t = skill('permissions');
  assert.match(t, /its yes option, first and labeled \(recommended\) for `on`, says the person accepts all of it/);
  assert.match(t, /for `off`, no option is labeled recommended, since the person asked to take it back/);
  assert.match(t, /That option comes after the first yes and is never labeled recommended\. Never pick it for the person/);
  assert.match(t, /Only on an explicit yes, run the `kharos permissions unblock-all on --expect <token>` command/);
});
