/**
 * The parts row of the low word panel (word parts round, story WP1): a word's parts with their meanings, or for a
 * Sino-Korean word the syllable it shares with another word. Read from the language's family file, fetched once;
 * nothing while it loads, for a language without one, for a word the file does not split, or when the reader turned
 * the parts off in Settings. It does not wait for the dictionary: the file is on the device (walkthrough, root cause 2).
 */
import { readingDescriptionOf } from '../../../languages/reading/all';
import { useEffect, useState } from 'preact/hooks';
import { loadedFamilies, loadFamilies, type FamilyData } from '../../../families/families';
import { familyHanja, sharedSyllable, wordParts, type SharedSyllable, type WordPart } from '../../../families/word-parts';
import type { PatternEnd } from '../../expression-here';
import { asksForHanja } from '../../hanja-question';
import { shownEndings } from '../../../text/analysers/korean-endings';
import { UNKNOWN } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { showsHanja, showsWordParts, vocabularyVersion } from '../../state';

export type ShownParts = { kind: 'parts'; parts: WordPart[] } | { kind: 'shared'; shared: SharedSyllable } | null;

/** The language's family file, in the first frame where it is loaded already, so that a row under the line does not come
 * a moment later and move what stands under it; null while it is fetched, when `wanted` is false, or when there is none. */
export function useFamilyData(language: string, wanted: boolean): FamilyData | null {
  const [, arrived] = useState(0);
  const data = wanted ? loadedFamilies(language) : null;
  useEffect(() => {
    if (!wanted || data) return;
    let current = true;
    void loadFamilies(language).then((loaded) => current && loaded && arrived((n) => n + 1));
    return () => {
      current = false;
    };
  }, [language, wanted, data]);
  return data;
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
  const wanted = word !== null && readingDescriptionOf(language)?.wordPage?.besideTheWord === 'hanja' && showsHanja.value === true;
  const data = useFamilyData(language, wanted);
  return wanted && data ? familyHanja(data, word) : null;
}

/** The same hanja for the question whether to show them (HanjaQuestion.tsx), at a word that asks it; null otherwise. */
export function useHanjaToAsk(language: string, word: string | null): string | null {
  const wanted = word !== null && readingDescriptionOf(language)?.wordPage?.besideTheWord === 'hanja' && asksForHanja(word);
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
 * a word said twice with what that adds (doubled-words.ts), or its parts. Verb endings (and the copula's: 사람이라) come first, since they say how the word is used in this sentence;
 * a word with only particles shows its parts when it has any, and its particles otherwise.
 */
export function lowRow(parts: ShownParts, span: HTMLElement | null, patternEnd: PatternEnd | null = null, partOfSpeech: string | null = null): ShownParts {
  const raw = span?.dataset.endings;
  const endings = shownEndings(raw, partOfSpeech);
  // A verb whose end is a pattern's names it even where the analyser gave no endings.
  if (!endings) return patternEnd && !parts ? { kind: 'parts', parts: withPattern([], patternEnd) } : parts;
  // A word said twice (doubled-words.ts) says so before its parts, as a verb's endings do.
  const verbEndings = raw!.split(' ').some((piece) => /\/(E|VC|JA$|ZH$|TW.?$)/.test(piece));
  if (parts && !verbEndings) return parts;
  return { kind: 'parts', parts: patternEnd ? withPattern(endings, patternEnd) : endings };
}

/**
 * A Japanese word's endings where its end is a grammar pattern's (変えなければ of 変えなければならない): the pattern
 * first, with what it means, in place of the endings it is written with, which read on their own would mislead
 * (〜ない + 〜ば, "if not", for "must"). Endings before it stay: 変えられなければ is still 〜られる.
 */
export function withPattern(endings: readonly WordPart[], patternEnd: PatternEnd): WordPart[] {
  // An ending is the pattern's when it starts with one of the end's letters and is no longer than the end: 〜ない and
  // 〜ば of なければ, 〜て of て; not 〜ている before the て of 〜てもいい.
  const inEnd = (part: WordPart) => {
    const form = part.text.replace(/^〜/u, '');
    return form.length <= patternEnd.end.length && patternEnd.end.includes(form[0] ?? ' ');
  };
  return [{ text: patternEnd.shown, meaning: patternEnd.definition }, ...endings.filter((part) => !inEnd(part))];
}
