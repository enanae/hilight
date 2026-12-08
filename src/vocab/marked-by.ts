/**
 * Who marked a word (story KW11): a word the app gave its level, not the reader, says so. The app marks words when the
 * reader turns the page (the read-past setting), with the rest of a chapter, and when a backup is restored. Those are
 * the changes to many words at once in Changes (changes.ts), kept for 30 days, so the line is there as long as the
 * change can be undone.
 *
 * A word the reader set by hand since shows no line: its level is theirs now.
 */
import { effect, signal } from '@preact/signals';
import type { Level } from '../types';
import { changesVersion, listChanges, type ChangeRecord } from './changes';

/** How the app gave a word its level, when it did. */
export type MarkedHow = 'read-past' | 'rest-of-chapter' | 'copy';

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
  if (!marked || levels.level(language, word) !== marked.level) return null;
  const set = levels.changedAt(language, word);
  return set !== undefined && set > marked.at + SAME_CHANGE_MS ? null : marked;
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
  watch();
  void markedByVersion.value;
  const words = new Set<string>();
  for (const [word] of index.get(language) ?? []) {
    const marked = markedByIn(index, levels, language, word);
    if (marked?.how === how) words.add(word);
  }
  return words;
}
