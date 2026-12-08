/**
 * A phrase's own dictionary entry (story PD2): many idioms and set phrases have one ("echar de menos: to miss someone
 * or something"), which is a better definition than a machine translation. The phrase is looked up as printed, then
 * with its words as saved, then with each word in its dictionary form ("echo de menos" finds "echar de menos"); for a
 * Spanish reflexive verb the pronoun goes after it ("se dio cuenta" finds "darse cuenta"). Only an entry of the phrase
 * itself counts: no other forms, search or parts (lookupExact).
 */
import { wordKeyOf } from '../text/word-key';
import { writtenWithoutSpaces } from '../text/script';
import { lookupExact } from '../dictionary/lookup';
import type { DictionaryEntry } from '../types';
import type { PhraseDefinition } from './db';
import { forms } from './forms';

/** Spanish pronouns that go after a verb's dictionary form ("se dio cuenta": "darse cuenta"). */
const REFLEXIVE: Record<string, readonly string[]> = { es: ['me', 'te', 'se', 'nos', 'os'] };
const VERB_END = /(?:ar|er|ir|ír)$/;

/** The forms a phrase is looked up under, in order, each once. */
export function phraseCandidates(language: string, printed: string, words: readonly string[], formOf: (word: string) => string): string[] {
  const asPrinted = wordKeyOf(printed, language).replace(/\s+/g, ' ');
  const lemmas = words.map(formOf);
  // Japanese and Chinese write a phrase without spaces: "で雨やみを待つ", never "で 雨 やみ を 待つ" (R18).
  if (writtenWithoutSpaces(language)) return [...new Set([asPrinted.replace(/ /g, ''), words.join(''), lemmas.join('')])];
  const out = [asPrinted, words.join(' '), lemmas.join(' ')];
  const pronoun = lemmas[0];
  const verb = lemmas[1];
  if (pronoun && verb && REFLEXIVE[language]?.includes(pronoun) && VERB_END.test(verb)) out.push([`${verb}se`, ...lemmas.slice(2)].join(' '));
  return [...new Set(out.filter((form) => form.includes(' ')))];
}

/** The entry's first definition that is its own, not a pointer to another form. */
function firstDefinition(entry: DictionaryEntry): string | null {
  return entry.definitions.find((d) => !d.formOf)?.text ?? entry.lemmaDefinitions?.find((d) => !d.formOf)?.text ?? null;
}

export type PhraseLookup = { kind: 'found'; definition: PhraseDefinition } | { kind: 'missing' } | { kind: 'offline' };

/** Answers of this session, by language and phrase: a phrase is asked for once. Failed lookups are not kept. */
const answers = new Map<string, Promise<PhraseLookup>>();

/** Look a phrase up in the dictionary. Its words are the saved forms of its words, in order. */
export function lookUpPhrase(language: string, printed: string, words: readonly string[]): Promise<PhraseLookup> {
  const key = `${language}\n${words.join(' ')}`;
  let answer = answers.get(key);
  if (!answer) {
    answer = find(language, printed, words);
    answers.set(key, answer);
    void answer.then((found) => {
      if (found.kind === 'offline') answers.delete(key);
    });
  }
  return answer;
}

async function find(language: string, printed: string, words: readonly string[]): Promise<PhraseLookup> {
  await forms.load(language).catch(() => {});
  const candidates = phraseCandidates(language, printed, words, (word) => forms.formOf(language, word));
  const result = await lookupExact(language, candidates).catch(() => null);
  if (!result) return { kind: 'offline' };
  if (!result.ok) return result.reason === 'not-found' ? { kind: 'missing' } : { kind: 'offline' };
  const text = firstDefinition(result.entry);
  if (!text) return { kind: 'missing' };
  // Headed by the entry's form only when it is not the phrase as printed ("echar de menos" for "echo de menos").
  const head = result.entry.word.toLocaleLowerCase(language) === candidates[0] ? null : result.entry.word;
  return { kind: 'found', definition: { text, from: 'dictionary', ...(head && { head }) } };
}

/** Forget this session's answers, for tests. */
export function forgetPhraseLookups(): void {
  answers.clear();
}
