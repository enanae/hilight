/** What a reader has saved, when the browser fails to read it: never shown, copied or removed as if it were not there. */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failReads } from './failing-store';

/** The app's modules, loaded fresh, as after a reload. */
async function fresh() {
  vi.resetModules();
  return {
    db: await import('../src/vocab/db'),
    shelf: await import('../src/app/shelf'),
    toasts: await import('../src/app/toasts'),
    backup: await import('../src/app/make-backup'),
    update: await import('../src/app/update-copy'),
    vocabulary: (await import('../src/vocab/vocabulary')).vocabulary,
    notes: (await import('../src/notes/notes')).notes,
  };
}
type App = Awaited<ReturnType<typeof fresh>>;

const book = (id: string) => ({ id, name: `${id}.epub`, title: id, author: '', language: 'es', sectionIndex: 0, scrollFraction: 0, file: new Blob([id]) });
const titles = (app: App) => app.shelf.shelf.value.map(({ title }) => title).sort();

async function withTwoBooks(): Promise<App> {
  const app = await fresh();
  await app.db.saveBook(book('Uno'));
  await app.db.saveBook(book('Dos'));
  app.shelf.refreshShelf();
  await vi.waitFor(() => expect(titles(app)).toEqual(['Dos', 'Uno']));
  return app;
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the books on the start page', () => {
  it('are read again when the first read fails', async () => {
    await withTwoBooks();
    const reloaded = await fresh();
    failReads({ store: 'books', method: 'get', times: 1 });
    reloaded.shelf.refreshShelf();
    await vi.waitFor(() => expect(titles(reloaded)).toEqual(['Dos', 'Uno']));
  });

  it('stay as they are shown when they cannot be read', async () => {
    const app = await withTwoBooks();
    failReads({ store: 'books', method: 'get' });
    app.shelf.refreshShelf();
    await vi.waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(titles(app)).toEqual(['Dos', 'Uno']);
  });

  it('are said to be unread on an empty start page, and are there after Try again', async () => {
    await withTwoBooks();
    localStorage.setItem('hilight-book-positions', '[]');
    const reloaded = await fresh();
    failReads({ store: 'books', method: 'get' });
    reloaded.shelf.refreshShelf();
    await vi.waitFor(() => expect(reloaded.toasts.toasts.value).toMatchObject([{ kind: 'error', message: reloaded.shelf.SHELF_NOT_READ }]));
    vi.restoreAllMocks();
    reloaded.toasts.toasts.value[0]!.retry!();
    await vi.waitFor(() => expect(titles(reloaded)).toEqual(['Dos', 'Uno']));
  });

  it('are not spoken of to a new reader', async () => {
    const app = await fresh();
    failReads({ store: 'books', method: 'get' });
    app.shelf.refreshShelf();
    await vi.waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(app.toasts.toasts.value).toEqual([]);
  });

  it('are not removed when the copy for Undo cannot be read', async () => {
    const app = await withTwoBooks();
    failReads({ store: 'books', method: 'get', keyStart: 'data:' });
    await app.shelf.removeFromShelf('Uno');
    expect(app.toasts.toasts.value).toContainEqual(expect.objectContaining({ kind: 'error', message: app.shelf.SHELF_BOOK_NOT_REMOVED }));
    vi.restoreAllMocks();
    expect(await app.db.shelfBookFile('Uno')).not.toBeNull();
    await vi.waitFor(() => expect(titles(app)).toEqual(['Dos', 'Uno']));
  });
});

describe('a backup file', () => {
  const saved = async () => {
    const app = await fresh();
    await app.vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    await app.notes.set('es', 'casa', 'a house');
    return fresh();
  };

  it.each(['words', 'notes', 'phrases'])('says that it is not whole when the %s cannot be read', async (store) => {
    const app = await saved();
    failReads({ store, method: 'getAll' });
    expect((await app.backup.makeBackup()).notWhole).toBe(true);
  });

  it('holds everything when only the first read fails', async () => {
    const app = await saved();
    failReads({ store: 'words', method: 'getAll', times: 1 });
    const backup = await app.backup.makeBackup();
    expect(backup.notWhole).toBeUndefined();
    expect(backup.words).toMatchObject([{ word: 'casa', level: 1 }]);
  });
});

describe('the copy kept before an update', () => {
  it('is made at the next start when the words cannot be read at this one', async () => {
    const before = await fresh();
    await before.vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    localStorage.setItem('hilight-version-seen', 'older');
    failReads({ store: 'words', method: 'getAll' });
    await before.update.keepCopyIfUpdated()?.catch(() => {});
    expect(await before.update.listUpdateCopies()).toEqual([]);
    vi.restoreAllMocks();

    const next = await fresh();
    await next.update.keepCopyIfUpdated();
    const [kept] = await next.update.listUpdateCopies();
    expect(kept!.backup.words).toHaveLength(1);
  });
});
