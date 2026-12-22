/**
 * Who marked a word (story KW11): a word the app gave its level, not the reader, says so. The app marks words when the
 * reader turns the page (the read-past setting), with the rest of a chapter, and when a backup is restored.
 *
 * That is kept with the word itself (its `how`, word-hows.ts), for as long as the word keeps that level (B-011,
 * N-vocab-12: read only from Changes, which go after 30 days, a word the app marked became one "you marked" by itself).
 * A word with no `how` kept (the reader set it, it was saved before this was kept, or put back by an undo) is read
 * from the changes to many words at once in Changes (changes.ts), as before.
 *
 * A word the reader set by hand since shows no line: its level is theirs now.
 */
import { effect, signal } from '@preact/signals';
import type { Level, WordHow } from '../types';
import { changesVersion, listChanges, type ChangeRecord } from './changes';

/** How the app gave a word its level, when it did. */
export type MarkedHow = WordHow;

export interface MarkedBy {
  how: MarkedHow;
  /** When the change happened (ms). */
  at: number;
  /** The level the change gave the word. */
  level: Level;
  /** For a backup: when it was saved (ms), when the file said. */
  savedAt?: number;
}

/** The level store this reads: the word's level now, and when it was last set here. */
export interface LevelsNow {
  level(language: string, word: string): Level;
  changedAt(language: string, word: string): number | undefined;
  /** How the word got its level, where that is kept with it; undefined: read from Changes. */
  how?(language: string, word: string): WordHow | undefined;
  /** The words of a language whose `how` is kept. */
  hows?(language: string): ReadonlyMap<string, WordHow>;
}

/** A level set within this long after the change is the change's own write, not the reader's. */
const SAME_CHANGE_MS = 60_000;

/** Per language, each word's latest change by the app. */
type Index = Map<string, Map<string, MarkedBy>>;

/** Index the changes: for each word, the latest one that gave it a level (none for words set back to Unknown). */
export function indexChanges(records: readonly ChangeRecord[]): Index {
  const index: Index = new Map();
  for (const record of [...records].sort((a, b) => a.at - b.at)) {
    const how = howOf(record);
    const words = index.get(record.language) ?? new Map<string, MarkedBy>();
    for (const change of record.words) {
      if (how === null || change.after === 0) {
        words.delete(change.word);
        continue;
      }
      const savedAt = record.cause.kind === 'copy' ? record.cause.savedAt : undefined;
      words.set(change.word, { how, at: record.at, level: change.after, ...(savedAt !== undefined && { savedAt }) });
    }
    index.set(record.language, words);
  }
  return index;
}

function howOf(record: ChangeRecord): MarkedHow | null {
  const kind = record.cause.kind;
  return kind === 'read-past' || kind === 'rest-of-chapter' || kind === 'copy' ? kind : null;
}

/** Who marked the word: the app's change, while the word still has the level it gave and the reader has not set it since. */
export function markedByIn(index: Index, levels: LevelsNow, language: string, word: string): MarkedBy | null {
  const marked = index.get(language)?.get(word);
  const kept = levels.how?.(language, word);
  if (kept !== undefined) return keptMark(kept, marked, levels, language, word);
  if (!marked || levels.level(language, word) !== marked.level) return null;
  const set = levels.changedAt(language, word);
  return set !== undefined && set > marked.at + SAME_CHANGE_MS ? null : marked;
}

/**
 * Who marked the word, by the `how` kept with it. While the change that marked it is still in Changes with the level
 * the word has, that change is given (its date, and a backup's date); after, the date the level was set.
 */
function keptMark(how: WordHow, change: MarkedBy | undefined, levels: LevelsNow, language: string, word: string): MarkedBy | null {
  const level = levels.level(language, word);
  if (level === 0) return null;
  if (change?.how === how && change.level === level) return change;
  return { how, at: levels.changedAt(language, word) ?? 0, level };
}

let index: Index = new Map();
/** Bumped when the index is read again, for the places that show the line. */
export const markedByVersion = signal(0);

async function refresh(): Promise<void> {
  index = indexChanges(await listChanges());
  markedByVersion.value++;
}

let watching = false;
/** Read the changes now and again whenever they change. Called by the first place that shows the line. */
function watch(): void {
  if (watching) return;
  watching = true;
  effect(() => {
    void changesVersion.value;
    void refresh();
  });
}

/** Who marked the word on this device, for the panels. Subscribes the caller to the index. */
export function markedBy(levels: LevelsNow, language: string, word: string): MarkedBy | null {
  watch();
  void markedByVersion.value;
  return markedByIn(index, levels, language, word);
}

/** The words of a language the app marked in one way (for Vocabulary's filter, KW12). */
export function wordsMarked(levels: LevelsNow, language: string, how: MarkedHow): Set<string> {
  return wordsMarkedByHow(levels, language)[how];
}

/**
 * The words of a language the app marked, by each way, in one pass over the words (Vocabulary's filters, KW12): three
 * passes took about 0.5 s at each opening for a reader with 30,000 words from a backup, on a phone 4x slower.
 */
export function wordsMarkedByHow(levels: LevelsNow, language: string): Record<MarkedHow, Set<string>> {
  watch();
  void markedByVersion.value;
  const words: Record<MarkedHow, Set<string>> = { 'read-past': new Set(), 'rest-of-chapter': new Set(), copy: new Set() };
  const candidates = new Set([...(index.get(language)?.keys() ?? []), ...(levels.hows?.(language).keys() ?? [])]);
  for (const word of candidates) {
    const marked = markedByIn(index, levels, language, word);
    if (marked) words[marked.how].add(word);
  }
  return words;
}
