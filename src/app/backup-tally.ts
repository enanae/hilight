/**
 * What changed since the last backup: how many words, phrases and notes, kept in localStorage so that they survive reloads.
 * Every place that says what is in the last backup asks here. Changes are counted by backup-reminder.ts, as they are
 * made (saved-changes.ts).
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { changedWords } from '../vocab/word-count';
import { backupNotes } from './backup-settings';
import { formatCount, joinAnd } from './format';

/** Bumped when a copy is saved or a change is counted, for the places that say when the last copy was and what changed since. */
export const copySavedVersion = signal(0);

export const BACKUP_REMINDER_KEY = 'hilight-backup-reminder';
/**
 * The most changes listed with what was there before (see Tally.words); those made after that are counted only. The list
 * is kept in localStorage, which holds about 5 MB for the whole site: adding a backup of 200,000 words listed them all
 * (4 MB), so every setting written after it failed with "This device is full", and each level set wrote the 4 MB again.
 * Past this many, the reminder is long due and an undo matters little to the count.
 */
export const MOST_LISTED = 1_000;

/** What a reader saves that is counted: words, phrases, and notes on either. */
export type SavedKind = 'words' | 'phrases' | 'notes';
export type SavedCounts = Record<SavedKind, number>;

/**
 * What tells one state of a word, phrase or note from another, in two numbers. A word: its level and the date it was set
 * (0: none). A phrase or note: see saved-changes.ts.
 */
export type Stamp = [number, number];
/** A stamp as the last backup holds it; null: not known. */
type Was = Stamp | null;

export interface Tally {
  /** Changes counted without being listed (see MOST_LISTED). */
  changed: SavedCounts;
  /**
   * Each word, phrase and note that changed since the last backup, by listedKey, with its stamp then. One put back as it was
   * (an undo) leaves the list, so Replace and its Undo leave the count where it was, and a word changed twice counts once.
   */
  words: Record<string, Was>;
  /** When the first of the counted changes was made (ms since 1970), if any was. */
  since?: number;
  /**
   * When the reader last answered the reminder or put it away. Older versions stored `remindedAt`, set even when the
   * reader never saw the reminder: it is not read.
   */
  answeredAt?: number;
  /** When a copy was last saved here. */
  savedAt?: number;
  /** Whether phrases and notes are counted: up to version 2.5 only words were, see countEarlier. */
  everyKind?: true;
}

export const NONE: SavedCounts = { words: 0, phrases: 0, notes: 0 };
/** A word's key is as earlier versions wrote it; no word, language or kind holds a line break. */
export const listedKey = (kind: SavedKind, language: string, key: string) => (kind === 'words' ? `${language}\n${key}` : `${language}\n${kind}\n${key}`);

/** What `listedKey` was given. */
export function listedParts(listed: string): { kind: SavedKind; language: string; key: string } {
  const [language = '', kind = '', key] = listed.split('\n');
  return key === undefined ? { kind: 'words', language, key: kind } : { kind: kind as SavedKind, language, key };
}

const count = (value: unknown): number => (Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : 0);
const time = (value: unknown): number | undefined => (Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : undefined);

/** Counts as stored; a number alone is from a version that counted only words. */
function cleanCounts(value: unknown): SavedCounts {
  if (typeof value !== 'object' || value === null) return { ...NONE, words: count(value) };
  const { words, phrases, notes } = value as Record<string, unknown>;
  return { words: count(words), phrases: count(phrases), notes: count(notes) };
}

function cleanWords(value: unknown): Record<string, Was> {
  const words: Record<string, Was> = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return words;
  for (const [key, was] of Object.entries(value as Record<string, unknown>)) {
    if (was === null) words[key] = null;
    else if (Array.isArray(was) && was.length === 2 && Number.isSafeInteger(was[0]) && Number.isSafeInteger(was[1])) words[key] = [was[0] as number, was[1] as number];
  }
  return words;
}

/**
 * How many words, phrases and notes a tally counts. Each word once, however many of its forms are listed (rule 8 of
 * docs/numbers.md). Notes are not counted while the reader leaves them out of backups.
 */
export function countsOf({ changed, words }: Pick<Tally, 'changed' | 'words'>): SavedCounts {
  const counts = { ...changed };
  const wordsOf = new Map<string, { word: string }[]>();
  for (const { kind, language, key } of Object.keys(words).map(listedParts)) {
    if (kind !== 'words') counts[kind]++;
    else if (wordsOf.has(language)) wordsOf.get(language)!.push({ word: key });
    else wordsOf.set(language, [{ word: key }]);
  }
  for (const [language, rows] of wordsOf) counts.words += changedWords(language, rows).length;
  if (!backupNotes.peek()) counts.notes = 0;
  return counts;
}

export const total = ({ words, phrases, notes }: SavedCounts): number => words + phrases + notes;

/**
 * The tally as last read, kept with the stored text it came from. A well-used reader's tally lists thousands of words,
 * and each level set reads it several times (the count, the reminder, the line in Vocabulary): it is parsed again only
 * when the stored text changed. Nothing changes a tally read; a change is written as a new one.
 */
let lastRead: { text: string | null; tally: Tally } | null = null;

export function readTally(): Tally {
  const text = readStored(BACKUP_REMINDER_KEY);
  if (lastRead?.text !== text) lastRead = { text, tally: parse(text) };
  return lastRead.tally;
}

function parse(text: string | null): Tally {
  try {
    const parsed = JSON.parse(text ?? 'null') as Record<string, unknown> | null;
    const listed = Object.entries(cleanWords(parsed?.words));
    const changed = cleanCounts(parsed?.changed);
    // Listed past the limit by an earlier version: counted only.
    for (const [key] of listed.slice(MOST_LISTED)) changed[listedParts(key).kind]++;
    return {
      changed,
      words: Object.fromEntries(listed.slice(0, MOST_LISTED)),
      since: time(parsed?.since),
      answeredAt: time(parsed?.answeredAt),
      savedAt: time(parsed?.savedAt),
      ...(parsed?.everyKind === true && { everyKind: true as const }),
    };
  } catch {
    return { changed: { ...NONE }, words: {} };
  }
}

export function writeTally(tally: Tally): void {
  writeStored(BACKUP_REMINDER_KEY, JSON.stringify(tally));
  copySavedVersion.value = copySavedVersion.peek() + 1;
}

/** The words, phrases and notes that differ from the last backup, or that the reader changed after it. */
export function savedChanges(): SavedCounts {
  return countsOf(readTally());
}

/** How many those are together. */
export function changesSinceBackup(): number {
  return total(savedChanges());
}

/** "46 words", "3 words, 2 phrases and 1 note". */
export function countsText(counts: SavedCounts): string {
  const parts = (Object.keys(NONE) as SavedKind[]).filter((kind) => counts[kind] > 0);
  return joinAnd(parts.map((kind) => `${formatCount(counts[kind])} ${counts[kind] === 1 ? kind.slice(0, -1) : kind}`));
}

/** When a copy of the words was last saved here (ms), if ever. */
export function lastCopySaved(): number | undefined {
  return readTally().savedAt;
}
