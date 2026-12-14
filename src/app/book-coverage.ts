/**
 * How much of the open book's text the reader knows, counted by how often each word comes up (study D1-A): the bottom
 * bar's "64% known", the top strip (top-strip.ts) and the Settings hint that names it read the same count.
 */
import { effect, signal, untracked } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import type { VocabChange } from '../types';
import { CoverageTally, type Coverage } from '../vocab/coverage';
import { vocabulary } from '../vocab/vocabulary';
import { openBookWords } from './book-words';
import { bookCoverageNow } from './known-share';
import { offPath } from './level-order';
import { language, levels, vocabularyVersion } from './state';

/**
 * A book's words in their levels (known-share.ts), worked out again when a level, the levels left out of practice or a
 * word's level changes (`version`: the vocabulary's, or the one a closed panel keeps showing); null without words.
 */
export function useCoverageOf(words: ReadonlyMap<string, number> | null, lang: string, version: number = vocabularyVersion.value): Coverage | null {
  const config = levels.value;
  const off = offPath.value;
  return useMemo(() => (words ? bookCoverageNow(words, lang) : null), [words, config, lang, version, off]);
}

/** The open book's words in their levels; null until the book's words are counted, or with no book open. */
export function useBookCoverage(): Coverage | null {
  return openBookCoverage();
}

interface Live {
  language: string;
  tally: CoverageTally;
}

/** The open book's tally, made once per book, language, set of levels and Other levels, then kept up to date by marks. */
let live: Live | null = null;
const tallied = signal<Coverage | null>(null);
let started = false;

/**
 * The open book's words in their levels, kept up to date a word at a time (CoverageTally): a mark looks again only at
 * the words it changed, never the whole book, so the top strip can follow every mark on a long book.
 */
export function openBookCoverage(): Coverage | null {
  start();
  return tallied.value;
}

function start(): void {
  if (started) return;
  started = true;
  effect(() => {
    const words = openBookWords();
    const lang = language.value;
    const config = levels.value;
    const aside = offPath.value;
    if (!words) {
      live = null;
      tallied.value = null;
      return;
    }
    // Counted by the one rule (known-share.ts), with the levels read now.
    live = { language: lang, tally: new CoverageTally(words, (word) => vocabulary.level(lang, word), config, aside) };
    tallied.value = live.tally.coverage();
  });
  vocabulary.subscribe(follow);
}

/** After a change of levels: the words it names looked at again, as the reader repaints them (reader.ts); every word when it says any may have changed. */
function follow(change: VocabChange): void {
  if (!live || change.language !== live.language) return;
  const words = change.all
    ? undefined
    : [...change.entries.map((entry) => entry.word), ...(change.forms ?? []), ...(change.moved ?? []).flatMap((move) => [move.from, move.to])];
  if (words === undefined) {
    const lang = live.language;
    const counted = untracked(openBookWords);
    if (!counted) return;
    live = { language: lang, tally: new CoverageTally(counted, (word) => vocabulary.level(lang, word), levels.peek(), offPath.peek()) };
    tallied.value = live.tally.coverage();
    return;
  }
  if (live.tally.recount(words)) tallied.value = live.tally.coverage();
}
