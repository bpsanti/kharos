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
  assert.match(t, /then the question after "The question, its own text", with its options in that order, the first labeled \(recommended\), which is `unblock-all` whenever the output offers it, each with the preview printed between its markers, exactly as printed and never shortened/);
  assert.match(t, /The option with the statement "this account has no organization settings" comes after the others and is never labeled recommended; never pick it for the person/);
  assert.match(t, /The label changes only the order and the wording: it never answers for the person, and nothing is turned on until they pick it and setup runs with its token\./);
  assert.match(t, /`--unblock-expect <the token it printed>`/);
  assert.match(t, /When the output does not offer `unblock-all` \(it has nothing to change without the statement\), do not offer it: the output's options are as-is, recommended, and the option with the statement\./);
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
  assert.match(ready, /the in-session setup first and labeled \(recommended\), each with the preview printed between its markers, exactly as printed/);
  assert.match(ready, /Never pick the in-session setup for the person\./);
  assert.match(ready, /Yes and no say what the environment has, which only the person knows: neither is labeled recommended/);
  assert.match(item(s, 'ask-adopt'), /with no option labeled recommended: only the person knows/);
  const accounts = item(s, 'ask-accounts');
  assert.match(accounts, /Each account the output lists as `new account`, in that order, is labeled \(recommended\); "None of these" comes last in each question, unlabeled\./);
  assert.doesNotMatch(accounts, /"None of these"[^.]*\(recommended\)|No option is labeled recommended/, 'the label never goes to "None of these", and is not missing');
  assert.match(accounts, /The first question's text says what the output prints after "The question says": what declaring does \(kharos can launch on it when the person names it, and never picks an account\) and costs, and that only the person knows whether an account is theirs to use\./);
  assert.match(accounts, /the questions stay multiSelect, nothing is preselected, and an account is declared only when the person picks it\./);
  assert.match(item(s, 'ask-adopt'), /with no option labeled recommended: only the person knows/, 'adopt stays without a recommendation');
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

test('skills: in a question that uses previews, each preview holds what its option says, the text to confirm is paged before it, and nothing is only in a description', () => {
  const s = skill('setup');
  const perm = item(s, 'ask-permissions');
  assert.match(perm, /first the questions of pages \("Read what unblock all frees, pages \.\.\."\), each page the preview of its option, exactly as printed between its markers, and picking one answers nothing/);
  assert.match(perm, /A terminal that draws previews shows no description of any option, and does not draw a long preview at all \("can't show the full preview"\), so each option's preview holds only what it says, first: its does and trade-off lines, its note \(the parts it leaves out\), what picking it confirms \(all of what unblock all frees, auto mode for every session of the account included\), and, for the statement option, the statement, that kharos cannot check it and its check; the whole text it confirms is on the pages/);
  assert.match(perm, /A description may repeat its preview, never hold anything alone\./);
  assert.match(perm, /A call holds at most 4 questions: when the pages and this question leave no room for another question of this step \(the environment, its setup script, open sessions\), ask that one in a call of its own first\./);
  assert.match(perm, /"Read all of it first" is not a yes/);
  assert.match(s, /add that question to the AskUserQuestion call of this step when the call has room for it \(at most 4 questions\), otherwise ask it in a call of its own first/);
  const ready = item(s, 'ask-environment-ready');
  assert.match(ready, /a terminal that draws previews shows no description, so what picking the in-session setup turns on, its does and trade-off lines, and what yes and no mean are in the previews, and a description may only repeat them/);
  assert.match(item(s, 'ask-env-draft'), /Each question's own text is what `show` prints for it, with the notice of a page cut short and where to read it whole: a terminal that draws previews shows no description, so a description may only repeat a preview\./);
  const p = skill('permissions');
  assert.match(p, /Ask one AskUserQuestion call laid out exactly as the output prints it after the text: first the questions of pages/);
  assert.match(p, /so each option's preview holds only what it does, costs, leaves out and confirms, and the whole text is on the pages; the question's own text says what to do when a preview is cut or not drawn\. A description may repeat its preview, never hold anything alone\. Never shorten the text or a page\./);
  assert.match(p, /its preview says that kharos cannot check the statement and the check to make first/);
  // Nothing the person must see is put in a description alone.
  for (const [name, text] of [['ask-permissions', perm], ['ask-environment-ready', ready], ['ask-env-draft', item(s, 'ask-env-draft')], ['permissions', p]] as const) {
    assert.doesNotMatch(text, /(its|whose|the) description (says|gives|holds)/, `${name}: nothing only in a description`);
    assert.doesNotMatch(text, /in the description\b/, `${name}: nothing only in a description`);
  }
});

test('permissions skill: the yes of on comes first, labeled recommended; the statement and off get no recommendation', () => {
  const t = skill('permissions');
  assert.match(t, /For `on`, the yes comes first, labeled \(recommended\); the option with the statement that this account has no organization settings comes after it, never labeled recommended/);
  assert.match(t, /For `off`, no option is labeled recommended, since the person asked to take it back\./);
  assert.match(t, /Never pick it for the person, and never treat the first yes as that statement\./);
  assert.match(t, /Only on an explicit yes, run the `kharos permissions unblock-all on --expect <token>` command/);
});
