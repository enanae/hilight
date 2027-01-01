/**
 * The reader's notes on words, built as the saved phrases are
 * (src/phrases/store.ts): each loaded language's notes are in memory so reads
 * are synchronous, every change is written through to the database
 * (`hilight-notes`, db.ts) and announced, and when the database cannot be read
 * or written the session goes on from memory and the problem is reported once
 * (src/storage.ts, `notes-not-saved`). Changes that were not written go out
 * with the next change to their language.
 *
 * A note belongs to a word's dictionary form, as a level does
 * (src/vocab/vocabulary.ts): written on "mostraba" it is kept under "mostrar"
 * and shows on "mostró". When the dictionary form of a word that holds a note
 * becomes known or changes, the note moves to the new form (consolidate); a
 * note that meets another note there is joined to it, never dropped. A note
 * changes no level, and a word needs no level to have one.
 */
import { signal } from '@preact/signals';
import { onRetrySaving, saveFailed, reportStorageProblem, storedOnce } from '../storage';
import { betweenTabs } from '../other-tabs';
import { DatabaseBlockedError } from '../vocab/db';
import { deleteNotes, getAllNotes, getNotes, putNotes, type NoteRow } from './db';
import { isStillToStore, leaveNote, noteLeft, settleNoteLeft } from './note-left';
import { spellingKeyOf } from '../text/word-key';

export type { NoteRow } from './db';

/** The longest note kept; a longer text is cut here. */
export const NOTE_MAX = 2000;

/** A note's text as stored: trimmed at its ends and cut at NOTE_MAX characters. Empty means no note. */
export function cleanNoteText(text: string): string {
  return text.trim().slice(0, NOTE_MAX);
}

/**
 * Two notes on one word, as one: the same text (or one inside the other) is
 * kept once, else the two follow each other on separate lines, the first
 * given first.
 */
export function joinNotes(first: string, second: string): string {
  const a = first.trim();
  const b = second.trim();
  if (!a) return b;
  if (!b || a === b || a.includes(b)) return a;
  if (b.includes(a)) return b;
  return `${a}\n${b}`;
}

/** A well-formed note row, cleaned; null for anything else. */
export function cleanNote(value: unknown): NoteRow | null {
  if (typeof value !== 'object' || value === null) return null;
  const { language, word, text, updated } = value as Record<string, unknown>;
  if (typeof language !== 'string' || language === '' || typeof word !== 'string' || word === '' || typeof text !== 'string') return null;
  const clean = cleanNoteText(text);
  if (!clean) return null;
  return { language, word, text: clean, updated: typeof updated === 'string' ? updated : new Date(0).toISOString() };
}

/** What a note follows: the word whose dictionary form holds it, and when forms change. */
export interface NoteForms {
  /** The word a note on this word is kept under: its dictionary form where one is known, else the word. */
  keyOf(language: string, word: string): string;
  /** Read the language's known forms. Never rejects. */
  load?(language: string): Promise<void>;
  /** Hear of words whose dictionary form became known or changed; `all` when any word's may have. */
  subscribe?(listener: (language: string, words: string[], all?: boolean) => void): () => void;
}

export interface NoteChange {
  language: string;
  words: string[];
  /** The text of each word's note before the reader's change (undefined: none); absent when notes only moved to a dictionary form. */
  before?: (string | undefined)[];
  /** Another tab of the app made the change. */
  elsewhere?: true;
}

export interface NoteStore {
  /** Read a language's notes into memory. Idempotent; concurrent calls share one read. */
  load(language: string): Promise<void>;
  /** The note shown on a word (any form of it); null when there is none or the language is not loaded. */
  get(language: string, word: string): string | null;
  /** The word a note on this word is kept under. */
  keyOf(language: string, word: string): string;
  /** Write the note of a word (kept under its dictionary form); empty text removes it. Returns the text it replaced, or null. */
  set(language: string, word: string, text: string): Promise<string | null>;
  /** The notes of a loaded language, by the word they are kept under. */
  list(language: string): NoteRow[];
  /** Move a note from one word to another (a correction gave the word another dictionary form), joining it to a note there. */
  move(language: string, from: string, to: string): Promise<void>;
  /** Put notes back as they were, by the word they are kept under (null: none there): an undo. */
  restore(language: string, rows: readonly [string, NoteRow | null][]): Promise<void>;
  /** Notes from a backup, merged (each word under its key's spelling, see src/text/word-key.ts): a note on a word that has one is joined to it (both texts kept when they differ). Skips malformed rows. Returns the number taken. */
  importRows(rows: unknown): Promise<number>;
  /** The rows of a loaded language, as a backup holds them. */
  exportRows(language: string): NoteRow[];
  /** Whether the language's stored notes could not be read: what is in memory is then only this visit's changes. */
  couldNotRead(language: string): boolean;
  subscribe(listener: (change: NoteChange) => void): () => void;
}

/** Write changed rows into what is in memory (null takes a row away). */
export function apply<Row>(map: Map<string, Row>, changes: Iterable<[string, Row | null]>): void {
  for (const [key, row] of changes) {
    if (row === null) map.delete(key);
    else map.set(key, row);
  }
}

export function createNoteStore(forms: NoteForms = { keyOf: (_language, word) => word }, tabs?: string): NoteStore {
  const loaded = new Map<string, Map<string, NoteRow>>();
  const reading = new Map<string, Promise<Map<string, NoteRow>>>();
  /** Languages whose notes could not be read: their map holds only this session's changes. */
  const unread = new Set<string>();
  /** Per language, changes not stored yet (null deletes the note). */
  const unsaved = new Map<string, Map<string, NoteRow | null>>();
  const listeners = new Set<(change: NoteChange) => void>();

  /** What another tab stored is shown here too; a word changed here and not stored yet stays as it is here. */
  const tellOtherTabs = betweenTabs(tabs, ({ language, rows }) => {
    const map = loaded.get(language);
    if (!map || unread.has(language)) return;
    const news = rows.flatMap(([word, row]): [string, NoteRow | null][] => {
      const clean = row === null ? null : cleanNote(row);
      const readable = row === null || clean !== null;
      return readable && !unsaved.get(language)?.has(word) ? [[word, clean]] : [];
    });
    if (news.length === 0) return;
    apply(map, news);
    notify({ language, words: news.map(([word]) => word), elsewhere: true });
  });

  const notify = (change: NoteChange) => {
    for (const listener of [...listeners]) listener(change);
  };

  function notesOf(language: string): Promise<Map<string, NoteRow>> {
    const have = loaded.get(language);
    if (have && !unread.has(language)) return Promise.resolve(have);
    let pending = reading.get(language);
    if (!pending) {
      pending = read(language).finally(() => reading.delete(language));
      reading.set(language, pending);
    }
    return pending;
  }

  async function read(language: string): Promise<Map<string, NoteRow>> {
    const before = loaded.get(language);
    let rows: NoteRow[];
    try {
      [rows] = await Promise.all([getNotes(language), forms.load?.(language)]);
    } catch (error) {
      if (!unread.has(language)) console.error('[hilight] could not read notes:', error);
      unread.add(language);
      reportStorageProblem(error instanceof DatabaseBlockedError ? 'blocked' : 'unavailable');
      const have = before ?? new Map<string, NoteRow>();
      loaded.set(language, have);
      return have;
    }
    const map = new Map<string, NoteRow>();
    for (const row of rows) {
      const clean = cleanNote(row);
      if (clean) map.set(clean.word, clean);
    }
    apply(map, unsaved.get(language) ?? []);
    loaded.set(language, map);
    const wasUnread = unread.delete(language);
    // Notes on words whose dictionary form became known since they were written.
    const moved = consolidate(language, map, [...map.keys()]);
    const left = takeNoteLeft(language, map);
    if (wasUnread || moved.length > 0 || left) {
      await flush(language);
      if (left && !isWaiting(language, left.word)) settleNoteLeft();
      if (wasUnread || moved.length > 0) notify({ language, words: wasUnread ? [...map.keys()] : moved });
      if (left) notify({ language, words: [left.word], before: [left.before] });
    }
    return map;
  }

  /** The note typed as a page was left (note-left.ts), noted for the next write; one written or removed since stays as it is. Returns its word, and the text there before. */
  function takeNoteLeft(language: string, map: Map<string, NoteRow>): { word: string; before: string | undefined } | null {
    const left = noteLeft('word', language);
    if (!left) return null;
    // Its dictionary form may have become known meanwhile.
    const word = keyOf(language, left.key);
    if (!isStillToStore(left, map.get(word)?.text)) {
      settleNoteLeft();
      return null;
    }
    const before = map.get(word)?.text;
    const changes = [writing(language, word, left.text ?? '')];
    apply(map, changes);
    remember(language, changes);
    return { word, before };
  }

  const isWaiting = (language: string, word: string): boolean => unsaved.get(language)?.has(word) ?? false;

  const writing = (language: string, word: string, text: string): [string, NoteRow | null] => [word, text ? { language, word, text, updated: new Date().toISOString() } : null];

  function remember(language: string, changes: [string, NoteRow | null][]): void {
    let pending = unsaved.get(language);
    if (!pending) unsaved.set(language, (pending = new Map()));
    for (const [word, row] of changes) pending.set(word, row);
  }

  async function flush(language: string): Promise<void> {
    const pending = unsaved.get(language);
    if (!pending || pending.size === 0 || unread.has(language)) return;
    const batch = [...pending];
    const rows = batch.flatMap(([, row]) => (row ? [row] : []));
    const removed = batch.filter(([, row]) => row === null).map(([word]) => word);
    try {
      await Promise.all([putNotes(rows), deleteNotes(language, removed)]);
    } catch (error) {
      console.error('[hilight] could not save notes:', error);
      saveFailed('notes', error);
      return;
    }
    // A note changed again during the write is left for the next one.
    for (const [word, row] of batch) if (pending.get(word) === row) pending.delete(word);
    tellOtherTabs({ language, rows: batch });
    storedOnce();
  }

  /** The changes that move the note at `from` to `to`, joined to a note there; none when there is nothing to move. */
  function moving(map: Map<string, NoteRow>, language: string, from: string, to: string): [string, NoteRow | null][] {
    const note = map.get(from);
    if (!note || from === to) return [];
    const there = map.get(to);
    const text = there ? joinNotes(there.text, note.text) : note.text;
    const updated = there && there.updated > note.updated ? there.updated : note.updated;
    return [
      [from, null],
      [to, { language, word: to, text, updated }],
    ];
  }

  /** Move the notes of the given words whose dictionary form is another word to that form, in memory, noted for the next write. Returns the words touched. */
  function consolidate(language: string, map: Map<string, NoteRow>, candidates: Iterable<string>): string[] {
    const touched: string[] = [];
    for (const word of candidates) {
      if (!map.has(word)) continue;
      const key = forms.keyOf(language, word);
      const changes = moving(map, language, word, key);
      if (changes.length === 0) continue;
      apply(map, changes);
      remember(language, changes);
      touched.push(word, key);
    }
    return touched;
  }

  async function change(language: string, changes: [string, NoteRow | null][]): Promise<void> {
    const map = await notesOf(language);
    const before = changes.map(([word]) => map.get(word)?.text);
    apply(map, changes);
    remember(language, changes);
    // Told before it is stored, as words are (vocabulary.ts, set): what the reader wrote shows at once.
    notify({ language, words: changes.map(([word]) => word), before });
    await flush(language);
  }

  forms.subscribe?.((language, words, all) => {
    const map = loaded.get(language);
    if (!map || unread.has(language) || reading.has(language)) return;
    const touched = consolidate(language, map, all ? [...map.keys()] : words);
    if (touched.length === 0) return;
    void flush(language).then(() => notify({ language, words: touched }));
  });

  const keyOf = (language: string, word: string) => forms.keyOf(language, word);

  // Changes that waited for room are tried again (src/storage.ts), not only with the next change to their language.
  onRetrySaving(async () => {
    for (const language of unsaved.keys()) await flush(language);
    return [...unsaved].every(([language, waiting]) => waiting.size === 0 || unread.has(language));
  });

  return {
    load: (language) => notesOf(language).then(() => undefined),

    get(language, word) {
      const map = loaded.get(language);
      if (!map) return null;
      // A note kept under the word itself shows too, until it has moved to the word's dictionary form.
      return map.get(keyOf(language, word))?.text ?? map.get(word)?.text ?? null;
    },

    keyOf,

    async set(language, word, text) {
      const map = await notesOf(language);
      const key = keyOf(language, word);
      const previous = map.get(key)?.text ?? null;
      const clean = cleanNoteText(text);
      const changes: [string, NoteRow | null][] = [writing(language, key, clean)];
      // A note still kept under the printed word is taken into the one written now (it was shown with it).
      if (key !== word && map.has(word)) changes.push([word, null]);
      if (previous === (clean || null) && changes.length === 1) return previous;
      const left = leaveNote({ about: 'word', language, key, text: clean || null, before: previous });
      await change(language, changes);
      if (left && !isWaiting(language, key)) settleNoteLeft(left);
      return previous;
    },

    list: (language) => [...(loaded.get(language)?.values() ?? [])],

    async move(language, from, to) {
      const map = await notesOf(language);
      const changes = moving(map, language, from, keyOf(language, to));
      if (changes.length > 0) await change(language, changes);
    },

    async restore(language, rows) {
      if (rows.length > 0) await change(language, [...rows]);
    },

    async importRows(rows) {
      if (!Array.isArray(rows)) throw new Error('Expected an array of rows');
      const byLanguage = new Map<string, NoteRow[]>();
      for (const value of rows as unknown[]) {
        const row = cleanNote(value);
        if (!row) continue;
        const group = byLanguage.get(row.language);
        if (group) group.push(row);
        else byLanguage.set(row.language, [row]);
      }
      let taken = 0;
      for (const [language, group] of byLanguage) {
        const map = await notesOf(language);
        const changes = new Map<string, NoteRow>();
        for (const row of group) {
          const key = keyOf(language, spellingKeyOf(row.word, language));
          const there = changes.get(key) ?? map.get(key);
          const text = there ? joinNotes(there.text, row.text) : row.text;
          if (there?.text === text) continue;
          changes.set(key, { language, word: key, text, updated: there && there.updated > row.updated ? there.updated : row.updated });
          taken++;
        }
        if (changes.size > 0) await change(language, [...changes]);
      }
      return taken;
    },

    exportRows: (language) => [...(loaded.get(language)?.values() ?? [])],

    couldNotRead: (language) => unread.has(language),

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Every note stored under any language code, for a backup that keeps rows of codes the app does not list. */
export const storedNotes = (): Promise<NoteRow[]> => getAllNotes();

/** Changes whenever notes change; read it to re-render on changes. */
export const notesVersion = signal(0);
