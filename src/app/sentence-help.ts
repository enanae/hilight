/**
 * The word's sentence, translated, helping its definition on every screen that shows one (the word panel, Sort,
 * Practice and the Vocabulary word page) and in every language:
 * - when the dictionary has several senses, the one that fits the word's part of the translation comes first
 *   (sense-fit.ts);
 * - when the dictionary has none, the word's part of the translation stands in for a definition, marked as coming
 *   from the sentence translation (FromSentence.tsx).
 *
 * The word's part of the translation comes from the on-device engine's own word alignment (translateWord), trusted
 * only when marking the word left the translation as it was. Otherwise, and with the browser's own translator, which
 * keeps no alignment, it is read off a second translation without the word.
 *
 * Sentences are translated only where this device can without a download or a question, so nothing here asks the
 * reader anything or sends the text anywhere.
 */
import { useEffect } from 'preact/hooks';
import { tokenize, wordKey } from '../text/tokenizer';
import { knownTranslation, knownWordTranslation, targetLanguage, translate, translateWord, translationSupport } from '../translate/translator';
import type { Definition, DictionaryEntry } from '../types';
import { fittingSense, ownWords, type SentenceTranslations } from './sense-fit';
import { MOST_WORDS, sentenceWithout, wordsAdded } from './word-by-translation';

/** A word's sentence, cut at the word: the text before it, the word as printed, and the text after it. */
export interface WordInSentence {
  sentence: string;
  before: string;
  word: string;
  after: string;
  /** The word's class in this sentence, where the language's analyser gives one (Token.wordClass). */
  wordClass?: string;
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
  const { text: word, wordClass } = tokens[at]!;
  return { sentence, before: text(0, at), word, after: text(at + 1), ...(wordClass && { wordClass }) };
}

/**
 * The sentence's translation and the word's part of it, once this device has made them; null until then, or where it
 * cannot translate without a download or a question. Re-renders when they arrive.
 */
export function useSentenceTranslations(around: WordInSentence | null, from: string): SentenceTranslations | null {
  const to = targetLanguage(from);
  const key = around ? `${around.before}\u0000${around.word}\u0000${around.after}` : null;
  useEffect(() => {
    if (around) void translateAround(around, from).catch(() => {});
  }, [key, from, to]);
  return knownSentenceTranslations(around, from);
}

/**
 * Translate the sentence and find the word's part of it, where this device can without a download or a question; the
 * results stay on the page for knownSentenceTranslations. Null where it cannot.
 */
export async function translateAround(around: WordInSentence, from: string): Promise<SentenceTranslations | null> {
  const to = targetLanguage(from);
  if ((await translationSupport(from, to)) !== 'ready') return null;
  const [whole, word] = await Promise.all([translate(around.sentence, from, to), translateWord(around.before, around.word, around.after, from, to)]);
  if (!trusted(word, whole)) await translate(sentenceWithout(around.before, around.after), from, to);
  return knownSentenceTranslations(around, from);
}

/**
 * The entry with the sense that fits the word in `sentence` first (entryFittingSentence), once the sentence is
 * translated where this device can; the entry itself where it cannot, or when the word is not in the sentence.
 */
export async function entryForSentence(entry: DictionaryEntry, sentence: string | null, lang: string, matches: (key: string) => boolean): Promise<DictionaryEntry> {
  const around = sentence ? splitAtWord(sentence, lang, matches) : null;
  if (!around) return entry;
  return entryFittingSentence(entry, await translateAround(around, lang).catch(() => null), around.wordClass);
}

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();

/** Whether the engine's alignment can be read: marking the word left the translation as it was. */
function trusted(word: { sentence: string } | null | undefined, whole: string): boolean {
  return !!word && same(word.sentence, whole);
}

/** The sentence's translation and the word's part of it, as far as this page has them, translating nothing; reads translationsVersion. */
export function knownSentenceTranslations(around: WordInSentence | null, from: string): SentenceTranslations | null {
  if (!around) return null;
  const to = targetLanguage(from);
  const whole = knownTranslation(around.sentence, from, to);
  if (whole === null) return null;
  const word = knownWordTranslation(around.before, around.word, around.after, from, to);
  if (trusted(word, whole)) return { whole, own: word!.words, to };
  const without = knownTranslation(sentenceWithout(around.before, around.after), from, to);
  const added = without === null ? null : wordsAdded(whole, without);
  return { whole, own: added && added.length <= MOST_WORDS ? added : null, to };
}

/** The word read off its sentence's translation, for a word the dictionary has no entry for; null when it cannot be. */
export function wordFromSentence(translations: SentenceTranslations | null): string | null {
  return ownWords(translations);
}

/**
 * The entry with the sense that fits the word in its sentence moved first (fittingSense: of its analysed class, read
 * off its sentence's translation); the entry itself when none fits. The word's own
 * senses and its dictionary form's are weighed together: "era" in "la letra era elegante" is "was", so ser's "to be"
 * comes first, before the noun "era, age"; the other senses of ser stay under ser.
 */
export function entryFittingSentence(entry: DictionaryEntry, translations: SentenceTranslations | null, wordClass?: string | null): DictionaryEntry {
  if (!translations && !wordClass) return entry;
  const own = entry.definitions.filter((d) => !d.formOf);
  const lemma = (entry.lemmaDefinitions ?? []).filter((d) => !d.formOf);
  const senses = [...own, ...lemma];
  if (senses.length < 2) return entry;
  const fitted = fittingSense(senses, translations, wordClass);
  if (fitted <= 0 || (own.length === 0 && fitted === 0)) return entry;
  return withSenseFirst(entry, senses[fitted]!);
}

/** The entry with `first`, one of its own senses or of its dictionary form's, moved to the front of the senses it is shown with. */
function withSenseFirst(entry: DictionaryEntry, first: Definition): DictionaryEntry {
  const firstOf = (list: Definition[]) => [first, ...list.filter((d) => d !== first)];
  if (entry.definitions.includes(first)) return { ...entry, definitions: firstOf(entry.definitions) };
  if (!entry.definitions.some((d) => !d.formOf)) return { ...entry, lemmaDefinitions: firstOf(entry.lemmaDefinitions ?? []) };
  return { ...entry, definitions: [first, ...entry.definitions], lemmaDefinitions: (entry.lemmaDefinitions ?? []).filter((d) => d !== first) };
}

/**
 * The entry with the sense the reader picked (sense-picks.ts) first, as every screen shows it: Practice asks it, as
 * the word panel's Here does. The entry itself when no pick is kept or the pick is none of its senses.
 */
export function entryWithPick(entry: DictionaryEntry, picked: string | null): DictionaryEntry {
  if (picked === null) return entry;
  const senses = [...entry.definitions.filter((d) => !d.formOf), ...(entry.lemmaDefinitions ?? []).filter((d) => !d.formOf)];
  const first = senses.find((d) => d.text === picked);
  return first && first !== senses[0] ? withSenseFirst(entry, first) : entry;
}
