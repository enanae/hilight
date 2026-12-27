/** How many words the reader has saved in every language, for the places that speak of all of them. */
import { useEffect, useState } from 'preact/hooks';
import { storedLanguages } from '../vocab/db';
import { savedWordCount } from '../vocab/word-count';
import { vocabulary } from '../vocab/vocabulary';
import { LANGUAGES, language, levels, vocabularyVersion } from './state';

export interface LanguageWords {
  language: string;
  count: number;
}

/**
 * The languages with saved words, the one being read first and then the most words first; null while they are read.
 * A word is counted under its dictionary form, which needs the words of its language in memory: `wanted` false reads
 * nothing, for a page that needs the count only sometimes. `alsoShown`: languages listed even with no words left.
 */
export function useWordsByLanguage(wanted = true, alsoShown: (language: string) => boolean = () => false): LanguageWords[] | null {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void storedLanguages()
      .catch(() => [])
      .then((codes) => Promise.all(codes.map((code) => vocabulary.load(code))))
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [wanted]);
  // Read so that the counts follow every change of level.
  void vocabularyVersion.value;
  if (!wanted || !loaded) return null;
  const current = language.value;
  return LANGUAGES.filter(({ code }) => vocabulary.inMemory(code))
    .map(({ code }) => ({ language: code, count: savedWordCount(code, levels.value).total }))
    .filter(({ language: code, count }) => count > 0 || code === current || alsoShown(code))
    .sort((a, b) => Number(b.language === current) - Number(a.language === current) || b.count - a.count);
}

export const totalWords = (list: readonly LanguageWords[]): number => list.reduce((sum, { count }) => sum + count, 0);
