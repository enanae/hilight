/**
 * A phrase's translation, read off the translation of the sentence it is in (Ane, 10 Dec: "Quita de en medio" was
 * "Remove from the middle", word by word, where the book's sentence says "Get out of the way"). An idiom translated
 * alone comes out literal; inside its sentence the engine translates it as it is meant. The phrase is wrapped in a tag
 * and the words the tag wraps in the translation are its part (marked.ts), as for a word's own words in its sentence.
 * Only the on-device engine keeps that alignment, and only where marking the phrase left the sentence's translation as
 * it was is the part trusted; elsewhere the phrase is translated alone, as before. The phrase alone is kept too where
 * the sentence's translation has it word for word ("Without realizing it": the engine's mark wraps only "Without
 * realizing"), so only a translation the sentence does not bear out is replaced. Nor is the part trusted where the
 * sentence's translation dropped most of the phrase's words (lostWords), nor where it is only helping
 * verbs from different places there: 起了 in a sentence with two verbs came out "have has been" (Ane, 29 Dec 2026).
 */
import { findByKey, primaryLanguage } from '../text/word-key';
import { hasLettersLeftFrom } from '../text/script';
import type { DownloadProgress } from '../downloads/file-store';
import { translate, translateWord } from '../translate/translator';

/** The phrase's part of its sentence's translation is not trusted when it has more words than this for each of the phrase's. */
const MOST_WORDS_EACH = 3;

/** The engine answered, but not in the language asked for. */
export class NotTranslatedError extends Error {}

/** The engine's answer for a text, once it is one. Throws NotTranslatedError where a part of the text was left untranslated. */
function translated(text: string, answer: string, from: string, to: string): string {
  if (hasLettersLeftFrom(from, answer, to)) throw new NotTranslatedError(`"${text}" came out as "${answer}"`);
  return answer;
}

/** The phrase translated by itself. Rejects with NotTranslatedError where the engine could not. */
export async function translateAlone(text: string, from: string, to: string): Promise<string> {
  return translated(text, await translate(text, from, to), from, to);
}

/**
 * The phrase's translation: its part of its sentence's translation where that can be read, else the phrase alone.
 * Rejects with NotTranslatedError where neither is a translation.
 */
export async function translatePhrase(text: string, sentence: string | null, from: string, to: string, onProgress?: DownloadProgress): Promise<string> {
  const alone = await (onProgress ? translate(text, from, to, onProgress) : translate(text, from, to));
  const read = await phraseInSentence(text, sentence, from, to).catch(() => null);
  if (read === null) return translated(text, alone, from, to);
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
  if (marked.run === null && onlyHelpingVerbs(marked.words, to)) return null;
  const whole = await translate(sentence, from, to);
  if (!same(marked.sentence, whole)) return null;
  const alone = await translate(text, from, to);
  if (wordsOf(whole).includes(wordsOf(alone))) return null;
  const phraseWords = phrase.split(/\s+/).filter(Boolean).length;
  if (marked.words.length > MOST_WORDS_EACH * phraseWords) return null;
  const read = marked.words.join(' ');
  if (cutShort(read, to) || partOf(read, alone) || doubled(marked.words)) return null;
  return (await lostWords(sentence, at.start, phrase, from, to)) ? null : read;
}

/**
 * Whether the same word stands twice in a row (but for a few that English does double): the engine's mark took a word from two places in its sentence ("그래서
 * 가지고 갔던", so (he) took (it) with him, came out "So I I took with me"; 14 Dec 2026).
 */
export function doubled(words: readonly string[]): boolean {
  return words.some((word, i) => i > 0 && word.toLowerCase() === words[i - 1]!.toLowerCase() && !TWICE_IS_ENGLISH.has(word.toLowerCase()));
}

/** English words that do stand twice in a row: "he had had enough", "the idea that that was wrong". */
const TWICE_IS_ENGLISH = new Set(['had', 'that']);

/**
 * Whether the sentence's translation lost the phrase: more than half of its words turn into no word at all there. The
 * engine then wraps whatever stands nearby: "며칠이나 주린 듯싶은" (that seemed to have gone hungry for days) inside
 * its sentence came out "for me for days", where the sentence's translation had dropped 주린 "starved" and 듯싶은
 * "seemed" (Ane, 14 Dec 2026). One word of an idiom may turn into nothing (cuenta in "sin darse cuenta", without
 * realizing), but not most of them. Only phrases of words parted by spaces are checked: two words at least.
 */
export async function lostWords(sentence: string, start: number, phrase: string, from: string, to: string): Promise<boolean> {
  const words = [...phrase.matchAll(/\S+/gu)];
  if (words.length < 2) return false;
  let lost = 0;
  for (const word of words) {
    const at = start + word.index;
    const own = await translateWord(sentence.slice(0, at), word[0], sentence.slice(at + word[0].length), from, to);
    if (own && own.words.length === 0) lost++;
  }
  return lost * 2 > words.length;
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
  return last !== undefined && (NEEDS_A_WORD_AFTER[primaryLanguage(to)]?.has(last) ?? false);
}

/** Verbs that say nothing without the verb they help. English only, as above. */
const HELPING_VERBS: Record<string, ReadonlySet<string>> = {
  en: new Set(['have', 'has', 'had', 'be', 'been', 'being', 'am', 'is', 'are', 'was', 'were', 'do', 'does', 'did', 'will', 'would']),
};

/** Whether a translation is nothing but helping verbs ("have has been"). */
function onlyHelpingVerbs(words: readonly string[], to: string): boolean {
  const helping = HELPING_VERBS[primaryLanguage(to)];
  return helping !== undefined && words.every((word) => helping.has(word.toLowerCase()));
}

/** The same text, spaces aside: the engine's tags can leave a space after an opening quote ("“ Get out"). */
const same = (a: string, b: string) => a.replace(/\s+/g, '') === b.replace(/\s+/g, '');
/** The words of a text, in lower case, one space apart, for finding one in another. */
const wordsOf = (text: string) => ` ${(text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).join(' ')} `;
