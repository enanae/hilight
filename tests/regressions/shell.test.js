/**
 * Regressions in the app shell: the dictionary provider is saved under the
 * language it was chosen for, focus mode and a failed open keep the
 * reference file, an epub file name in capitals opens, and the help lists
 * every shortcut.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

vi.mock('../../src/epub-reader.js', () => ({
  loadEpub: vi.fn(async () => ({ book: {}, rendition: {} })),
  nextPage: vi.fn(),
  prevPage: vi.fn(),
  getToc: vi.fn(async () => []),
  goToHref: vi.fn(),
  getIframeDocument: vi.fn(() => null),
  destroyEpub: vi.fn(),
  setLanguage: vi.fn(async () => {}),
}));

vi.mock('../../src/vocab-store.js', () => ({
  getStats: vi.fn(async () => ({ learning: 0, known: 0, total: 0 })),
  exportVocab: vi.fn(async () => []),
  importVocab: vi.fn(async () => {}),
}));

vi.mock('../../src/dictionary.js', () => ({
  saveDictSettings: vi.fn(),
  loadDictSettings: vi.fn(() => ({})),
  hasDictionary: vi.fn(() => true),
  getActiveProviderId: vi.fn((lang) => (lang === 'en' ? 'free-dict' : 'wiktionary')),
  getProviderChoices: vi.fn(() => [
    { id: 'wiktionary', name: 'Wiktionary', description: 'All languages' },
    { id: 'free-dict', name: 'Free Dictionary', description: 'English' },
  ]),
}));

vi.mock('../../src/highlighter.js', () => ({
  isPopupActive: vi.fn(() => false),
  dismissPopup: vi.fn(),
  markPageKnown: vi.fn(async () => {}),
  followLevelChanges: vi.fn(),
  setWordLevel: vi.fn(async () => {}),
  showWordDefinition: vi.fn(),
}));

vi.mock('../../src/vocab-browser.js', () => ({
  togglePanel: vi.fn(),
  closePanel: vi.fn(),
  resetBookState: vi.fn(),
  isOpen: vi.fn(() => false),
}));

vi.mock('../../src/reference-reader.js', () => ({
  loadReference: vi.fn(async () => {}),
  destroyReference: vi.fn(),
}));

vi.mock('../../src/style.css', () => ({}));

import { saveDictSettings } from '../../src/dictionary.js';
import { loadEpub } from '../../src/epub-reader.js';
import { destroyReference, loadReference } from '../../src/reference-reader.js';
import { state } from '../../src/app-state.js';

beforeAll(async () => {
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  await import('../../src/main.js');
});

beforeEach(() => {
  vi.clearAllMocks();
  document.getElementById('app').classList.remove('focus-mode');
  document.getElementById('settings-modal').classList.remove('open');
});

const flush = () => new Promise(r => setTimeout(r, 0));

describe('dictionary settings', () => {
  it('saves the provider shown for the language chosen in the same dialog', async () => {
    state.currentLanguage = 'en';
    document.getElementById('btn-settings').click();
    expect(document.getElementById('dict-provider').value).toBe('free-dict');

    const bookLang = document.getElementById('settings-book-lang');
    bookLang.value = 'es';
    bookLang.dispatchEvent(new Event('change'));
    await flush();

    expect(document.getElementById('dict-provider').value).toBe('wiktionary');
    document.getElementById('btn-save-dict').click();
    await flush();
    expect(saveDictSettings).toHaveBeenCalledWith({ es: { provider: 'wiktionary' } });
  });
});

describe('focus mode', () => {
  it('keeps the loaded reference file', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    expect(document.getElementById('app').classList.contains('focus-mode')).toBe(true);
    expect(destroyReference).not.toHaveBeenCalled();
  });
});

describe('opening a book', () => {
  it('opens a file whose name ends in .EPUB', async () => {
    const input = document.getElementById('file-input');
    const file = new File(['x'], 'BOOK.EPUB', { type: 'application/epub+zip' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await flush();
    expect(loadEpub).toHaveBeenCalled();
  });

  it('keeps the loaded reference file when the book fails to open', async () => {
    loadEpub.mockRejectedValueOnce(new Error('openFailed'));
    const input = document.getElementById('file-input');
    const file = new File(['x'], 'broken.epub', { type: 'application/epub+zip' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await flush();
    expect(destroyReference).not.toHaveBeenCalled();
  });
});

describe('reference drop zone', () => {
  it('opens a dropped file after the reference pane was closed', async () => {
    document.getElementById('btn-ref-close').click();
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [new File(['x'], 'other.epub')] } });
    document.getElementById('ref-drop-zone').dispatchEvent(drop);
    await flush();
    expect(loadReference).toHaveBeenCalled();
  });
});

describe('help', () => {
  it('lists the review-mode arrow keys that the key handler accepts', () => {
    const help = document.getElementById('help-modal').textContent;
    expect(help).toContain('Previous, next, above, below');
    expect(help).toContain('Mark chapter as known');
  });
});
