/**
 * The safe start screen in index.html (docs/keeping-words-safe.md, threat 1): when HiLight cannot start, it shows,
 * and its "Save my words to a file" makes a file that today's restore reads back with the words, phrases, notes,
 * place and settings. The script is run as the browser runs it, with none of the app's code.
 */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const source = /<script id="safe-start">([\s\S]*?)<\/script>/.exec(readFileSync('index.html', 'utf8'))?.[1];

/** Run the script as the page does; returns the file "Save my words to a file" makes, once asked for. */
function runScript() {
  expect(source).toBeDefined();
  const files: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    files.push(blob as Blob);
    return 'blob:saved';
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  new Function(source!)();
  return files;
}

const screen = () => document.querySelector('#safe-start-screen');
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('#safe-start-screen button')].find((b) => b.textContent === label)!;

/** A browser profile with nothing in it, and today's modules loaded fresh against it. */
async function freshApp() {
  vi.resetModules();
  return {
    backup: await import('../src/app/backup'),
    state: await import('../src/app/state'),
    vocabulary: (await import('../src/vocab/vocabulary')).vocabulary,
    phrases: (await import('../src/phrases/store')).phraseStore,
    notes: (await import('../src/notes/notes')).notes,
  };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  delete window.__hilightStarted;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the safe start screen', () => {
  it('shows when the app has not started in time, and goes once it does', () => {
    runScript();
    vi.advanceTimersByTime(24_000);
    expect(screen()).toBeNull();
    vi.advanceTimersByTime(1_000);
    expect(screen()?.textContent).toContain('HiLight could not start');
    expect(screen()?.textContent).toContain('Your words, phrases and places in books are still saved on this device.');
    window.__hilightStarted!();
    expect(screen()).toBeNull();
  });

  it('shows soon after an error in the app before it started, and not after it started', () => {
    runScript();
    window.dispatchEvent(new ErrorEvent('error', { message: 'boom' }));
    vi.advanceTimersByTime(3_000);
    expect(screen()).not.toBeNull();

    document.body.innerHTML = '<div id="app"></div>';
    runScript();
    window.__hilightStarted!();
    window.dispatchEvent(new ErrorEvent('error', { message: 'later' }));
    vi.advanceTimersByTime(30_000);
    expect(screen()).toBeNull();
  });

  it('takes no notice of a picture that did not load', () => {
    runScript();
    const picture = document.createElement('img');
    document.body.append(picture);
    picture.dispatchEvent(new Event('error'));
    vi.advanceTimersByTime(3_000);
    expect(screen()).toBeNull();
  });

  it('saves the words to a file that restores them into an empty browser', async () => {
    const before = await freshApp();
    await before.vocabulary.set('es', [
      { word: 'casa', level: 1 },
      { word: 'perro', level: 3 },
    ]);
    await before.vocabulary.set('fr', [{ word: 'chat', level: 2 }]);
    await before.phrases.put({
      language: 'es', id: 'no mostraba señales', text: 'no mostraba señales', words: ['no', 'mostraba', 'señales'],
      translation: 'showed no signs', sentence: 'No mostraba señales.', book: 'Libro', level: 1, saved: '2026-12-01T10:00:00.000Z',
    } as never);
    await before.notes.set('es', 'casa', 'a house, also home');
    localStorage.setItem('hilight-theme', 'sepia');
    localStorage.setItem('hilight-book-positions', JSON.stringify([{ book: 'Libro\nAutora', sectionIndex: 2, scrollFraction: 0.5 }]));

    const files = runScript();
    vi.advanceTimersByTime(25_000);
    button('Save my words to a file').click();
    await vi.waitFor(() => expect(files).toHaveLength(1));
    expect(screen()?.textContent).toContain('holds 3 words');
    const saved = JSON.parse(await files[0]!.text()) as unknown;

    globalThis.indexedDB = new IDBFactory();
    localStorage.clear();
    const after = await freshApp();
    await after.backup.restoreBackup(saved);
    await after.vocabulary.load('es');
    expect(Object.fromEntries(after.vocabulary.saved('es').map((w) => [w.word, w.level]))).toEqual({ casa: 1, perro: 3 });
    await after.vocabulary.load('fr');
    expect(after.vocabulary.saved('fr').map((w) => w.word)).toEqual(['chat']);
    await after.phrases.load('es');
    expect(after.phrases.get('es', 'no mostraba señales')).toMatchObject({ translation: 'showed no signs' });
    await after.notes.load('es');
    expect(after.notes.get('es', 'casa')).toBe('a house, also home');
    expect(after.state.rememberedPosition('Libro\nAutora')).toMatchObject({ sectionIndex: 2, scrollFraction: 0.5 });
    expect(localStorage.getItem('hilight-theme')).toBe('sepia');
  });

  it('makes no database that was not there', async () => {
    const files = runScript();
    vi.advanceTimersByTime(25_000);
    button('Save my words to a file').click();
    await vi.waitFor(() => expect(files).toHaveLength(1));
    expect(JSON.parse(await files[0]!.text())).toMatchObject({ app: 'hilight', backup: 1, words: [], phrases: [], notes: [] });
    expect((await indexedDB.databases()).map((d) => d.name)).toEqual([]);
  });
});
