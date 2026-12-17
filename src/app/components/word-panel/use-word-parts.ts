/**
 * The parts row of the low word panel (word parts round, story WP1): a word's parts with their meanings, or for a
 * Sino-Korean word the syllable it shares with another word. Read from the language's family file, fetched once;
 * nothing while it loads, for a language without one, for a word the file does not split, or when the reader turned
 * the parts off in Settings. It does not wait for the dictionary: the file is on the device (walkthrough, root cause 2).
 */
import { useEffect, useState } from 'preact/hooks';
import { loadFamilies, type FamilyData } from '../../../families/families';
import { familyHanja, sharedSyllable, wordParts, type SharedSyllable, type WordPart } from '../../../families/word-parts';
import { shownEndings } from '../../../text/analysers/korean-endings';
import { UNKNOWN } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { showsHanja, showsWordParts, vocabularyVersion } from '../../state';

export type ShownParts = { kind: 'parts'; parts: WordPart[] } | { kind: 'shared'; shared: SharedSyllable } | null;

/** The language's family file once fetched; null while it is fetched, when `wanted` is false, or when there is none. */
function useFamilyData(language: string, wanted: boolean): FamilyData | null {
  const [data, setData] = useState<{ language: string; data: FamilyData | null } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    void loadFamilies(language).then((loaded) => current && setData({ language, data: loaded }));
    return () => {
      current = false;
    };
  }, [language, wanted]);
  return data?.language === language ? data.data : null;
}

/** `word`: the dictionary form the low line looks up; null when no row is wanted. */
export function useWordParts(language: string, word: string | null): ShownParts {
  const wanted = word !== null && showsWordParts.value;
  const data = useFamilyData(language, wanted);
  // A word the reader marks elsewhere can become the example of a shared syllable.
  void vocabularyVersion.value;
  if (!wanted || !data) return null;
  return partsOf(data, language, word);
}

/** A Sino-Korean word's hanja from the Korean family file, for a reader who reads them; null otherwise (root cause 6). */
export function useFamilyHanja(language: string, word: string | null): string | null {
  const wanted = word !== null && language.split('-')[0] === 'ko' && showsHanja.value === true;
  const data = useFamilyData(language, wanted);
  return wanted && data ? familyHanja(data, word) : null;
}

function partsOf(data: FamilyData, language: string, word: string): ShownParts {
  if (data.kind === 'syllables') {
    const shared = sharedSyllable(data, word, (other) => vocabulary.level(language, other) !== UNKNOWN);
    return shared ? { kind: 'shared', shared } : null;
  }
  const parts = wordParts(data, word, language);
  return parts ? { kind: 'parts', parts } : null;
}

/**
 * The row the low word panel shows: a Korean, Japanese or Chinese word's endings with what each adds (korean-endings.ts),
 * or its parts. Verb endings (and the copula's: 사람이라) come first, since they say how the word is used in this sentence;
 * a word with only particles shows its parts when it has any, and its particles otherwise.
 */
export function lowRow(parts: ShownParts, span: HTMLElement | null): ShownParts {
  const raw = span?.dataset.endings;
  const endings = shownEndings(raw);
  if (!endings) return parts;
  const verbEndings = raw!.split(' ').some((piece) => /\/(E|VC|JA$|ZH$)/.test(piece));
  if (parts && !verbEndings) return parts;
  return { kind: 'parts', parts: endings };
}
