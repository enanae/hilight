/**
 * The saved phrases, kept apart from words (a word's status never follows
 * from a phrase's, nor the other way round). Built as the vocabulary is
 * (src/vocab/vocabulary.ts): each loaded language's phrases are in memory so
 * reads are synchronous, every change is written through to the database and
 * announced, and when the database cannot be read or written the session
 * goes on from memory and the problem is reported (src/storage.ts). Changes
 * that were not written go out with the next change to their language; a
 * language that could not be read is not written to until a read works, and
 * then the stored phrases and the session's changes are merged.
 */
import { signal } from '@preact/signals';
import { reportStorageProblem } from '../storage';
import { isStoredLevel } from '../types';
import { DatabaseBlockedError } from '../vocab/db';
import { deletePhrases, getAllPhrases, getPhrases, putPhrases, type SavedPhrase } from './db';

export type { SavedPhrase } from './db';

/** The id a phrase is saved under: its words' saved forms, in order. */
export function phraseId(words: readonly string[]): string {
  return words.join(' ');
}

function isTextOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

/** A well-formed phrase row, cleaned of anything else; null for anything else. */
export function cleanPhrase(value: unknown): SavedPhrase | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  const { language, text, words, level } = row;
  if (typeof language !== 'string' || typeof text !== 'string' || !isStoredLevel(level)) return null;
  if (!Array.isArray(words) || words.length < 2 || !words.every((w) => typeof w === 'string' && w !== '')) return null;
  const translation = row.translation ?? null;
  const sentence = row.sentence ?? null;
  const book = row.book ?? null;
  if (!isTextOrNull(translation) || !isTextOrNull(sentence) || !isTextOrNull(book)) return null;
  const saved = typeof row.saved === 'string' ? row.saved : new Date(0).toISOString();
  return { language, id: phraseId(words as string[]), text, words: words as string[], translation, sentence, book, level, saved };
}

export interface PhraseChange {
  language: string;
  ids: string[];
}

export interface PhraseStore {
  /** Read a language's saved phrases into memory. Idempotent; concurrent calls share one read. */
  load(language: string): Promise<void>;
  get(language: string, id: string): SavedPhrase | undefined;
  /** The saved phrases of a loaded language, newest first. */
  list(language: string): SavedPhrase[];
  /** Save a phrase, or replace the one with its id. Returns what it replaced (null if new). A change that cannot be stored is kept in memory and reported, not thrown. */
  put(row: SavedPhrase): Promise<SavedPhrase | null>;
  /** Forget a phrase. Returns what was removed, or null when it was not saved. */
  remove(language: string, id: string): Promise<SavedPhrase | null>;
  /** Store rows from a backup: a row replaces the stored phrase with its id, others stay. Skips malformed rows. Returns the number stored. */
  importRows(rows: unknown): Promise<number>;
  /** The rows of a loaded language, as a backup holds them. */
  exportRows(language: string): SavedPhrase[];
  subscribe(listener: (change: PhraseChange) => void): () => void;
}

export function createPhraseStore(): PhraseStore {
  const loaded = new Map<string, Map<string, SavedPhrase>>();
  const reading = new Map<string, Promise<Map<string, SavedPhrase>>>();
  /** Languages whose saved phrases could not be read: their map holds only this session's changes. */
  const unread = new Set<string>();
  /** Per language, changes not stored yet (null deletes the phrase). */
  const unsaved = new Map<string, Map<string, SavedPhrase | null>>();
  const listeners = new Set<(change: PhraseChange) => void>();

  const notify = (change: PhraseChange) => {
    for (const listener of [...listeners]) listener(change);
  };

  function phrasesOf(language: string): Promise<Map<string, SavedPhrase>> {
    const have = loaded.get(language);
    if (have && !unread.has(language)) return Promise.resolve(have);
    let pending = reading.get(language);
    if (!pending) {
      pending = read(language).finally(() => reading.delete(language));
      reading.set(language, pending);
    }
    return pending;
  }

  function apply(map: Map<string, SavedPhrase>, changes: Iterable<[string, SavedPhrase | null]>): void {
    for (const [id, row] of changes) {
      if (row === null) map.delete(id);
      else map.set(id, row);
    }
  }

  async function read(language: string): Promise<Map<string, SavedPhrase>> {
    const before = loaded.get(language);
    let rows: SavedPhrase[];
    try {
      rows = await getPhrases(language);
    } catch (error) {
      if (!unread.has(language)) console.error('[hilight] could not read saved phrases:', error);
      unread.add(language);
      reportStorageProblem(error instanceof DatabaseBlockedError ? 'blocked' : 'unavailable');
      const have = before ?? new Map<string, SavedPhrase>();
      loaded.set(language, have);
      return have;
    }
    const map = new Map<string, SavedPhrase>();
    for (const row of rows) {
      const clean = cleanPhrase(row);
      if (clean) map.set(clean.id, clean);
    }
    apply(map, unsaved.get(language) ?? []);
    loaded.set(language, map);
    if (unread.delete(language)) {
      await flush(language);
      notify({ language, ids: [...map.keys()] });
    }
    return map;
  }

  function remember(language: string, changes: [string, SavedPhrase | null][]): void {
    let pending = unsaved.get(language);
    if (!pending) unsaved.set(language, (pending = new Map()));
    for (const [id, row] of changes) pending.set(id, row);
  }

  async function flush(language: string): Promise<void> {
    const pending = unsaved.get(language);
    if (!pending || pending.size === 0 || unread.has(language)) return;
    const batch = [...pending];
    const rows = batch.flatMap(([, row]) => (row ? [row] : []));
    const forgotten = batch.filter(([, row]) => row === null).map(([id]) => id);
    try {
      await Promise.all([putPhrases(rows), deletePhrases(language, forgotten)]);
    } catch (error) {
      console.error('[hilight] could not save phrases:', error);
      reportStorageProblem('phrases-not-saved');
      return;
    }
    // A phrase changed again during the write is left for the next one.
    for (const [id, row] of batch) if (pending.get(id) === row) pending.delete(id);
  }

  async function change(language: string, changes: [string, SavedPhrase | null][]): Promise<void> {
    const map = await phrasesOf(language);
    apply(map, changes);
    remember(language, changes);
    await flush(language);
    notify({ language, ids: changes.map(([id]) => id) });
  }

  return {
    load: (language) => phrasesOf(language).then(() => undefined),

    get: (language, id) => loaded.get(language)?.get(id),

    list: (language) => [...(loaded.get(language)?.values() ?? [])].sort((a, b) => (a.saved < b.saved ? 1 : a.saved > b.saved ? -1 : 0)),

    async put(row) {
      const previous = (await phrasesOf(row.language)).get(row.id) ?? null;
      await change(row.language, [[row.id, row]]);
      return previous;
    },

    async remove(language, id) {
      const previous = (await phrasesOf(language)).get(id) ?? null;
      if (!previous) return null;
      await change(language, [[id, null]]);
      return previous;
    },

    async importRows(rows) {
      if (!Array.isArray(rows)) throw new Error('Expected an array of rows');
      const byLanguage = new Map<string, SavedPhrase[]>();
      for (const value of rows as unknown[]) {
        const row = cleanPhrase(value);
        if (!row) continue;
        const group = byLanguage.get(row.language);
        if (group) group.push(row);
        else byLanguage.set(row.language, [row]);
      }
      let stored = 0;
      for (const [language, group] of byLanguage) {
        await change(language, group.map((row) => [row.id, row]));
        stored += group.length;
      }
      return stored;
    },

    exportRows: (language) => [...(loaded.get(language)?.values() ?? [])],

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const phraseStore: PhraseStore = createPhraseStore();

/** Changes whenever saved phrases change; read it to re-render on changes. */
export const phrasesVersion = signal(0);
phraseStore.subscribe(() => phrasesVersion.value++);

/** Every phrase row stored under any language code, for a backup that keeps rows of codes the app does not list. */
export const storedPhrases = (): Promise<SavedPhrase[]> => getAllPhrases();
