/**
 * Regressions in the vocabulary panel: marking a group changes only the
 * words shown in it, a failed export shows an error rather than an undo
 * toast, and the search uses the same normalisation as stored words.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

vi.mock('../../src/vocab-store.js', () => ({
  getAllWords: vi.fn(async () => []),
  setLevel: vi.fn(async () => {}),
  deleteAllWords: vi.fn(async () => []),
  deleteWordsList: vi.fn(async () => []),
  importVocab: vi.fn(async () => {}),
  exportVocab: vi.fn(async () => { throw new Error('disk full'); }),
  getLemmaCache: vi.fn(async () => new Map()),
  putLemmas: vi.fn(async () => {}),
  getCachedDefinition: vi.fn(async () => null),
  cacheDefinition: vi.fn(async () => {}),
}));

vi.mock('../../src/epub-reader.js', () => ({
  getAllBookWords: vi.fn(async () => null),
  findWordContexts: vi.fn(async () => []),
  isBookLoaded: vi.fn(() => false),
}));

vi.mock('../../src/highlighter.js', () => ({
  LEVEL_LEARNING: 1,
  LEVEL_KNOWN: 2,
  markAllKnown: vi.fn(async () => []),
  restoreWordLevels: vi.fn(async () => {}),
}));

import { openPanel, closePanel } from '../../src/vocab-browser.js';
import { getAllWords, setLevel } from '../../src/vocab-store.js';

const flush = () => new Promise(r => setTimeout(r, 0));
const panel = () => document.getElementById('vocab-panel');

beforeAll(() => {
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  document.body.innerHTML = '<div id="app"><main class="main-area"><div id="toc-panel"></div></main></div>';
});

beforeEach(() => {
  vi.clearAllMocks();
  closePanel();
  document.querySelectorAll('.undo-toast, .error-toast').forEach(el => el.remove());
});

describe('group marking', () => {
  it('changes only the words the current filter shows', async () => {
    getAllWords.mockResolvedValueOnce([
      { word: 'asked', level: 2 },
      { word: 'asking', level: 1 },
      { word: 'asks', level: 1 },
    ]);
    await openPanel('en');
    panel().querySelector('.vocab-lvl-btn[data-filter="1"]').click();
    const group = panel().querySelector('.vb-group[data-stem="ask"]');
    group.querySelector('.vb-group-mark[data-level="1"]').click();
    await flush();
    expect(setLevel.mock.calls.map(c => c[1])).not.toContain('asked');
    panel().querySelector('.vocab-lvl-btn[data-filter="all"]').click();
  });
});

describe('export failure', () => {
  it('shows an error toast and no undo toast', async () => {
    await openPanel('en');
    panel().querySelector('.vocab-export-btn').click();
    await flush();
    expect(document.querySelector('.undo-toast')).toBeNull();
    expect(document.querySelector('.error-toast')).not.toBeNull();
  });
});

describe('search', () => {
  it('finds a Turkish word typed with a capital dotted I', async () => {
    getAllWords.mockResolvedValueOnce([{ word: 'istanbul', level: 1 }]);
    await openPanel('tr');
    const input = panel().querySelector('.vocab-search');
    input.value = 'İstanbul';
    input.dispatchEvent(new Event('input'));
    expect(panel().querySelector('.vb-word-row[data-word="istanbul"]')).not.toBeNull();
  });
});
