/**
 * Ways to find a word that has no page under the form it is printed in, nor under its other forms: a verb with
 * pronouns joined to it, Wiktionary's search, and HiLight's own definitions. lookup.ts decides which comes first.
 */
import type { Definition, DictionaryEntry, LookupResult } from '../types';
import { formTable, lookUpForms } from '../forms/registry';
import { isInfinitive, joinedLine, joinedPronouns, reflexiveOf } from './joined-pronouns';
import { fallbackForms } from './fallback-forms';
import type { Limit } from '../limiter';
import { entryFrom, lemmaDefinitionsOfItsKind } from './wiktionary';
import { commonWords } from '../phrases/grammar-words';
import { withUsualLemma } from './usual-lemma';
import { otherHindiSpellings } from './hindi-spelling';
import { fetchBySearch } from './wiktionary-lookup';
import { glossEntry } from './word-glosses';
import { primaryLanguage } from '../text/word-key';
import { formLookup, firstSettled } from './form-lookup';

/**
 * The entry of a word's dictionary form found through Wiktionary's search
 * (маленьком: маленький), marked `via: 'search'`; five requests at most.
 * Tried after the word and its other forms and before compound parts: it is
 * cheaper than the up to 12 part lookups and, when it finds something, gives
 * the whole word rather than two parts.
 */
export async function searchLookup(language: string, word: string, limit: Limit, signal: AbortSignal | undefined): Promise<LookupResult> {
  const answer = await fetchBySearch(language, word, { signal, limit });
  if (answer.kind === 'failed') return { ok: false, reason: answer.reason === 'unreadable' ? 'not-found' : answer.reason };
  const entry = answer.kind === 'found' ? entryFrom(answer.sections, answer.word, commonWords(language), language) : null;
  return entry ? { ok: true, entry: { ...withUsualLemma(language, entry), via: 'search' } } : { ok: false, reason: 'not-found' };
}

/** Whether a line of the entry is a verb's: its own meaning or a form of one. */
const isVerbLine = (d: Definition) => /^verb$/iu.test(d.partOfSpeech.trim());

/** Whether the entry has meanings of its own as a verb, not only lines naming other words' forms. */
const hasOwnVerbMeanings = (entry: DictionaryEntry) => entry.definitions.some((d) => isVerbLine(d) && !d.formOf);

/**
 * The dictionary form of the verb found for a joined word: the verb itself for an infinitive with meanings of its own,
 * else the infinitive its verb lines name a form of. Null when the entry is not a verb's: a word that only looks like
 * a verb with pronouns is never given a pronoun's or a noun's entry.
 */
function joinedLemma(language: string, entry: DictionaryEntry, infinitive: boolean): string | null {
  if (infinitive && hasOwnVerbMeanings(entry)) return entry.word;
  const named = entry.definitions.find((d) => d.formOf && d.lemma && isVerbLine(d))?.lemma;
  return named && isInfinitive(language, named) ? named : null;
}

/**
 * A Spanish or Italian verb with pronouns joined to its end that Wiktionary has no page for (domínate, sentirsi):
 * the verb is looked up without them, and the entry says what the word is ("imperative of dominar combined with te",
 * see joined-pronouns.ts) and carries the dictionary form's definitions. When the pronoun makes the verb reflexive and
 * the reflexive dictionary form has meanings of its own (sedersi "to sit down", quejarse "to complain"), those are
 * the meaning. Not found when the word does not read as a verb with pronouns, or its verb is not found.
 */
export async function joinedLookup(language: string, word: string, limit: Limit, signal: AbortSignal | undefined): Promise<LookupResult> {
  const joined = joinedPronouns(language, word);
  if (!joined) return { ok: false, reason: 'not-found' };
  const found = await firstSettled(joined.verbs.map((verb) => formLookup(language, verb, null, limit)), signal);
  if (!found.ok) return found;
  const lemma = joinedLemma(language, found.entry, joined.form === 'infinitive');
  if (!lemma) return { ok: false, reason: 'not-found' };
  const reflexive = joined.reflexive ? reflexiveOf(language, lemma) : null;
  const own = reflexive && reflexive !== lemma ? await firstSettled([formLookup(language, reflexive, null, limit)], signal) : null;
  const reflexiveEntry = own?.ok && hasOwnVerbMeanings(own.entry) ? own.entry : null;
  const shownLemma = reflexiveEntry ? reflexive! : lemma;
  const entry: DictionaryEntry = {
    word,
    phonetic: '',
    definitions: [{ partOfSpeech: 'Verb', text: joinedLine(joined, shownLemma, reflexiveEntry !== null), formOf: true, lemma: shownLemma }],
    lemma: shownLemma,
    ...((found.entry.offline || reflexiveEntry?.offline) && { offline: true as const }),
  };
  const lemmaDefinitions = reflexiveEntry?.definitions ?? (found.entry.word === lemma ? found.entry.definitions : null);
  if (lemmaDefinitions) entry.lemmaDefinitions = lemmaDefinitionsOfItsKind(entry, lemmaDefinitions);
  return { ok: true, entry };
}

/**
 * The entry from the app's own definitions of the word's dictionary form, as the table of forms gives it: the word
 * itself (prestere) or the one it is a form of (presterer).
 */
export async function ownDictionaryWord(language: string, word: string): Promise<LookupResult | null> {
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, word);
  const entry = answer ? await glossEntry(language, answer.candidates[0] ?? answer.self) : null;
  return entry ? { ok: true, entry } : null;
}

/** The languages whose compounds are looked for in the app's own definitions by their shorter forms too. */
const COMPOUNDS_IN_OWN_GLOSSES: ReadonlySet<string> = new Set(['da', 'nb', 'nn', 'sv']);
/** The fewest letters of a Danish, Norwegian or Swedish word looked for so: shorter ones are often English (sane, center). */
const SHORTEST_COMPOUND = 8;

/** The word's entry from the app's own definitions (word-glosses.ts), found by itself or its dictionary forms. */
export async function ownGlosses(language: string, word: string): Promise<LookupResult | null> {
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, word);
  // Arabic writes other words onto a word (والإخبارية is إخباري), and the tables of forms lack most Danish, Norwegian and
  // Swedish compounds (vælgermøder is vælgermøde "election meeting"), so there its shorter forms are looked for too.
  const compound = COMPOUNDS_IN_OWN_GLOSSES.has(primaryLanguage(language)) && word.length >= SHORTEST_COMPOUND;
  const shorter = compound || primaryLanguage(language) === 'ar' ? fallbackForms(language, word) : [];
  const spelledOtherwise = primaryLanguage(language) === 'hi' ? otherHindiSpellings(word) : [];
  const entry = await glossEntry(language, word, [...(answer ? [...answer.candidates, answer.self] : []), ...shorter, ...spelledOtherwise]);
  return entry ? { ok: true, entry } : null;
}
