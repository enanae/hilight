/**
 * "Not a word" (story SP11), for languages written without spaces (Chinese, Japanese, Thai): the word splitting may have
 * cut a piece out of a longer word, as 好意 out of 不好意思. The longer word is guessed from the word's sentence: the
 * piece with the word before it, after it, or both, the first the dictionary knows.
 */
import { lookupWord } from '../../../dictionary/lookup';
import { writtenWithoutSpaces } from '../../../languages/writing';
import { tokenize, wordKey } from '../../../text/tokenizer';
import { standsFor } from '../../../vocab/stands-for';

/** The languages that are written without spaces between words. */
export function offersNotAWord(language: string): boolean {
  return writtenWithoutSpaces(language);
}

/** The longer texts the word may be a piece of, in its sentence: with the next word, the one before, then both. */
export function longerCandidates(sentence: string, word: string, language: string): string[] {
  const tokens = tokenize(sentence, language);
  const at = tokens.findIndex((t) => t.isWord && standsFor(wordKey(t, language), word, language));
  if (at < 0) return [];
  const before = tokens[at - 1]?.isWord ? tokens[at - 1]!.text : null;
  const after = tokens[at + 1]?.isWord ? tokens[at + 1]!.text : null;
  const here = tokens[at]!.text;
  const found = [after && here + after, before && before + here, before && after && before + here + after];
  return [...new Set(found.filter((t): t is string => !!t))];
}

/** The first longer text the dictionary has an entry for; null when there is none (or it cannot be reached). */
export async function longerWord(sentence: string | null, word: string, language: string): Promise<string | null> {
  if (!sentence) return null;
  for (const text of longerCandidates(sentence, word, language)) {
    const found = await lookupWord(language, text, { background: true }).catch(() => null);
    if (found?.ok) return text;
  }
  return null;
}
