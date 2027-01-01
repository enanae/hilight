// A backup made for moving to the Home Screen app holds the books on the shelf with their bytes; restoring it puts them on that shelf.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { describeBackup, describeRestore, makeBackup, restoreBackup, restoreBackupFile } from '../src/app/backup';
import { language, toasts } from '../src/app/state';
import { cleanBackupBooks, fromBase64, toBase64 } from '../src/app/backup-books';
import { shelf } from '../src/app/shelf';
import { closeDatabases, loadBook, saveBook, shelfBookFile, shelfBooks, SHELF_MAX } from '../src/vocab/db';

const entry = (id: string) => ({ id, name: `${id}.epub`, title: `Title ${id}`, author: 'Someone', language: 'es', sectionIndex: 2, scrollFraction: 0.5, sectionCount: 9 });
const text = async (id: string) => (await shelfBookFile(id))?.text();
const isLanguage = (code: unknown) => code === 'es';

/** A fresh device: no books, nothing stored. */
async function freshDevice(): Promise<void> {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
  shelf.value = [];
}

/** A backup with books as it comes out of the file. */
async function movingFile(): Promise<unknown> {
  return JSON.parse(JSON.stringify(await makeBackup({ withBooks: true })));
}

beforeEach(freshDevice);

describe('base64', () => {
  it('round trip, also for bytes beyond one slice', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => (i * 7) % 256);
    expect(fromBase64(toBase64(bytes))).toEqual(bytes);
  });

  it('text that is not base64 gives null', () => {
    expect(fromBase64('not base64!')).toBeNull();
  });
});

describe('a backup with books', () => {
  it('holds every shelf book with its place and bytes; the everyday backup holds none', async () => {
    await saveBook({ ...entry('b'), file: new Blob(['epub b']) });
    await saveBook({ ...entry('a'), file: new Blob(['epub a']) });
    expect((await makeBackup()).books).toBeUndefined();
    const backup = await makeBackup({ withBooks: true });
    expect(backup.books?.map((b) => b.id)).toEqual(['a', 'b']);
    expect(backup.books?.[0]).toMatchObject({ title: 'Title a', sectionIndex: 2, scrollFraction: 0.5, sectionCount: 9 });
    expect(describeBackup(backup, 'f.json')).toBe('f.json holds 0 words, 0 phrases, 0 notes and 2 books.');
  });

  it('restored on an empty device, puts the books on the shelf in the same order, readable, without opening one', async () => {
    await saveBook({ ...entry('b'), file: new Blob(['epub b']) });
    await saveBook({ ...entry('a'), file: new Blob(['epub a']) });
    const file = await movingFile();
    await freshDevice();

    const summary = await restoreBackup(file);
    expect(summary.books).toBe(2);
    expect(describeRestore(summary)).toContain('2 books');
    expect((await shelfBooks()).map((b) => b.id)).toEqual(['a', 'b']);
    expect(await text('a')).toBe('epub a');
    expect(await text('b')).toBe('epub b');
    expect(await loadBook()).toBeNull();
    await expect.poll(() => shelf.value.length).toBe(2);
  });

  it('keeps the books already on the shelf, their own copy winning, and stops at the shelf’s limit', async () => {
    for (const id of ['a', 'b', 'c']) await saveBook({ ...entry(id), file: new Blob([`old ${id}`]) });
    const file = await movingFile();
    await freshDevice();
    for (let i = 0; i < SHELF_MAX - 1; i++) await saveBook({ ...entry(`here${i}`), file: new Blob(['here']) });
    await saveBook({ ...entry('a'), file: new Blob(['mine a']) });

    const summary = await restoreBackup(file);
    expect(summary.books).toBe(0);
    expect(await text('a')).toBe('mine a');
    expect((await shelfBooks()).length).toBe(SHELF_MAX);
  });

  it('from a file of 13 books, puts back 6, names the other 7 and why, and keeps their places (R22 mats-3)', async () => {
    const file = (await movingFile()) as { books?: unknown[] };
    file.books = Array.from({ length: 13 }, (_, i) => ({ ...entry(`b${i}`), sectionIndex: i, openedAt: 1000 - i, data: toBase64(new TextEncoder().encode(`epub ${i}`)) }));

    const summary = await restoreBackup(file);
    expect(summary.books).toBe(SHELF_MAX);
    expect((await shelfBooks()).map((b) => b.id)).toEqual(['b0', 'b1', 'b2', 'b3', 'b4', 'b5']);
    expect(summary.booksLeft).toEqual(['Title b6', 'Title b7', 'Title b8', 'Title b9', 'Title b10', 'Title b11', 'Title b12']);
    expect(describeRestore(summary)).toContain(
      '7 books were not restored (“Title b6”, “Title b7”, “Title b8” and 4 more), because HiLight keeps only 6 books on a device. Your words and your place in them are kept. To read them, open their files again.',
    );
    const { rememberedPosition } = await import('../src/app/state');
    expect(rememberedPosition('b12')).toEqual({ sectionIndex: 12, scrollFraction: 0.5 });
  });

  it('drops malformed books and books in a language HiLight does not have', () => {
    const good = { ...entry('a'), openedAt: 1, data: toBase64(new Uint8Array([1])) };
    expect(cleanBackupBooks([good, { ...good, language: 'xx' }, { ...good, data: '' }, { ...good, scrollFraction: 2 }, null, 'a'], isLanguage)).toEqual([good]);
    expect(cleanBackupBooks(undefined, isLanguage)).toEqual([]);
  });

  it('keeps how far through each book the reader was, and the text of the page there, so the start page says the same after a restore (R21: 55% then 47%)', () => {
    const good = { ...entry('a'), openedAt: 1, data: toBase64(new Uint8Array([1])), progress: 0.5, story: 0.47, pageText: 'Era una vez' };
    expect(cleanBackupBooks([good], isLanguage)).toEqual([good]);
    expect(cleanBackupBooks([{ ...good, story: 2, progress: 'x' }], isLanguage)[0]).not.toHaveProperty('story');
  });
});

describe('restoring a file where no book is open', () => {
  const fileFor = (lang: string) => new File([JSON.stringify({ app: 'hilight', backup: 1, created: '', words: [], phrases: [], settings: { language: lang } })], 'b.json');

  it('switches to the file’s language at once and asks for no reload', async () => {
    language.value = 'en';
    toasts.value = [];
    const switchLanguage = vi.fn(async () => {});
    await restoreBackupFile(fileFor('es'), switchLanguage);
    expect(switchLanguage).toHaveBeenCalledWith('es');
    expect(toasts.value.at(-1)?.message).toBe('Settings changed to match the backup: book language.');
  });

  it('without a way to switch, asks for a reload as before', async () => {
    language.value = 'en';
    toasts.value = [];
    await restoreBackupFile(fileFor('es'));
    expect(toasts.value.at(-1)?.message).toBe('Settings changed to match the backup: book language. Reload the page to apply settings.');
  });
});
