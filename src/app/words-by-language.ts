/** How many words the reader has saved in every language, for the places that speak of all of them. */
import { storedLanguages } from '../vocab/db';
import { savedWordCount } from '../vocab/word-count';
import { vocabulary } from '../vocab/vocabulary';
import { LANGUAGES, language, levels, vocabularyVersion } from './state';
import { useAnswer } from './use-answer';

export interface LanguageWords {
  language: string;
  count: number;
}

async function loadEveryLanguage(): Promise<true> {
  const codes = await storedLanguages().catch(() => []);
  await Promise.allSettled(codes.map((code) => vocabulary.load(code)));
  return true;
}

/**
 * The languages with saved words, the one being read first and then the most words first; null while they are read.
 * A word is counted under its dictionary form, which needs the words of its language in memory: `wanted` false reads
 * nothing, for a page that needs the count only sometimes. `alsoShown`: languages listed even with no words left.
 */
export function useWordsByLanguage(wanted = true, alsoShown: (language: string) => boolean = () => false): LanguageWords[] | null {
  const isLoaded = useAnswer({ about: [], ask: wanted ? loadEveryLanguage : null });
  // Read so that the counts follow every change of level.
  void vocabularyVersion.value;
  if (!isLoaded) return null;
  const current = language.value;
  return LANGUAGES.filter(({ code }) => vocabulary.inMemory(code))
    .map(({ code }) => ({ language: code, count: savedWordCount(code, levels.value).total }))
    .filter(({ language: code, count }) => count > 0 || code === current || alsoShown(code))
    .sort((a, b) => Number(b.language === current) - Number(a.language === current) || b.count - a.count);
}

export const totalWords = (list: readonly LanguageWords[]): number => list.reduce((sum, { count }) => sum + count, 0);
