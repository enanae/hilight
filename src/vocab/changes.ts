/**
 * Changes to many words at once, kept for 30 days so that each can be undone later: opening a copy of the reader's
 * words, forms of a word listed under one word, words marked Known when the reader turned the page, the rest of a
 * chapter marked Known, words forgotten. A one-shot Undo toast vanishes when the reader leaves the screen; this record
 * does not.
 *
 * Each record keeps, per word, the level before and after, and the date of the level before. Undo sets back only the
 * words that still have the level the change gave them: a word the reader changed since stays as it is. A word set back
 * gets its earlier level and its earlier date, exactly as before the change (putBack): an undo is not a change the
 * reader made today, so it does not move the word to Today or win "the newer change" in a later backup.
 *
 * Kept in its own IndexedDB database, in the same browser storage as the words: it is not a copy, and never called one.
 */
import { type DBSchema, type IDBPDatabase } from 'idb';
import { signal } from '@preact/signals';
import { isSameDay } from '../days';
import type { Level } from '../types';
import { DatabaseBlockedError, DatabaseTimeoutError, open, queued } from './db';
import { leaveForms } from './forms-left';
import { putBack, type EarlierLevel } from './put-back';
import { connectionLost, isLostConnection } from '../storage';

/** How long a change can be undone. */
export const KEEP_CHANGES_DAYS = 30;
export const KEEP_CHANGES_MS = KEEP_CHANGES_DAYS * 24 * 60 * 60 * 1000;

/** What made the change, in the reader's terms. */
export type ChangeCause =
  /** A copy of the reader's words was opened here: when it was saved, and on what kind of device. */
  | { kind: 'copy'; savedAt?: number; device?: string; replace?: boolean }
  /** Printed forms now listed under their dictionary form: one word's (`into`, `forms`), or several words'. `kept` says which level stayed. */
  | {
      kind: 'forms';
      into?: string;
      forms?: string[];
      kept: 'set' | 'further' | 'both';
    }
  /**
   * Saved forms of words joined under their dictionary form, all at the same level: nothing to undo, as a form and its
   * dictionary form are one word. `example` names one of them.
   */
  | { kind: 'joined'; example?: { from: string; to: string } }
  /** Words saved in two spellings at two levels, joined into one (join-words.ts). `kept` as for `forms`. */
  | { kind: 'spellings'; kept: 'set' | 'further' | 'both' }
  /** Words marked Known when the reader turned the page (the "Words I read past become Known" setting). */
  | { kind: 'read-past'; book?: string }
  /** The rest of a chapter marked Known from the chapter's end. */
  | { kind: 'rest-of-chapter'; book?: string }
  /**
   * Words set back to Unknown from Settings. `count` is how many the question and the message said: counted before the
   * change, as a form without a level is no longer a word of its own after it.
   */
  | { kind: 'forget'; book?: string; count?: number };

export interface WordChange {
  word: string;
  before: Level;
  /** When `before` was set (ms), when known: an undo puts that date back too. */
  changed?: number;
  after: Level;
}

export interface ChangeRecord {
  id: string;
  /** When it happened (ms). */
  at: number;
  language: string;
  cause: ChangeCause;
  words: WordChange[];
}

/** The level store the undo reads and writes. */
export interface LevelsHere {
  load(language: string): Promise<void>;
  level(language: string, word: string): Level;
  /** The word whose level the given word shows: its dictionary form. */
  levelWord(language: string, word: string): string;
  set(language: string, entries: { word: string; level: Level; changed?: number }[], options?: { exact?: boolean; dated?: boolean }): Promise<{ word: string; level: Level }[]>;
}

/** Each stored row's level now, for `after` of recordChange: the rows a change wrote, a form's own row set to none included. */
export function rowLevels(saved: readonly { word: string; level: Level }[]): (word: string) => Level {
  const now = new Map(saved.map(({ word, level }) => [word, level]));
  return (word) => now.get(word) ?? 0;
}

/** Told of each change as it is kept, with its words: the vocabulary keeps HiLight's own marks with the words (word-hows.ts). */
type ChangeKept = (language: string, cause: ChangeCause['kind'], words: readonly WordChange[]) => void;
const keptListeners = new Set<ChangeKept>();

/** Hear of each change recordChange keeps, before it is stored (it is heard even when storing it fails). */
export function onChangeKept(listener: ChangeKept): () => void {
  keptListeners.add(listener);
  return () => keptListeners.delete(listener);
}

/** Bumped on every change to the list, for the places that show it. */
export const changesVersion = signal(0);

interface ChangeSchema extends DBSchema {
  changes: { key: string; value: ChangeRecord };
}

let changeDb: Promise<IDBPDatabase<ChangeSchema>> | null = null;

function changes(): Promise<IDBPDatabase<ChangeSchema>> {
  changeDb ??= open<ChangeSchema>(
    'hilight-changes',
    1,
    (db) => {
      if (!db.objectStoreNames.contains('changes')) db.createObjectStore('changes', { keyPath: 'id' });
    },
    () => (changeDb = null),
    ['changes'],
  ).catch((error: unknown) => {
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) changeDb = null;
    throw error;
  });
  return changeDb;
}

let lastId = 0;
function newId(now: number): string {
  lastId = Math.max(lastId + 1, now);
  return String(lastId);
}

/** Whether a new change of this cause joins the record before it (pages turned in one book on one day are one line). */
function joins(record: ChangeRecord, language: string, cause: ChangeCause, now: number): boolean {
  return (
    record.language === language &&
    record.cause.kind === 'read-past' &&
    cause.kind === 'read-past' &&
    record.cause.book === cause.book &&
    isSameDay(record.at, now)
  );
}

/** Each word of a change: `before` is its level before it, with its date, `after` the level it was given. */
export const wordChanges = (before: readonly EarlierLevel[], after: (word: string) => Level): WordChange[] =>
  before.map(({ word, level, changed }) => ({ word, before: level, ...(level !== 0 && changed !== undefined && { changed }), after: after(word) }));

/**
 * Keep a change to many words. `before` is each word's level before it, with its date (what vocabulary.set returned), `after` the
 * level it was given. Words whose level did not change are left out; with none left, nothing is kept. Returns the
 * record's id (for a toast's Undo, which takes the record away), or null. Never rejects: the change itself is done.
 */
export async function recordChange(
  language: string,
  cause: ChangeCause,
  before: readonly EarlierLevel[],
  after: (word: string) => Level,
  now = Date.now(),
): Promise<string | null> {
  const words = wordChanges(before, after)
    // Of a word whose forms were joined, each form is kept: an undo gives every one of them its own level again.
    .filter((w) => cause.kind === 'forms' || w.before !== w.after);
  if (words.length === 0) return null;
  for (const listener of [...keptListeners]) {
    try {
      listener(language, cause.kind, words);
    } catch (error) {
      console.error('[hilight] could not keep who marked the words:', error);
    }
  }
  try {
    return await keepRecord(language, cause, words, now);
  } catch (error) {
    // Safari drops the database while the phone puts the page away: open it afresh and keep the change on that.
    if (isLostConnection(error)) {
      connectionLost();
      try {
        return await keepRecord(language, cause, words, now);
      } catch (again) {
        error = again;
      }
    }
    console.error('[hilight] could not keep the change for a later undo:', error);
    return null;
  }
}

/** Store the change, joined to the record before it where it belongs there, and drop records past 30 days; returns its id. */
async function keepRecord(language: string, cause: ChangeCause, words: WordChange[], now: number): Promise<string> {
  const db = await changes();
  const all = await db.getAll('changes');
  const tx = db.transaction('changes', 'readwrite');
  for (const old of all) if (now - old.at > KEEP_CHANGES_MS) queued(tx.store.delete(old.id));
  const latest = all.filter((r) => now - r.at <= KEEP_CHANGES_MS).sort((a, b) => b.at - a.at)[0];
  let record: ChangeRecord;
  if (latest && joins(latest, language, cause, now)) {
    // A word marked twice keeps the level (and date) it had before the first time.
    const byWord = new Map(latest.words.map((w) => [w.word, w]));
    for (const w of words) {
      const first = byWord.get(w.word) ?? w;
      byWord.set(w.word, { word: w.word, before: first.before, ...(first.changed !== undefined && { changed: first.changed }), after: w.after });
    }
    record = { ...latest, at: now, words: [...byWord.values()] };
  } else record = { id: newId(now), at: now, language, cause, words };
  await Promise.all([tx.store.put(record), tx.done]);
  changesVersion.value++;
  return record.id;
}

/** The changes of the last 30 days, newest first. */
export async function listChanges(now = Date.now()): Promise<ChangeRecord[]> {
  try {
    const all = await (await changes()).getAll('changes');
    return all.filter((r) => now - r.at <= KEEP_CHANGES_MS).sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

/** Take a change off the list (its one-shot Undo was used, or it was undone here). */
export async function forgetChange(id: string): Promise<void> {
  try {
    await (await changes()).delete('changes', id);
    changesVersion.value++;
  } catch {
    // Nothing kept, nothing to take away.
  }
}

/** Take words out of a change (their one-shot Undo was used); a change left with none goes. */
export async function dropWords(id: string | null, words: readonly string[]): Promise<void> {
  if (!id) return;
  try {
    const db = await changes();
    const record = await db.get('changes', id);
    if (!record) return;
    const gone = new Set(words);
    const left = record.words.filter((w) => !gone.has(w.word));
    if (left.length === 0) await db.delete('changes', id);
    else await db.put('changes', { ...record, words: left });
    changesVersion.value++;
  } catch {
    // Nothing kept, nothing to take away.
  }
}

export interface UndoPlan {
  /** Words that still have the level the change gave them: they go back, to their level and date before it. */
  back: { word: string; level: Level; changed?: number }[];
  /** Words the reader changed since: they stay as they are. */
  stay: number;
}

/** What an undo needs of a change. */
export type UndoableChange = Pick<ChangeRecord, 'language' | 'cause' | 'words'>;

/** What undoing a change would do now. */
export async function planUndo(change: UndoableChange, levels: LevelsHere): Promise<UndoPlan> {
  await levels.load(change.language);
  const back: UndoPlan['back'] = [];
  let stay = 0;
  for (const w of change.words) {
    if (levels.level(change.language, w.word) === w.after) back.push(w.changed !== undefined ? { word: w.word, level: w.before, changed: w.changed } : { word: w.word, level: w.before });
    else stay++;
  }
  return { back, stay };
}

/** Set back the words that still have the level a change gave them. Returns the rows that went back. */
export async function takeBackChange(change: UndoableChange, levels: LevelsHere): Promise<{ word: string }[]> {
  const { back } = await planUndo(change, levels);
  // Else the forms were joined again the next time the words are read.
  if (change.cause.kind === 'forms') leaveForms(change.language, [...new Set(back.map(({ word }) => levels.levelWord(change.language, word)))]);
  // On the very rows the change wrote (a form's own row too), each with its level and date before the change (putBack).
  return putBack(levels, change.language, back);
}

/** Undo a change: take it back, and off the list. Returns the rows that went back. */
export async function undoChange(record: ChangeRecord, levels: LevelsHere): Promise<{ word: string }[]> {
  const changed = await takeBackChange(record, levels);
  await forgetChange(record.id);
  return changed;
}
