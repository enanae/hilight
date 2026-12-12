/**
 * A phrase's translation, read off the translation of the sentence it is in (Ane, 10 Dec: "Quita de en medio" was
 * "Remove from the middle", word by word, where the book's sentence says "Get out of the way"). An idiom translated
 * alone comes out literal; inside its sentence the engine translates it as it is meant. The phrase is wrapped in a tag
 * and the words the tag wraps in the translation are its part (marked.ts), as for a word's own words in its sentence.
 * Only the on-device engine keeps that alignment, and only where marking the phrase left the sentence's translation as
 * it was is the part trusted; elsewhere the phrase is translated alone, as before. The phrase alone is kept too where
 * the sentence's translation has it word for word ("Without realizing it": the engine's mark wraps only "Without
 * realizing"), so only a translation the sentence does not bear out is replaced.
 */
import { findByKey } from '../text/word-key';
import type { DownloadProgress } from '../translate/files';
import { translate, translateWord } from '../translate/translator';

/** The phrase's part of its sentence's translation is not trusted when it has more words than this for each of the phrase's. */
const MOST_WORDS_EACH = 3;

/** The phrase's translation: its part of its sentence's translation where that can be read, else the phrase alone. */
export async function translatePhrase(text: string, sentence: string | null, from: string, to: string, onProgress?: DownloadProgress): Promise<string> {
  const alone = await (onProgress ? translate(text, from, to, onProgress) : translate(text, from, to));
  const read = await phraseInSentence(text, sentence, from, to).catch(() => null);
  if (read === null) return alone;
  // Written as the phrase alone came out: a capital where it starts with one ("Get out of the way").
  return /^\p{Lu}/u.test(alone) ? read.charAt(0).toUpperCase() + read.slice(1) : read;
}

/** The phrase's part of its sentence's translation; null where it cannot be read, or is not trusted. Downloads nothing. */
export async function phraseInSentence(text: string, sentence: string | null, from: string, to: string): Promise<string | null> {
  if (!sentence) return null;
  const at = findByKey(sentence, text, from);
  if (!at) return null;
  const phrase = sentence.slice(at.start, at.end);
  // The phrase alone is no sentence's part of anything: nothing to read it off.
  if (phrase.trim() === sentence.trim()) return null;
  const marked = await translateWord(sentence.slice(0, at.start), phrase, sentence.slice(at.end), from, to);
  if (!marked || marked.words.length === 0) return null;
  const whole = await translate(sentence, from, to);
  if (!same(marked.sentence, whole)) return null;
  const alone = await translate(text, from, to);
  if (wordsOf(whole).includes(wordsOf(alone))) return null;
  const phraseWords = phrase.split(/\s+/).filter(Boolean).length;
  if (marked.words.length > MOST_WORDS_EACH * phraseWords) return null;
  const read = marked.words.join(' ');
  return cutShort(read, to) || partOf(read, alone) ? null : read;
}

/**
 * Whether a translation read off the sentence says only part of what the phrase alone says: the engine's mark wrapped
 * only some of the phrase's words. "kommer ut" in "når hun kommer ut av vannet" came out "out", where the phrase alone
 * is "comes out" (Ane, 11 Dec 2026); Practice then asked "out" as the phrase's definition.
 */
export function partOf(read: string, alone: string): boolean {
  const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
  const inRead = words(read);
  const inAlone = new Set(words(alone));
  return inRead.length > 0 && inRead.length < inAlone.size && inRead.every((word) => inAlone.has(word));
}

/**
 * Words a phrase's translation cannot end on: they need a word after them. The engine's mark can stop short of the
 * phrase's last word: "negó con la cabeza" inside its sentence came out "snagged his head", and the mark wrapped only
 * "snagged his", which Practice then asked as the phrase's definition (Ane, 10 Dec 2026). English only: the target of
 * every model the app uses.
 */
const NEEDS_A_WORD_AFTER: Record<string, ReadonlySet<string>> = {
  en: new Set(['the', 'a', 'an', 'his', 'her', 'its', 'their', 'my', 'your', 'our', 'this', 'these', 'those', 'of', 'with', 'and', 'or', 'from', 'into', 'every', 'each']),
};

/** Whether a translation stops on a word that needs another after it ("Snagged his"): it was cut short. */
export function cutShort(translation: string, to: string): boolean {
  const last = translation.toLowerCase().match(/\p{L}+/gu)?.at(-1);
  return last !== undefined && (NEEDS_A_WORD_AFTER[to.split('-')[0] ?? '']?.has(last) ?? false);
}

/** The same text, spaces aside: the engine's tags can leave a space after an opening quote ("“ Get out"). */
const same = (a: string, b: string) => a.replace(/\s+/g, '') === b.replace(/\s+/g, '');
/** The words of a text, in lower case, one space apart, for finding one in another. */
const wordsOf = (text: string) => ` ${(text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).join(' ')} `;
