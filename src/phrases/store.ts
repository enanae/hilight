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
import { onlyPointsToWords } from '../dictionary/meanings';
import { signal } from '@preact/signals';
import { onRetrySaving, saveFailed, reportStorageProblem, storedOnce } from '../storage';
import { betweenTabs } from '../other-tabs';
import { isStoredLevel } from '../types';
import { DatabaseBlockedError } from '../vocab/db';
import { deletePhrases, getAllPhrases, getPhrases, putPhrases, type PhraseDefinition, type PhraseVariant, type SavedPhrase } from './db';
import { cleanAside } from './aside';
import { apply, cleanNoteText, joinNotes } from '../notes/store';
import { isStillToStore, leaveNote, noteLeft, settleNoteLeft } from '../notes/note-left';
import { spellingKeyOf } from '../text/word-key';

export type { PhraseDefinition, PhraseVariant, SavedPhrase } from './db';

/** The id a phrase is saved under: its words' saved forms, in order. */
export function phraseId(words: readonly string[]): string {
  return words.join(' ');
}

/**
 * The phrase with its words' saved forms written as word keys write them (src/text/word-key.ts): "don’t worry" is
 * "don't worry", Arabic vowel marks are left out. The text as printed stays. The phrase itself when nothing changes.
 */
export function withKeyedWords(row: SavedPhrase): SavedPhrase {
  const key = (word: string) => spellingKeyOf(word, row.language);
  const words = row.words.map(key);
  const variants = row.variants?.map((v) => ({ ...v, words: v.words.map(key), forms: v.forms.map(key) }));
  const notSame = row.notSame && [...new Set(row.notSame.map(key))];
  if (JSON.stringify([words, variants ?? [], notSame ?? []]) === JSON.stringify([row.words, row.variants ?? [], row.notSame ?? []])) return row;
  const next: SavedPhrase = { ...row, id: phraseId(words), words };
  if (variants) next.variants = variants;
  if (notSame) next.notSame = notSame;
  return next;
}

function isTextOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

/** A well-formed phrase row, cleaned of anything else; null for anything else. */
export function cleanPhrase(value: unknown): SavedPhrase | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  const { language, text, words, level } = row;
  if (typeof language !== 'string' || typeof text !== 'string' || !(isStoredLevel(level) || level === 0)) return null;
  if (!Array.isArray(words) || words.length < 2 || !words.every((w) => typeof w === 'string' && w !== '')) return null;
  const translation = row.translation ?? null;
  const sentence = row.sentence ?? null;
  const book = row.book ?? null;
  if (!isTextOrNull(translation) || !isTextOrNull(sentence) || !isTextOrNull(book)) return null;
  const saved = typeof row.saved === 'string' ? row.saved : new Date(0).toISOString();
  const clean: SavedPhrase = { language, id: phraseId(words as string[]), text, words: words as string[], translation, sentence, book, level, saved };
  // Fields added later (a saved expression in another shape): absent from older rows and backups.
  const variants = Array.isArray(row.variants) ? row.variants.flatMap((v) => cleanVariant(v) ?? []) : [];
  if (variants.length > 0) clean.variants = variants;
  const notSame = Array.isArray(row.notSame) ? [...new Set(row.notSame.filter((k): k is string => typeof k === 'string' && k !== ''))] : [];
  if (notSame.length > 0) clean.notSame = notSame;
  const aside = cleanAside(row.aside, (words as string[]).length);
  if (aside) clean.aside = aside;
  const note = typeof row.note === 'string' ? cleanNoteText(row.note) : '';
  if (note) clean.note = note;
  const definition = cleanDefinition(row.definition);
  if (definition) clean.definition = definition;
  const made = row.formTranslation as Record<string, unknown> | undefined;
  if (made && typeof made === 'object' && typeof made.form === 'string' && typeof made.text === 'string' && made.form.trim() && made.text.trim()) {
    clean.formTranslation = { form: made.form, text: made.text };
  }
  return clean;
}

/** A well-formed definition (story PD1), cleaned; null for anything else, so an older backup's row keeps its translation only. */
function cleanDefinition(value: unknown): PhraseDefinition | null {
  if (typeof value !== 'object' || value === null) return null;
  const { text, from, head } = value as Record<string, unknown>;
  if (typeof text !== 'string' || !text.trim() || (from !== 'dictionary' && from !== 'yours')) return null;
  // "Used other than figuratively or idiomatically: see ir, a.", kept from the dictionary before 10 Dec, is no definition:
  // the phrase shows its translation instead, or is looked up again (fill-in.ts).
  if (from === 'dictionary' && onlyPointsToWords(text)) return null;
  const clean: PhraseDefinition = { text: text.trim(), from };
  if (from === 'dictionary' && typeof head === 'string' && head.trim()) clean.head = head.trim();
  return clean;
}

const isWordList = (value: unknown): value is string[] => Array.isArray(value) && value.every((w) => typeof w === 'string' && w !== '');

/** A well-formed variant, cleaned; null for anything else. */
function cleanVariant(value: unknown): PhraseVariant | null {
  if (typeof value !== 'object' || value === null) return null;
  const { text, words, forms, sentence, added } = value as Record<string, unknown>;
  if (typeof text !== 'string' || !isWordList(words) || !isWordList(forms) || forms.length < 2 || words.length !== forms.length) return null;
  return { text, words, forms, sentence: typeof sentence === 'string' ? sentence : null, added: typeof added === 'string' ? added : new Date(0).toISOString() };
}

export interface PhraseChange {
  language: string;
  ids: string[];
  /** What was saved under each id before the reader's change (undefined: nothing); absent when nothing the reader has changed. */
  before?: (SavedPhrase | undefined)[];
  /** Another tab of the app made the change. */
  elsewhere?: true;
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
  /** Put phrases as given, by id (null: none there), in one go: many at once, or an undo. */
  restore(language: string, rows: readonly [string, SavedPhrase | null][]): Promise<void>;
  /** Store rows from a backup: a row replaces the stored phrase with its id (its note joined to the stored one), others stay. Skips malformed rows. Returns the number of phrases that were not saved here before. */
  importRows(rows: unknown): Promise<number>;
  /** The rows of a loaded language, as a backup holds them. */
  exportRows(language: string): SavedPhrase[];
  /** Whether the language's stored phrases could not be read: what is in memory is then only this visit's changes. */
  couldNotRead(language: string): boolean;
  /** Whether a change to this phrase is not stored yet. */
  isWaiting(language: string, id: string): boolean;
  subscribe(listener: (change: PhraseChange) => void): () => void;
}

export function createPhraseStore(tabs?: string): PhraseStore {
  const loaded = new Map<string, Map<string, SavedPhrase>>();
  const reading = new Map<string, Promise<Map<string, SavedPhrase>>>();
  /** Languages whose saved phrases could not be read: their map holds only this session's changes. */
  const unread = new Set<string>();
  /** Per language, changes not stored yet (null deletes the phrase). */
  const unsaved = new Map<string, Map<string, SavedPhrase | null>>();
  const listeners = new Set<(change: PhraseChange) => void>();

  /** What another tab stored is shown here too; a phrase changed here and not stored yet stays as it is here. */
  const tellOtherTabs = betweenTabs(tabs, ({ language, rows }) => {
    const map = loaded.get(language);
    if (!map || unread.has(language)) return;
    const news = rows.flatMap(([id, row]): [string, SavedPhrase | null][] => {
      const clean = row === null ? null : cleanPhrase(row);
      const readable = row === null || clean !== null;
      return readable && !unsaved.get(language)?.has(id) ? [[id, clean]] : [];
    });
    if (news.length === 0) return;
    apply(map, news);
    notify({ language, ids: news.map(([id]) => id), elsewhere: true });
  });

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
    const wasUnread = unread.delete(language);
    const left = takeNoteLeft(language, map);
    if (wasUnread || left) {
      await flush(language);
      if (left && !isWaiting(language, left.id)) settleNoteLeft();
      if (wasUnread) notify({ language, ids: [...map.keys()] });
      if (left) notify({ language, ids: [left.id], before: [left] });
    }
    return map;
  }

  /** The note typed on a phrase as a page was left (note-left.ts), noted for the next write; one written or removed since stays as it is. Returns the phrase as it was before. */
  function takeNoteLeft(language: string, map: Map<string, SavedPhrase>): SavedPhrase | null {
    const left = noteLeft('phrase', language);
    if (!left) return null;
    const row = map.get(left.key);
    if (!row || !isStillToStore(left, row.note)) {
      settleNoteLeft();
      return null;
    }
    const changes: [string, SavedPhrase][] = [[row.id, withNote(row, left.text ?? '')]];
    apply(map, changes);
    remember(language, changes);
    return row;
  }

  const isWaiting = (language: string, id: string): boolean => unsaved.get(language)?.has(id) ?? false;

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
      saveFailed('phrases', error);
      return;
    }
    // A phrase changed again during the write is left for the next one.
    for (const [id, row] of batch) if (pending.get(id) === row) pending.delete(id);
    tellOtherTabs({ language, rows: batch });
    storedOnce();
  }

  async function change(language: string, changes: [string, SavedPhrase | null][]): Promise<void> {
    const map = await phrasesOf(language);
    const before = changes.map(([id]) => map.get(id));
    apply(map, changes);
    remember(language, changes);
    // Told before it is stored, as words are (vocabulary.ts, set): the level pressed shows at once.
    notify({ language, ids: changes.map(([id]) => id), before });
    await flush(language);
  }

  // Changes that waited for room are tried again (src/storage.ts), not only with the next change to their language.
  onRetrySaving(async () => {
    for (const language of unsaved.keys()) await flush(language);
    return [...unsaved].every(([language, waiting]) => waiting.size === 0 || unread.has(language));
  });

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

    async restore(language, rows) {
      if (rows.length > 0) await change(language, [...rows]);
    },

    async importRows(rows) {
      if (!Array.isArray(rows)) throw new Error('Expected an array of rows');
      const byLanguage = new Map<string, SavedPhrase[]>();
      for (const value of rows as unknown[]) {
        const clean = cleanPhrase(value);
        if (!clean) continue;
        // An older file may have "don’t worry": saved under the words' keys, as words are.
        const row = withKeyedWords(clean);
        const group = byLanguage.get(row.language);
        if (group) group.push(row);
        else byLanguage.set(row.language, [row]);
      }
      let newHere = 0;
      for (const [language, group] of byLanguage) {
        // A phrase already here keeps what it has (its level, definition, translation, sentence): the file only fills
        // in what it lacks, as phrases carry no date to say which is newer (B3: a restore replaced them whole). A note
        // on a phrase that has one here is joined to it: both texts are kept when they differ.
        const here = await phrasesOf(language);
        const merged = group.map((row): SavedPhrase => {
          const own = here.get(row.id);
          if (!own) return row;
          const filled = Object.fromEntries(Object.entries(own).filter(([, value]) => value !== null && value !== undefined));
          const note = own.note && row.note ? joinNotes(own.note, row.note) : (own.note ?? row.note);
          return { ...row, ...filled, ...(note ? { note } : {}) } as SavedPhrase;
        });
        newHere += group.filter((row) => !here.has(row.id)).length;
        await change(language, merged.map((row) => [row.id, row]));
      }
      return newHere;
    },

    exportRows: (language) => [...(loaded.get(language)?.values() ?? [])],

    couldNotRead: (language) => unread.has(language),

    isWaiting,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const phraseStore: PhraseStore = createPhraseStore('hilight-phrases');

/** Write a saved phrase's note; empty text removes it. Returns the note it replaced, or null (also when the phrase is not saved). */
export async function setPhraseNote(store: PhraseStore, language: string, id: string, text: string): Promise<string | null> {
  await store.load(language);
  const row = store.get(language, id);
  if (!row) return null;
  const previous = row.note ?? null;
  const note = cleanNoteText(text);
  if ((note || null) === previous) return previous;
  const left = leaveNote({ about: 'phrase', language, key: id, text: note || null, before: previous });
  await store.put(withNote(row, note));
  if (left && !store.isWaiting(language, id)) settleNoteLeft(left);
  return previous;
}

/** The phrase with this note; without one when it is empty. */
function withNote({ note: _, ...row }: SavedPhrase, note: string): SavedPhrase {
  return note ? { ...row, note } : row;
}

/** Changes whenever saved phrases change; read it to re-render on changes. */
export const phrasesVersion = signal(0);
phraseStore.subscribe(() => phrasesVersion.value++);

/** Every phrase row stored under any language code, for a backup that keeps rows of codes the app does not list. */
export const storedPhrases = (): Promise<SavedPhrase[]> => getAllPhrases();
