/**
 * The pages ahead of the reader (story P4): which text a warm-up is for,
 * which saved words and phrases come up in it and how often, and how much of
 * it the reader knows.
 *
 * "The pages ahead" is the next chapter, or its first AHEAD_PAGES pages when
 * it is longer than LONG_CHAPTER_PAGES; from the middle of a chapter, the rest
 * of it up to AHEAD_PAGES pages, or the next chapter when less than a page is
 * left. A page is PAGE_WORDS running words.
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
import { KNOWN, UNKNOWN, type Level } from '../types';
import type { PracticeRecord } from './schedule';

export const PAGE_WORDS = 300;
export const AHEAD_PAGES = 4;
export const LONG_CHAPTER_PAGES = 10;

/** How many running words (every word token) a text has. */
export function wordCount(blocks: readonly string[], language: string): number {
  return blocks.reduce((n, block) => n + tokenize(block, language).filter((t) => t.isWord).length, 0);
}

/** The blocks from running word `from` on, at most `max` running words of them, cut inside a block where needed. */
export function sliceWords(blocks: readonly string[], language: string, from: number, max: number): string[] {
  const out: string[] = [];
  const end = from + max;
  let index = 0;
  for (const block of blocks) {
    if (index >= end) break;
    let text = '';
    for (const token of tokenize(block, language)) {
      if (token.isWord) {
        if (index >= end) break;
        if (index++ < from) continue;
      } else if (from > 0 && index <= from) continue;
      text += token.text;
    }
    if (text.trim()) out.push(text.trim());
  }
  return out;
}

/** The pages ahead in a chapter about to start: all of it, or its first pages when it is long. */
export function chapterAhead(blocks: readonly string[], language: string): string[] {
  if (wordCount(blocks, language) <= LONG_CHAPTER_PAGES * PAGE_WORDS) return [...blocks];
  return sliceWords(blocks, language, 0, AHEAD_PAGES * PAGE_WORDS);
}

/**
 * The pages ahead from running word `from` of the chapter being read; null when less than a page is
 * left, so that the next chapter is taken instead.
 */
export function restAhead(blocks: readonly string[], language: string, from: number): string[] | null {
  if (wordCount(blocks, language) - from < PAGE_WORDS) return null;
  return sliceWords(blocks, language, from, AHEAD_PAGES * PAGE_WORDS);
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
    const tokens = tokenize(block, language).filter((t) => t.isWord);
    for (const token of tokens) {
      if (!isVocabulary(token)) continue;
      const key = wordKey(token, language);
      words.set(key, (words.get(key) ?? 0) + 1);
    }
    if (!patterns) continue;
    for (const match of findChunks(tokens.map((t) => wordKey(t, language)), patterns)) {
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
