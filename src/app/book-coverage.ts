/**
 * How much of the open book's text the reader knows, counted by how often each word comes up (study D1-A): the bottom
 * bar's "64% known", the top strip (top-strip.ts) and the Settings hint that names it read the same count.
 */
import { effect, signal, untracked } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import { UNKNOWN, type Book, type Level, type VocabChange } from '../types';
import type { LevelConfig } from '../levels/config';
import { phrasesInside, type PhrasesInside } from '../phrases/book-cover';
import { phraseStore, type PhraseChange, type SavedPhrase } from '../phrases/store';
import { readBook } from '../vocab/book-scan';
import { whenIdle } from '../browser-turns';
import { slicePauses } from '../reader/slices';
import { chunkSource, reader } from './book-reader';
import { CoverageTally, type Coverage } from '../vocab/coverage';
import { vocabulary } from '../vocab/vocabulary';
import { openBookWords } from './book-words';
import { bookCoverageNow } from './known-share';
import { offPath } from './level-order';
import { language, levels, vocabularyVersion, bookSplitting } from './state';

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
  /** Words only: "64% known" and the bottom bar's small bar, as every other figure counts (known-share.ts). */
  words: CoverageTally;
  /** Words, and words inside saved phrases at the phrase's level where further along: the top strip (BookStrip.tsx). */
  strip: CoverageTally;
  /** What the tallies were made from, so that phrases found later change only the strip's words inside them. */
  counted: ReadonlyMap<string, number>;
  config: LevelConfig;
  aside: ReadonlySet<Level>;
  /** The phrases found that the strip counts now. */
  found: Found | null;
}

/** The open book's tallies, made once per book, language, set of levels and Other levels, then kept up to date by marks. */
let live: Live | null = null;
const tallied = signal<Coverage | null>(null);
const stripTallied = signal<Coverage | null>(null);
let started = false;
/** The book and language the drawn count is of. */
let countedBook: Book | null = null;
let countedLanguage = '';

/**
 * The open book's words in their levels, kept up to date a word at a time (CoverageTally): a mark looks again only at
 * the words it changed, never the whole book, so the bottom bar can follow every mark on a long book.
 */
export function openBookCoverage(): Coverage | null {
  start();
  return tallied.value;
}

/**
 * The same for the top strip, which also counts saved phrases (Ane, 14 Dec: "marking a very common word or phrase"):
 * an occurrence inside a phrase the page draws counts at the phrase's level where that is further along. The figures
 * ("64% known", Vocabulary, the book end) stay counted by words, so that they agree with each other.
 */
export function openBookStripCoverage(): Coverage | null {
  start();
  return stripTallied.value;
}

/**
 * The first count of a book, in slices (CoverageTally.inSlices): the bar's figure shows once it is done. Levels that
 * change while it runs are counted again at its end (`missed`), as `follow` would have.
 */
async function tallyInSlices(words: ReadonlyMap<string, number>, lang: string, config: LevelConfig, aside: ReadonlySet<Level>): Promise<Live> {
  // Each word's level looked up once for the two tallies while they are made, as tallyOf does; later recounts ask the vocabulary.
  const firstLevels = new Map<string, Level>();
  let making = true;
  const levelOf = (word: string): Level => {
    if (!making) return vocabulary.level(lang, word);
    let level = firstLevels.get(word);
    if (level === undefined) firstLevels.set(word, (level = vocabulary.level(lang, word)));
    return level;
  };
  // After the opening's own work: in slices beside it, the reopen took 100-150 ms more time blocked at 4x slower.
  await whenIdle(1000);
  const found = phrasesFound.peek();
  const pause = slicePauses();
  const counted = await CoverageTally.inSlices(words, levelOf, config, aside, null, pause);
  const strip = await CoverageTally.inSlices(words, levelOf, config, aside, coverOf(found, words, lang), pause);
  making = false;
  return { language: lang, words: counted, strip, counted: words, config, aside, found };
}

function tallyOf(words: ReadonlyMap<string, number>, lang: string, config: LevelConfig, aside: ReadonlySet<Level>): Live {
  // Both tallies look up every word of the book when they are made: each level is looked up once for the two (on
  // reopening a long book that was one 250 ms task at 4x slower, reopen-smoothness). Later recounts ask the vocabulary.
  const firstLevels = new Map<string, Level>();
  let making = true;
  const levelOf = (word: string): Level => {
    if (!making) return vocabulary.level(lang, word);
    let level = firstLevels.get(word);
    if (level === undefined) firstLevels.set(word, (level = vocabulary.level(lang, word)));
    return level;
  };
  const found = phrasesFound.value;
  const made = {
    language: lang,
    words: new CoverageTally(words, levelOf, config, aside),
    strip: new CoverageTally(words, levelOf, config, aside, coverOf(found, words, lang)),
    counted: words,
    config,
    aside,
    found,
  };
  making = false;
  return made;
}

/** Whether two counts of a book's words are the same: the same words, each as often. */
function sameCounts(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [word, count] of a) if (b.get(word) !== count) return false;
  return true;
}

/** The saved phrases found in these words, as the strip counts them; null when they are of other words. */
function coverOf(found: Found | null, words: ReadonlyMap<string, number>, lang: string) {
  return found && found.words === words && found.language === lang ? { inside: found.inside, levelOf: (id: string) => phraseStore.get(lang, id)?.level ?? UNKNOWN } : null;
}

/** The first count running in slices: its number, so that a newer count or a closed book drops it. */
let counting = 0;
/** While it runs, the words whose levels changed meanwhile ('all' when any may have), to count again at its end. */
let missed: Set<string> | 'all' | null = null;

function show(): void {
  tallied.value = live?.words.coverage() ?? null;
  stripTallied.value = live?.strip.coverage() ?? null;
}

function start(): void {
  if (started) return;
  started = true;
  effect(() => {
    const words = openBookWords();
    const lang = language.value;
    const config = levels.value;
    const aside = offPath.value;
    const book = reader.book.value;
    // Read here so that the strip is counted again once the book's phrases are found.
    void phrasesFound.value;
    if (!words) {
      live = null;
      counting++;
      missed = null;
      // While the same book is counted again (an Ignore or a fix splits its text anew), the last count stays drawn, so
      // the strip does not blink out; the new count then moves it to where it now is.
      if (book === null || book !== countedBook || lang !== countedLanguage) show();
      return;
    }
    countedBook = book;
    countedLanguage = lang;
    const found = untracked(() => phrasesFound.value);
    if (live && live.language === lang && live.config === config && live.aside === aside && sameCounts(live.counted, words)) {
      // The book's words read again with the same counts (on reopening, the counts kept from the last visit, then the
      // book's own read seconds later): the tallies stand as they are.
      live.counted = words;
      // Only the book's phrases were found (again): the strip looks again at the words inside them. Counting the
      // whole book again here was a 250-450 ms task at 4x slower, seconds after a reopen, wherever the reader was.
      if (live.found !== found) {
        live.found = found;
        if (live.strip.setPhrases(coverOf(found, words, lang))) show();
      }
      return;
    }
    // Counted by the one rule (known-share.ts), with the levels read now. The book's first count runs in slices; a
    // book counted before (another set of levels, a split) is counted again at once, so that its figure never lags.
    if (!live) {
      const run = ++counting;
      missed = new Set();
      void untracked(() => tallyInSlices(words, lang, config, aside)).then((made) => {
        if (run !== counting) return;
        live = made;
        const again = missed;
        missed = null;
        if (again === 'all') live = tallyOf(words, lang, config, aside);
        else if (again && again.size > 0) {
          live.words.recount(again);
          live.strip.recount(again);
        }
        // Phrases found while it ran are counted as they would have been.
        const now = phrasesFound.peek();
        if (live.found !== now) {
          live.found = now;
          live.strip.setPhrases(coverOf(now, words, lang));
        }
        show();
      });
      return;
    }
    counting++;
    missed = null;
    live = untracked(() => tallyOf(words, lang, config, aside));
    show();
  });
  effect(findPhrasesWhenRead);
  vocabulary.subscribe(follow);
  phraseStore.subscribe(followPhrases);
  chunkSource.subscribe(followPatterns);
}

/** After a change of levels: the words it names looked at again, as the reader repaints them (reader.ts); every word when it says any may have changed. */
function follow(change: VocabChange): void {
  const words = change.all ? undefined : changedWords(change);
  if (!live && missed !== null && missed !== 'all' && change.language === countedLanguage) {
    if (words === undefined) missed = 'all';
    else for (const word of words) missed.add(word);
    return;
  }
  if (!live || change.language !== live.language) return;
  if (words === undefined) {
    const counted = untracked(openBookWords);
    if (!counted) return;
    live = tallyOf(counted, live.language, levels.peek(), offPath.peek());
    show();
    return;
  }
  const a = live.words.recount(words);
  const b = live.strip.recount(words);
  if (a || b) show();
}

/** The words a change of levels names, its forms and the words moved from and to. */
function changedWords(change: VocabChange): string[] {
  return [...change.entries.map((entry) => entry.word), ...(change.forms ?? []), ...(change.moved ?? []).flatMap((move) => [move.from, move.to])];
}

// --- Saved phrases in the whole book (src/phrases/book-cover.ts) ---

interface Found {
  words: ReadonlyMap<string, number>;
  language: string;
  inside: PhrasesInside;
  /** What each phrase was found as (phraseShape): a change of level alone is counted at once, without finding again. */
  shapes: Map<string, string>;
}

const phrasesFound = signal<Found | null>(null);
/** The search running, so that a newer one can stop it. */
let finding = 0;
/** Set while a phrase's level changed and nothing else: the patterns' change that follows needs no new search. */
let levelOnly = false;

/** What decides where a saved phrase is found: its words, the shapes kept with it, what was set aside or declined. */
function phraseShape(row: SavedPhrase): string {
  return JSON.stringify([row.words, row.variants ?? null, row.aside ?? null, row.notSame ?? null]);
}

/** Once the book's words are read, its saved phrases are found in it, a block at a time. */
function findPhrasesWhenRead(): void {
  const words = openBookWords();
  const lang = language.value;
  if (!words) return;
  untracked(() => {
    const found = phrasesFound.value;
    if (found?.words !== words || found.language !== lang) findPhrases();
  });
}

function findPhrases(): void {
  const book = reader.book.peek();
  const lang = language.peek();
  const words = untracked(openBookWords);
  if (!book || !words) return;
  const run = ++finding;
  const patterns = chunkSource.patterns(lang);
  const shapes = new Map(phraseStore.list(lang).map((row) => [row.id, phraseShape(row)]));
  if (!patterns) {
    // None saved (or not read yet: the chunk source says when they are).
    phrasesFound.value = { words, language: lang, inside: new Map(), shapes };
    return;
  }
  void readBook({ book, language: lang, splitting: bookSplitting.peek() })
    .then((read) => phrasesInside(read, patterns, slicePauses()))
    .then(
      (inside) => {
        if (run === finding && untracked(openBookWords) === words) phrasesFound.value = { words, language: lang, inside, shapes };
      },
      () => {},
    );
}

/** A phrase saved, changed or removed: a new level alone is counted at once; anything else is found again. */
function followPhrases(change: PhraseChange): void {
  const found = phrasesFound.peek();
  if (!found || change.language !== found.language) return;
  const same = change.ids.every((id) => {
    const row = phraseStore.get(change.language, id);
    return row !== undefined && found.shapes.get(id) === phraseShape(row);
  });
  if (!same) return;
  levelOnly = true;
  queueMicrotask(() => (levelOnly = false));
  if (live && live.language === change.language && live.strip.recountPhrases(change.ids)) show();
}

/** The language's patterns changed (phrases or dictionary forms): found again, unless only a level changed. */
function followPatterns(lang: string): void {
  queueMicrotask(() => {
    if (levelOnly || lang !== language.peek() || !untracked(openBookWords)) return;
    findPhrases();
  });
}
