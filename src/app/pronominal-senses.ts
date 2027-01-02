/**
 * The senses of a pronominal verb first, for a verb with its own-person pronoun before it (pronominal.ts): "me acuerdo"
 * offers acordarse's "to remember" before acordar's "to agree". The pronominal verb is looked up as a word of its own,
 * in the background; screens read what has arrived (knownPronominal) as they read a sentence's translation.
 */
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { lookupWord } from '../dictionary/lookup';
import { pronominalSenses, pronounBefore, type PronounBefore } from '../dictionary/pronominal';
import type { Definition, DictionaryEntry } from '../types';
import { fittingSense, type SentenceTranslations } from '../dictionary/sense-fit';
import type { WordInSentence } from './sentence-help';

/** Each pronominal verb's own senses, once looked up; an empty list when it has none. */
const found = new Map<string, Definition[]>();
/** Read by knownPronominal, so that a screen draws again once a lookup arrives. */
const foundVersion = signal(0);

const keyOf = (language: string, form: string) => `${language}\n${form}`;

export interface Pronominal {
  senses: Definition[];
  needsTranslation: boolean;
}

function asked(around: WordInSentence | null, language: string, entry: DictionaryEntry | null): PronounBefore | null {
  return around && entry ? pronounBefore(language, around.before, entry) : null;
}

/** The pronominal verb's senses for the word in its sentence, as far as they have arrived; reads foundVersion. */
export function knownPronominal(around: WordInSentence | null, language: string, entry: DictionaryEntry | null): Pronominal | null {
  void foundVersion.value;
  const pronoun = asked(around, language, entry);
  const senses = pronoun ? found.get(keyOf(language, pronoun.form)) : undefined;
  return pronoun && senses && senses.length > 0 ? { senses, needsTranslation: pronoun.needsTranslation } : null;
}

/** Looks the pronominal verb up, once a session; a failed lookup is tried again at the next ask. */
async function lookUp(language: string, form: string, signal?: AbortSignal): Promise<Definition[] | null> {
  const key = keyOf(language, form);
  const known = found.get(key);
  if (known) return known;
  const result = await lookupWord(language, form, { background: true, ...(signal && { signal }) });
  if (!result.ok && result.reason !== 'not-found') return null;
  const senses = result.ok ? pronominalSenses(result.entry) : [];
  found.set(key, senses);
  foundVersion.value++;
  return senses;
}

/** Starts the lookup of the pronominal verb the word's sentence asks for, if any. */
export function usePronominalLookup(around: WordInSentence | null, language: string, entry: DictionaryEntry | null): void {
  const form = asked(around, language, entry)?.form ?? null;
  useEffect(() => {
    if (!form) return;
    const stop = new AbortController();
    void lookUp(language, form, stop.signal).catch(() => null);
    return () => stop.abort();
  }, [language, form]);
}

/** The pronominal verb's senses for the word in its sentence, looked up now (Practice's card). */
export async function pronominalFor(around: WordInSentence | null, language: string, entry: DictionaryEntry): Promise<Pronominal | null> {
  const pronoun = asked(around, language, entry);
  if (!pronoun) return null;
  const senses = await lookUp(language, pronoun.form).catch(() => null);
  return senses && senses.length > 0 ? { senses, needsTranslation: pronoun.needsTranslation } : null;
}

/**
 * The entry with the pronominal verb's senses first among its dictionary form's: they are senses of that verb, whose
 * level the word keeps (a level pressed in the panel goes to the word whose sense it shows). Where only the translation
 * can tell (se, which may be passive: "se vende"; "me contaba", he told me), only when it fits one of them; "me acuerdo",
 * "te vas" put them first in any case.
 */
export function entryWithPronominal(entry: DictionaryEntry, pronominal: Pronominal | null, translations: SentenceTranslations | null): DictionaryEntry {
  if (!pronominal) return entry;
  const texts = new Set(pronominal.senses.map((d) => d.text));
  const others = (list: Definition[] | undefined) => (list ?? []).filter((d) => !texts.has(d.text));
  if (pronominal.needsTranslation) {
    const rest = [...others(entry.definitions), ...others(entry.lemmaDefinitions)].filter((d) => !d.formOf);
    const fit = translations ? fittingSense([...pronominal.senses, ...rest], translations) : -1;
    if (fit < 0 || fit >= pronominal.senses.length) return entry;
  }
  // The verb's own entry (Practice asks deslizar itself): its own senses, the pronominal verb's first.
  if (!entry.definitions.some((d) => d.formOf)) return { ...entry, definitions: [...pronominal.senses, ...others(entry.definitions)] };
  return { ...entry, lemmaDefinitions: [...pronominal.senses, ...others(entry.lemmaDefinitions)] };
}

/**
 * The word's class in its sentence: a verb when an own-person pronoun stands before it ("me acuerdo" is acordar, not
 * the noun acuerdo "agreement"), else the class the sentence gave it.
 */
export function classAfterPronoun(around: WordInSentence | null, language: string, entry: DictionaryEntry | null): string | undefined {
  return around?.wordClass ?? (asked(around, language, entry) ? 'verb' : undefined);
}
