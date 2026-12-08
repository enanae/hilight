/**
 * The parts row of the low word panel (word parts round, story WP1): a word's parts with their meanings, or for a
 * Sino-Korean word the syllable it shares with a word the reader already has. Read from the language's family file,
 * fetched once; nothing while it loads, for a language without one, or for a word the file does not split.
 */
import { useEffect, useState } from 'preact/hooks';
import { loadFamilies, type FamilyData } from '../../../families/families';
import { sharedSyllable, wordParts, type SharedSyllable, type WordPart } from '../../../families/word-parts';
import { UNKNOWN } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { vocabularyVersion } from '../../state';

export type ShownParts = { kind: 'parts'; parts: WordPart[] } | { kind: 'shared'; shared: SharedSyllable } | null;

/** `word`: the dictionary form the low line looks up; null when no row is wanted. */
export function useWordParts(language: string, word: string | null): ShownParts {
  const [data, setData] = useState<{ language: string; data: FamilyData | null } | null>(null);
  useEffect(() => {
    if (word === null) return;
    let current = true;
    void loadFamilies(language).then((loaded) => current && setData({ language, data: loaded }));
    return () => {
      current = false;
    };
  }, [language, word === null]);
  // A word the reader marks elsewhere can become the example of a shared syllable.
  void vocabularyVersion.value;
  if (word === null || data?.language !== language || !data.data) return null;
  return partsOf(data.data, language, word);
}

function partsOf(data: FamilyData, language: string, word: string): ShownParts {
  if (data.kind === 'syllables') {
    const shared = sharedSyllable(data, word, (other) => vocabulary.level(language, other) !== UNKNOWN);
    return shared ? { kind: 'shared', shared } : null;
  }
  const parts = wordParts(data, word);
  return parts ? { kind: 'parts', parts } : null;
}
