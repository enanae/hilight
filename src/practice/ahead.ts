/**
 * The pages ahead of the reader (story P4): which text a warm-up is for,
 * which saved words and phrases come up in it and how often, and how much of
 * it the reader knows.
 *
 * "The next pages" are defined once, by nextPages and chapterPages here: from
 * the middle of a chapter, the rest of it up to AHEAD_PAGES pages, or the next
 * chapter when less than a page is left; a chapter about to start, all of it,
 * or its first AHEAD_PAGES pages when it is longer than LONG_CHAPTER_PAGES. A
 * page is one of the reader's screens (its characters passed in), as the
 * bottom bar and Contents count pages, so "next 4 pages" says what is taken.
 * The warm-up and Sort's "In the next pages" both take this span.
 *
 * A word on those pages counts as one the reader knows when it is Known, or
 * when it is being learned and the reader knew it the last time it was
 * practised, and it is not due again yet. So a warm-up raises the share when
 * the reader knows its words, while levels stay the reader's own.
 *
 * Pure: the text, levels and records are passed in.
 */
import { findChunks, type ChunkPatterns } from '../phrases/chunks';
import { isVocabulary, tokenize, wordKey } from '../text/tokenizer';
import { stopsAfterWords } from '../text/sentence-stops';
import { KNOWN, UNKNOWN, type Level } from '../types';
import type { PracticeRecord } from './schedule';

export const AHEAD_PAGES = 4;
export const LONG_CHAPTER_PAGES = 10;

/** A stretch of a chapter's text, in characters from its start. */
export interface Span {
  from: number;
  to: number;
}

/**
 * The next pages from character `from` of the chapter being read (`chars` long), with `pageChars` characters on a
 * page; null when less than a page is left, so that the next chapter is taken instead (chapterPages).
 */
export function nextPages(chars: number, from: number, pageChars: number): Span | null {
  if (chars - from < pageChars) return null;
  return { from, to: Math.min(chars, from + AHEAD_PAGES * pageChars) };
}

/** The next pages in a chapter about to start (`chars` long): all of it, or its first pages when it is long. */
export function chapterPages(chars: number, pageChars: number): Span {
  return { from: 0, to: chars <= LONG_CHAPTER_PAGES * pageChars ? chars : Math.min(chars, AHEAD_PAGES * pageChars) };
}

/** How many characters a chapter's blocks hold. */
export function charCount(blocks: readonly string[]): number {
  return blocks.reduce((n, block) => n + block.length, 0);
}

/**
 * The blocks' text within a span, cut inside a block where needed: at a space, so that no word is cut in two (a word
 * across the span's start is left out, one across its end taken whole).
 */
export function sliceSpan(blocks: readonly string[], span: Span): string[] {
  const out: string[] = [];
  let at = 0;
  for (const block of blocks) {
    const start = at;
    at += block.length;
    if (at <= span.from) continue;
    if (start >= span.to) break;
    let from = Math.max(0, span.from - start);
    let to = Math.min(block.length, span.to - start);
    if (from > 0 && !/\s/u.test(block[from - 1]!)) from = nextSpace(block, from);
    if (to < block.length) to = nextSpace(block, to);
    const text = block.slice(from, to).trim();
    if (text) out.push(text);
  }
  return out;
}

function nextSpace(text: string, from: number): number {
  const found = text.slice(from).search(/\s/u);
  return found < 0 ? text.length : from + found;
}

/** What the pages ahead hold: each word's running count by its key (names and grammar words left out), and each saved phrase's. */
export interface AheadScan {
  words: Map<string, number>;
  phrases: Map<string, number>;
}

export function scanAhead(blocks: readonly string[], language: string, patterns: ChunkPatterns | null): AheadScan {
  const words = new Map<string, number>();
  const phrases = new Map<string, number>();
  for (const block of blocks) {
    const all = tokenize(block, language);
    const tokens = all.filter((t) => t.isWord);
    for (const token of tokens) {
      if (!isVocabulary(token)) continue;
      const key = wordKey(token, language);
      words.set(key, (words.get(key) ?? 0) + 1);
    }
    if (!patterns) continue;
    for (const match of findChunks(tokens.map((t) => wordKey(t, language)), patterns, undefined, undefined, stopsAfterWords(all))) {
      phrases.set(match.pattern.id, (phrases.get(match.pattern.id) ?? 0) + 1);
    }
  }
  return { words, phrases };
}

/** Whether a learning word or phrase counts as known on the pages ahead: known the last time, and not due yet. */
export function knewLately(record: PracticeRecord | undefined, now: number): boolean {
  return record !== undefined && !record.missed && record.due > now;
}

/**
 * Whether a learning word or phrase counts as known on the pages ahead, in the figures about them: got right the last
 * time it was practised. Not whether it is due again: the same chapter then read 5% after a warm-up and 0% the next
 * day, with nothing done in between, as the words fell due (R23 tomas-3). Which words a warm-up takes is knewLately's.
 */
export function gotRightLast(record: PracticeRecord | undefined): boolean {
  return record !== undefined && !record.missed;
}

/** The running words of the pages ahead: Known, learning but known lately, learning, unknown. */
export interface Readiness {
  total: number;
  known: number;
  lately: number;
  learning: number;
  unknown: number;
}

/**
 * How much of the pages ahead the reader knows. `levelOf`: a word key's level as shown; `lately`: whether a
 * learning word was known the last time it was practised (see knewLately); `aside`: levels off the path
 * (levels/path.ts), whose words are left out.
 */
export function readiness(words: ReadonlyMap<string, number>, levelOf: (key: string) => Level, lately: (key: string) => boolean, aside: ReadonlySet<Level> = new Set()): Readiness {
  const result: Readiness = { total: 0, known: 0, lately: 0, learning: 0, unknown: 0 };
  for (const [key, count] of words) {
    const level = levelOf(key);
    if (aside.has(level)) continue;
    result.total += count;
    if (level === KNOWN) result.known += count;
    else if (level === UNKNOWN) result.unknown += count;
    else if (lately(key)) result.lately += count;
    else result.learning += count;
  }
  return result;
}

/** The share of running words the reader knows there, 0..1 (0 for no words). */
export function knownThere(r: Readiness): number {
  return r.total === 0 ? 0 : (r.known + r.lately) / r.total;
}

/** Items by how often they come up, the most first; ties keep the order given. */
export function mostFirst(counts: ReadonlyMap<string, number>, items: readonly string[]): string[] {
  return [...items].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
}

/**
 * `items` in the order a book gives them (Ane, 10 Dec): the ones that come up most in it first, ties in the order they
 * first come up (`counts` keeps its words in that order); items the book doesn't have after them, in the order given.
 * `keyOf` gives the word an item is counted under (the word its level belongs to).
 */
export function bookOrder(counts: ReadonlyMap<string, number>, items: readonly string[], keyOf: (item: string) => string = (item) => item): string[] {
  const place = new Map([...counts.keys()].map((word, i) => [word, i]));
  const inBook = items.filter((item) => place.has(keyOf(item)));
  const rest = items.filter((item) => !place.has(keyOf(item)));
  inBook.sort((a, b) => counts.get(keyOf(b))! - counts.get(keyOf(a))! || place.get(keyOf(a))! - place.get(keyOf(b))!);
  return [...inBook, ...rest];
}
