/**
 * The warm-up for the pages ahead in the open book (stories P4 to P6): where
 * those pages are, the saved words and phrases on them that practice takes,
 * and how much of them the reader knows (src/practice/ahead.ts).
 */
import type { PracticeSize } from '../practice/settings';
import { signal } from '@preact/signals';
import { displayLevel, type LevelConfig } from '../levels/config';
import { offPathOf } from '../levels/path';
import { phraseStore } from '../phrases/store';
import { entriesIn } from '../reader/parts';
import { chapterPages, charCount, gotRightLast, knewLately, mostFirst, nextPages, readiness, scanAhead, sliceSpan, type AheadScan, type Readiness } from '../practice/ahead';
import { isStep, startSteps, type StartStep } from '../practice/steps';
import { chosenStartSteps } from '../practice/settings';
import { PHRASE_PRACTICE_KEY, records } from '../practice/store';
import { tokenizeBlock } from '../text/book-text';
import type { Book, Level } from '../types';
import { vocabulary } from '../vocab/vocabulary';
import { chunkSource, reader } from './book-reader';
import { charsPerPage } from './chapter-place';
import { roundPagesUp, wholePages } from './contents';
import { formatCount } from './format';

/** A card's item is a saved word, or a saved phrase as this prefix and its id (no word holds a line break). */
const PHRASE_ITEM = 'phrase\n';
export const phraseItem = (id: string): string => PHRASE_ITEM + id;
export const phraseIdOf = (item: string): string | null => (item.startsWith(PHRASE_ITEM) ? item.slice(PHRASE_ITEM.length) : null);

/** The pages a warm-up is for. */
export interface PagesAhead {
  book: Book;
  language: string;
  /** The section they are in. */
  sectionIndex: number;
  /** The chapter's name from the contents ("Chapter III"), or null when the contents does not name it. */
  label: string | null;
  /** The next chapter (offered at a chapter's end), or the rest of the one being read. */
  kind: 'next' | 'rest';
  /** For the rest of a chapter: the reader's pages the span fills (practice/ahead.ts, nextPages), "next 4 pages". */
  pages: number | null;
  /**
   * For a long next chapter: the pages at its start that were counted (practice/ahead.ts, chapterPages), so that the
   * figures say they are about those pages, not the whole chapter (B2 leftover). Null when the whole chapter counts.
   */
  firstPages?: number | null;
  scan: AheadScan;
}

/** The first section from `from` on with words, or null. */
async function sectionWithWords(book: Book, language: string, from: number): Promise<number | null> {
  for (let i = from; i < book.sectionCount; i++) {
    const blocks = await book.textBlocks(i).catch(() => []);
    if (blocks.some((block) => tokenizeBlock(block, language).some((t) => t.isWord))) return i;
  }
  return null;
}

export function labelOf(book: Book, sectionIndex: number): string | null {
  return entriesIn(book.toc, sectionIndex)[0]?.label ?? null;
}

/**
 * The chapter after section `after`, as the warm-up offered at a chapter's end takes it; null at the book's end. Worked
 * out once per book, language and chapter, and shared: the chapter end and Practice's start then count the very same
 * words, so their figures can never differ (R21 B, lucia-8: 79% at the chapter end, 78% in Practice a minute later).
 */
export function nextChapter(book: Book, language: string, after: number): Promise<PagesAhead | null> {
  const patterns = chunkSource.patterns(language);
  let kept = nextChapters.get(book);
  if (!kept) nextChapters.set(book, (kept = new Map()));
  const key = `${language}\n${after}`;
  const found = kept.get(key);
  if (found && found.patterns === patterns) return found.ahead;
  // Its pages are counted at the page's size when first asked for, also when the saved phrases change: the screen's
  // measure may settle meanwhile, and the chapter end and Practice would then count different pages.
  const pageChars = found?.pageChars ?? charsPerPage();
  const ahead = scanNextChapter(book, language, after, patterns, pageChars);
  kept.set(key, { patterns, pageChars, ahead });
  // A failed read is not kept, so that the next asks again.
  ahead.catch(() => kept.delete(key));
  return ahead;
}

const nextChapters = new WeakMap<Book, Map<string, { patterns: ReturnType<typeof chunkSource.patterns>; pageChars: number; ahead: Promise<PagesAhead | null> }>>();

async function scanNextChapter(book: Book, language: string, after: number, patterns: ReturnType<typeof chunkSource.patterns>, pageChars: number): Promise<PagesAhead | null> {
  const index = await sectionWithWords(book, language, after + 1);
  if (index === null) return null;
  const blocks = await book.textBlocks(index).catch(() => []);
  const chars = charCount(blocks);
  const span = chapterPages(chars, pageChars);
  const firstPages = span.to < chars ? wholePages(span.to / pageChars) : null;
  return { book, language, sectionIndex: index, label: labelOf(book, index), kind: 'next', pages: null, firstPages, scan: scanAhead(sliceSpan(blocks, span), language, patterns) };
}

/**
 * Whether the reader is at the end of the chapter on screen: its end (the chapter end's cards) is on screen, or no
 * screen of the chapter is left below. There the pages ahead are the next chapter, as the chapter end shows them.
 */
function atChapterEnd(): boolean {
  const end = reader.firstWordOnScreen?.()?.getRootNode() as ParentNode | undefined;
  const box = end?.querySelector?.('.hl-chapter-end-row')?.getBoundingClientRect();
  if (box && box.width > 0 && box.top < window.innerHeight && box.bottom > 0 && box.left < window.innerWidth && box.right > 0) return true;
  const left = reader.screensLeft?.() ?? null;
  return left !== null && roundPagesUp(left) === 0;
}

/** The pages ahead of the place being read in the open book; null without a book, or at its end. */
export async function pagesAheadNow(language: string): Promise<PagesAhead | null> {
  const book = reader.book.peek();
  if (!book) return null;
  const index = reader.sectionIndex.peek();
  if (atChapterEnd()) return nextChapter(book, language, index);
  const blocks = await book.textBlocks(index).catch(() => []);
  const chars = charCount(blocks);
  const pageChars = charsPerPage();
  // Counted by the text on screen, not the scroll, as the bottom bar and Contents count it (reader.ts, textFraction).
  const from = Math.round((reader.placeInSection?.() ?? reader.position().scrollFraction) * chars);
  // On a chapter's first page, before reading on, the pages ahead are that chapter as its chapter end before counted it.
  if (from < pageChars) {
    const chapter = await nextChapter(book, language, index - 1);
    if (chapter?.sectionIndex === index) return chapter;
  }
  const span = nextPages(chars, from, pageChars);
  if (span === null) return nextChapter(book, language, index);
  const pages = wholePages((span.to - span.from) / pageChars);
  return { book, language, sectionIndex: index, label: labelOf(book, index), kind: 'rest', pages, scan: scanAhead(sliceSpan(blocks, span), language, chunkSource.patterns(language)) };
}

/** Whether a level's words and phrases are practised, and where they start. */
export function practisedStarts(config: LevelConfig): Map<Level, StartStep> {
  return startSteps(config, chosenStartSteps.value);
}

export const isPractised = (starts: ReadonlyMap<Level, StartStep>, level: Level): boolean => isStep(starts.get(level));

/** The saved words (with how often they come up) and phrases on the pages ahead at a practised level. */
function practisedAhead(ahead: PagesAhead, config: LevelConfig, withPhrases: boolean): { words: Map<string, number>; phrases: string[] } {
  const { language } = ahead;
  const starts = practisedStarts(config);
  const words = new Map<string, number>();
  for (const [key, count] of ahead.scan.words) {
    if (!isPractised(starts, displayLevel(config, vocabulary.level(language, key)))) continue;
    const saved = vocabulary.levelWord(language, key);
    words.set(saved, (words.get(saved) ?? 0) + count);
  }
  const phrases = withPhrases
    ? [...ahead.scan.phrases.keys()].filter((id) => {
        const row = phraseStore.get(language, id);
        return row !== undefined && isPractised(starts, displayLevel(config, row.level));
      })
    : [];
  return { words, phrases };
}

/** Fewer items than this to practise in the pages ahead: the warm-up is not offered first (chapter end, Practice). */
export const MIN_WARM_UP = 3;

/**
 * The warm-up's items: the saved words and phrases on the pages ahead, at a practised level, that the reader
 * does not already know there (knewLately), the ones that come up most first; words and phrases in turn.
 */
export function warmUpItems(ahead: PagesAhead, config: LevelConfig, withPhrases: boolean, now: number): string[] {
  const { language } = ahead;
  const practised = practisedAhead(ahead, config, withPhrases);
  const wordRecords = records(language);
  const words = mostFirst(practised.words, [...practised.words.keys()].filter((word) => !knewLately(wordRecords[word], now)));
  if (!withPhrases) return words;
  const phraseRecords = records(language, PHRASE_PRACTICE_KEY);
  const phrases = mostFirst(ahead.scan.phrases, practised.phrases.filter((id) => !knewLately(phraseRecords[id], now))).map(phraseItem);
  return inTurn(words, phrases);
}

/** Where a figure about the pages ahead counts, for its label (FS7): "in Capítulo III", or "on the next pages". */
export function scopeOf(ahead: PagesAhead): string {
  if (ahead.kind === 'next') return ahead.firstPages ? `on the first ${formatCount(ahead.firstPages)} pages of ${ahead.label ?? 'the next chapter'}` : `in ${ahead.label ?? 'the next chapter'}`;
  return ahead.pages === 1 ? 'on the next page' : ahead.pages === null ? 'on the next pages' : `on the next ${formatCount(ahead.pages)} pages`;
}

/** Every saved word and phrase item found on the pages ahead, practised or not. */
export function itemsAhead(ahead: PagesAhead): Set<string> {
  const words = [...ahead.scan.words.keys()].map((key) => vocabulary.levelWord(ahead.language, key));
  return new Set([...words, ...[...ahead.scan.phrases.keys()].map(phraseItem)]);
}

/** Words and phrases in turn (a word, then a phrase) until one runs out, then the rest. */
export function inTurn<T>(words: readonly T[], phrases: readonly T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(words.length, phrases.length); i++) {
    if (i < words.length) out.push(words[i]!);
    if (i < phrases.length) out.push(phrases[i]!);
  }
  return out;
}

/**
 * How much of the pages ahead the reader knows now: Known, and the learning words got right the last time they were
 * practised (gotRightLast). It changes only with what the reader does (a mark, an answer), never with the date, so the
 * chapter end, a warm-up and Practice say the same for the same chapter (R23 tomas-3).
 */
export function readinessOf(ahead: PagesAhead, config: LevelConfig, _now?: number): Readiness {
  const { language } = ahead;
  const wordRecords = records(language);
  const starts = practisedStarts(config);
  return readiness(
    ahead.scan.words,
    (key) => displayLevel(config, vocabulary.level(language, key)),
    (key) => gotRightLast(wordRecords[vocabulary.levelWord(language, key)]),
    offPathOf(config, (level) => starts.get(level)),
  );
}

/**
 * A warm-up asked for from a chapter's end (story P5): practice opens and starts it at once. With `items`, exactly those
 * (the book end's "Practise them": the book's words it counted), else the warm-up's own.
 */
/** `bookEnd`: asked for at the book's end, where there is no chapter left to start (promise N-practice-02). */
export const warmUpRequest = signal<{ ahead: PagesAhead; size: PracticeSize; items?: readonly string[]; bookEnd?: true } | null>(null);
