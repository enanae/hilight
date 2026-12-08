/**
 * The word's sentence, translated, helping its definition on every screen that shows one (the word panel, Sort,
 * Practice and the Vocabulary word page) and in every language:
 * - when the dictionary has several senses, the one the sentence's translation fits comes first (sense-fit.ts);
 * - when the dictionary has none, the words the word adds to the translation stand in for a definition, marked as
 *   coming from the sentence translation (FromSentence.tsx).
 *
 * Sentences are translated only where this device can without a download or a question (the browser's own translator,
 * or on-device files already in place), so nothing here asks the reader anything or sends the text anywhere.
 */
import { useEffect } from 'preact/hooks';
import { tokenize, wordKey } from '../text/tokenizer';
import { knownTranslation, targetLanguage, translate, translationSupport } from '../translate/translator';
import type { Definition, DictionaryEntry } from '../types';
import { fittingSense, type SentenceTranslations } from './sense-fit';
import { sentenceWithout, wordFromTranslations } from './word-by-translation';

/** A word's sentence, cut at the word: the text before it and after it. */
export interface WordInSentence {
  sentence: string;
  before: string;
  after: string;
}

/** The sentence cut at the first word whose key `matches`; null when no word of it does. */
export function splitAtWord(sentence: string, lang: string, matches: (key: string) => boolean): WordInSentence | null {
  const tokens = tokenize(sentence, lang);
  const at = tokens.findIndex((token) => token.isWord && matches(wordKey(token, lang)));
  if (at < 0) return null;
  const text = (from: number, to?: number) =>
    tokens
      .slice(from, to)
      .map((token) => token.text)
      .join('');
  return { sentence, before: text(0, at), after: text(at + 1) };
}

/**
 * The sentence's translations, with the word and without it, once this device has made them; null until then, or
 * where it cannot translate without a download or a question. Re-renders when they arrive.
 */
export function useSentenceTranslations(around: WordInSentence | null, from: string): SentenceTranslations | null {
  const to = targetLanguage(from);
  const sentence = around?.sentence ?? null;
  const without = around ? sentenceWithout(around.before, around.after) : null;
  useEffect(() => {
    if (!sentence) return;
    let live = true;
    void (async () => {
      if ((await translationSupport(from, to)) !== 'ready' || !live) return;
      await Promise.all([translate(sentence, from, to), without ? translate(without, from, to) : null]);
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [sentence, without, from, to]);
  return knownSentenceTranslations(around, from);
}

/** The sentence's translations already made on this page, without translating anything; reads translationsVersion. */
export function knownSentenceTranslations(around: WordInSentence | null, from: string): SentenceTranslations | null {
  if (!around) return null;
  const to = targetLanguage(from);
  const whole = knownTranslation(around.sentence, from, to);
  if (whole === null) return null;
  const without = sentenceWithout(around.before, around.after);
  return { whole, without: without ? knownTranslation(without, from, to) : null, to };
}

/** The word read off its sentence's translation, for a word the dictionary has no entry for; null when it cannot be. */
export function wordFromSentence(translations: SentenceTranslations | null): string | null {
  return translations?.without ? wordFromTranslations(translations.whole, translations.without) : null;
}

/**
 * The entry with the sense its sentence's translation fits moved first; the entry itself when none fits. The word's own
 * senses and its dictionary form's are weighed together: "era" in "la letra era elegante" is "was", so ser's "to be"
 * comes first, before the noun "era, age"; the other senses of ser stay under ser.
 */
export function entryFittingSentence(entry: DictionaryEntry, translations: SentenceTranslations | null): DictionaryEntry {
  if (!translations) return entry;
  const own = entry.definitions.filter((d) => !d.formOf);
  const lemma = (entry.lemmaDefinitions ?? []).filter((d) => !d.formOf);
  const senses = [...own, ...lemma];
  if (senses.length < 2) return entry;
  const fitted = fittingSense(
    senses.map((d) => d.text),
    translations,
  );
  if (fitted <= 0 || (own.length === 0 && fitted === 0)) return entry;
  const first = senses[fitted]!;
  const firstOf = (list: Definition[]) => [first, ...list.filter((d) => d !== first)];
  if (fitted < own.length) return { ...entry, definitions: firstOf(entry.definitions) };
  if (own.length === 0) return { ...entry, lemmaDefinitions: firstOf(entry.lemmaDefinitions ?? []) };
  return { ...entry, definitions: [first, ...entry.definitions], lemmaDefinitions: (entry.lemmaDefinitions ?? []).filter((d) => d !== first) };
}
