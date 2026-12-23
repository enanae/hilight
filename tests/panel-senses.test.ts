/** Which of a word's definitions the word panel shows first, by the sentence the word stands in. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterEach, expect, it } from 'vitest';
import { panelSenses } from '../src/app/components/word-panel/panel-senses';
import { language } from '../src/app/state';
import { loadParadigms } from '../src/forms/paradigms';
import { setFormTable } from '../src/forms/registry';
import { joinTables, parseFormTable } from '../src/forms/table';
import type { WordInSentence } from '../src/app/sentence-help';
import type { DictionaryEntry } from '../src/types';

afterEach(() => setFormTable('nb', null));

function shownFirst(lang: string, entry: DictionaryEntry, around: WordInSentence): string | undefined {
  language.value = lang;
  const { senses, here } = panelSenses({ word: entry.word, anchor: new DOMRect(), result: null }, { ok: true, entry }, around);
  return senses[here]?.text;
}

it('shows the definition of the dictionary word that the words after it point to', async () => {
  const table = (file: string) => parseFormTable(gunzipSync(readFileSync(`public/forms/${file}`)).toString('utf8'));
  setFormTable('nb', joinTables([table('forms.nb.wiktionary.txt.gz'), table('forms.nb.ordbank.txt.gz')]));
  const paradigms = gunzipSync(readFileSync('public/forms/paradigms.nb.txt.gz')).toString('utf8');
  await loadParadigms('nb', async () => new Response(paradigms));
  const la: DictionaryEntry = {
    word: 'la',
    phonetic: '',
    definitions: [{ partOfSpeech: 'Verb', text: 'to let' }, { partOfSpeech: 'Verb', text: 'past tense of legge', formOf: true, lemma: 'legge' }],
    lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to lay', of: 'legge' }],
  };
  expect(shownFirst('nb', la, { sentence: 'Hun la en plan.', before: 'Hun ', word: 'la', after: ' en plan.' })).toBe('to lay');
}, 30_000);

it('passes over a definition that holds only inside a phrase the sentence does not have', () => {
  const bakket: DictionaryEntry = {
    word: 'bakket',
    phonetic: '',
    definitions: [{ partOfSpeech: 'Verb', text: 'in the phrase bakke op: to back (up), to support' }, { partOfSpeech: 'Verb', text: 'to reverse' }],
  };
  expect(shownFirst('da', bakket, { sentence: 'begge to er bakket ud igen', before: 'begge to er ', word: 'bakket', after: ' ud igen' })).toBe('to reverse');
});
