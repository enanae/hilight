import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import type { ReadonlySignal, Signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reader } from '../src/app/book-reader';
import { VocabPanel } from '../src/app/components/VocabPanel';
import { correctionsOf } from '../src/app/corrections';
import { clickChangesLevel } from '../src/app/level-ring';
import { language, lastLooked, levels, modal, panel, placedMessage, toasts, vocabFilter, wordSplitting } from '../src/app/state';
import { DEFAULT_LEVELS, parseLevels } from '../src/levels/config';
import { forgetRemembered, memoryKey, remember, sourceOf } from '../src/dictionary/definition-memory';
import { fetchLemmas, lookupWord } from '../src/dictionary/lookup';
import { settleFormTable } from '../src/forms/registry';
import { setAnalyser } from '../src/text/tokenizer';
import type { Book, DictionaryEntry, WordLevel } from '../src/types';
import { ignoreInEveryForm } from '../src/vocab/ignored-words';
import { setNotForMe } from '../src/vocab/not-for-me';
import { vocabulary } from '../src/vocab/vocabulary';
import { createList, deleteList, wordLists } from '../src/vocab/word-lists';
import { phraseStore } from '../src/phrases/store';

vi.mock('../src/dictionary/lookup', () => ({
  lookupWord: vi.fn(),
  fetchLemmas: vi.fn(),
}));

vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: { book: signal(null), rtl: signal(false), sectionLengths: signal(null), sectionIndex: signal(0), position: () => null, screenSpan: () => null, placeInSection: () => 0, revealWord: vi.fn() },
  };
});
vi.mock('../src/app/mark-chapter', () => ({ markChapterKnown: vi.fn() }));
vi.mock('../src/app/open-word', () => ({ retryDefinition: vi.fn() }));

const bookSignal = reader.book as ReadonlySignal<Book | null> as Signal<Book | null>;

/** A book with these texts. The app reads a book once and keeps the read with the book (book-scan.ts readBook): each test opens a book of its own, so that what another test set up (an analyser, a correction) is not in its read. */
const bookOf = (): Book => ({
  title: 'Test',
  author: 'Someone',
  language: 'es',
  toc: [],
  sectionCount: 1,
  section: async (index) => ({ index, html: '', css: '' }),
  textBlocks: async () => ['La casa es grande. Las casas son rojas.', 'El perro come.', 'La la la.'],
  resolve: () => null,
  close: () => {},
});

async function saveWords(entries: WordLevel[]): Promise<void> {
  await vocabulary.set('es', entries);
}

/** A listed word: the headword of its row, wearing its level's mark. */
function rowWord(word: string): HTMLElement {
  return screen.getByText(word, { selector: '.vb-row-word' });
}

/** The button of a listed word's row, which opens the word. */
function row(word: string): HTMLElement {
  return rowWord(word).closest('button') as HTMLElement;
}

/** A click with a mouse, which moves a marked word to its next level as in the book (a finger's tap is the row's). */
function clickWithMouse(element: HTMLElement): void {
  fireEvent.pointerDown(element, { pointerType: 'mouse', button: 0, pointerId: 1 });
  fireEvent.pointerUp(element, { pointerType: 'mouse', button: 0, pointerId: 1 });
  fireEvent.click(element, { detail: 1 });
}

/** A cell of the level row above Close (story VT2): "Learning, 12". */
function filterButton(name: string): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`^${name}, `) });
}

/** The number a level's cell shows. */
function countOf(name: string): number {
  return Number(filterButton(name).getAttribute('aria-label')!.split(', ')[1]!.replace(/\D/g, ''));
}

/** Whether All is picked in the level row. */
function allLevelsListed(): boolean {
  return screen.getByRole('button', { name: /^All/ }).getAttribute('aria-pressed') === 'true';
}

/** The orders offered, and which is picked. */
function orders(): { labels: string[]; chosen: string | undefined } {
  const buttons = [...screen.getByRole('group', { name: 'Order' }).querySelectorAll('button')];
  return { labels: buttons.map((b) => b.textContent ?? ''), chosen: buttons.find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent ?? undefined };
}

/** Wait until the book is read through: "Listing the words in the book…" is gone. How much of it is Known is not said here (Ane, 30 Dec). */
async function scanned(): Promise<void> {
  await waitFor(() => expect(document.querySelector('.vb-empty')?.textContent ?? '').not.toContain('Listing the words'));
}

function listedWords(): string[] {
  return Array.from(document.querySelectorAll('.vb-row-word'), (el) => el.textContent ?? '');
}

/** Render the panel and open it, running the effects of opening. */
async function openPanel(): Promise<void> {
  render(<VocabPanel />);
  await act(() => {
    panel.value = 'vocab';
  });
}

beforeEach(async () => {
  language.value = 'es';
  // For a reader whose clicks mark, as in the book (level-ring.ts).
  clickChangesLevel.value = true;
  await vocabulary.set('es', vocabulary.saved('es').map((w) => ({ word: w.word, level: 0 })));
  bookSignal.value = null;
  toasts.value = [];
  placedMessage.value = null;
  panel.value = null;
  vi.mocked(fetchLemmas).mockResolvedValue(new Map());
  vi.mocked(lookupWord).mockResolvedValue({ ok: false, reason: 'not-found' });
});

afterEach(() => {
  cleanup();
  // The level filter and the word looked at last are signals (state.ts) that outlive the panel.
  vocabFilter.value = 'all';
  lastLooked.value = null;
});

describe('VocabPanel with saved words', () => {
  beforeEach(() => saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]));

  it('lists the saved words when open', async () => {
    render(<VocabPanel />);
    expect(document.getElementById('vocab-panel')?.classList.contains('open')).toBe(false);
    panel.value = 'vocab';
    await waitFor(() => expect(listedWords().sort()).toEqual(['casa', 'perro']));
    expect(document.getElementById('vocab-panel')?.classList.contains('open')).toBe(true);
    // Words or Phrases in the title row (VT1); without a book no Most frequent (VT12).
    expect([...screen.getByRole('group', { name: 'Show' }).querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Words', 'Phrases']);
    expect(orders()).toEqual({ labels: ['Recent', 'A to Z'], chosen: 'Recent' });
    // Without a book the search looks through the saved words.
    expect(screen.getByRole('searchbox', { name: 'Search words' }).getAttribute('placeholder')).toBe('Search 2 Spanish words');
    // Both saved just now: under Today (VT3).
    expect(document.querySelector('.vt-day-name')?.textContent).toBe('Today');
    // ⋯ beside the search holds only Choose several and Export your words (SP4); Forget stays on Settings' Data page (VT11).
    // (The second ⋯, in the title row, fades in only once the search has scrolled away: VT17.)
    fireEvent.click(document.querySelector<HTMLElement>('.vt-search-row .action-menu-button')!);
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Select', 'Change levels and colours', 'Back up now']);
  });

  it('filters by level', async () => {
    await openPanel();
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    // The level's total in the language over the list, the level in its mark (R21 B, lucia-9); the search names it (GV2).
    expect(document.querySelector('.vt-showing .vt-level-total-count')?.textContent).toBe('1 Learning word');
    expect(document.querySelector('.vt-showing .vt-level-total-where')?.textContent).toBe('In all your Spanish books');
    expect(document.querySelector('.vt-level-row')?.textContent).not.toMatch(/\d/);
    expect(document.querySelector('.vt-showing .level-mark')?.getAttribute('data-level')).toBe('1');
    expect(screen.getByRole('searchbox', { name: 'Search words' }).getAttribute('placeholder')).toBe('Search Learning words');
    fireEvent.click(filterButton('Unknown'));
    await waitFor(() => expect(screen.getByText(/not saved in your vocabulary list/)).toBeTruthy());
    // Unknown has no total in the language: the words never marked are the book's only.
    expect(document.querySelector('.vt-showing')?.textContent).toBe('Showing only Unknown wordsShow all levels');
    fireEvent.click(within(document.querySelector<HTMLElement>('.vt-showing')!).getByRole('button', { name: 'Show all levels' }));
    await waitFor(() => expect(listedWords()).toHaveLength(2));
  });

  it('filters by search', async () => {
    await openPanel();
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'PER' } });
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'xyz' } });
    await waitFor(() => expect(screen.getByText(/No words match “xyz”/)).toBeTruthy());
  });

  it('finds a word by the English definition beside it, from the start of a word, after those spelled so', async () => {
    const define = (word: string, text: string) => remember(memoryKey(sourceOf('es').source, 'es', word), { word, language: 'es', phonetic: null, definitions: [{ partOfSpeech: 'Noun', text }], source: 'Wiktionary', sourceUrl: '' } as unknown as DictionaryEntry);
    define('perro', 'dog, hound');
    define('casa', 'house with a doghouse');
    await openPanel();
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'Hound' } });
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'ound' } });
    await waitFor(() => expect(listedWords()).toEqual([]));
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'ho' } });
    await waitFor(() => expect(listedWords()).toEqual([]));
    forgetRemembered();
  });

  it('says when saved phrases match the search too, with a button to show them', async () => {
    const words = ['el', 'perro', 'viejo'];
    await phraseStore.put({ language: 'es', id: words.join(' '), text: 'el perro viejo', words, translation: 'the old dog', sentence: null, book: null, level: 1, saved: '2026-11-30T10:00:00.000Z' });
    await openPanel();
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'perro' } });
    await waitFor(() => expect(screen.getByText('1 of your phrases matches too')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Show phrases' }));
    await waitFor(() => expect(screen.getByText('el perro viejo')).toBeTruthy());
    expect(screen.queryByText(/phrases match/)).toBeNull();
    await phraseStore.remove('es', 'el perro viejo');
  });

  it('opens a phrase in the same sheet as a word: its level, its words, and Forget with Undo (VT9)', async () => {
    const words = ['el', 'perro', 'viejo'];
    await phraseStore.put({ language: 'es', id: words.join(' '), text: 'el perro viejo', words, translation: 'the old dog', sentence: 'Vino el perro viejo.', book: 'Test', level: 1, saved: '2026-11-30T10:00:00.000Z' });
    await openPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Phrases' }));
    fireEvent.click(await screen.findByText('el perro viejo', { selector: '.vb-row-word' }));
    const sheet = await screen.findByRole('dialog', { name: 'el perro viejo' });
    expect(within(sheet).getByText('the old dog')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to Vocabulary' })).toBeTruthy();
    // One sheet: the book's own phrase panel is not opened on top.
    expect(document.querySelectorAll('.vt-word')).toHaveLength(1);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Known' }));
    await waitFor(() => expect(phraseStore.get('es', 'el perro viejo')?.level).toBe(2));
    fireEvent.click(within(sheet).getByRole('tab', { name: 'Words' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Forget this phrase' }));
    await waitFor(() => expect(phraseStore.get('es', 'el perro viejo')).toBeUndefined());
    expect(screen.queryByRole('dialog', { name: 'el perro viejo' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(phraseStore.get('es', 'el perro viejo')?.level).toBe(2));
    await phraseStore.remove('es', 'el perro viejo');
  });

  it('clears the search with its own ×, shown only while the field holds text', async () => {
    await openPanel();
    expect(screen.queryByRole('button', { name: 'Clear the search' })).toBeNull();
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'PER' } });
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }));
    await waitFor(() => expect(listedWords().sort()).toEqual(['casa', 'perro']));
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear the search' })).toBeNull();
  });

  it('moves a word to its next level when its word is clicked with a mouse, as in the book', async () => {
    await openPanel();
    await waitFor(() => row('perro'));
    expect(rowWord('casa').dataset.level).toBe('1');
    clickWithMouse(rowWord('casa'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(2));
    await waitFor(() => expect(rowWord('casa').dataset.level).toBe('2'));
    // The click is the word's: the word is not opened.
    expect(document.querySelector('.vt-word')).toBeNull();
    // No message after a level (Ane, 9 Dec): the word's mark shows it, and another click changes it.
    expect(toasts.value).toEqual([]);
    clickWithMouse(rowWord('perro'));
    await waitFor(() => expect(vocabulary.level('es', 'perro')).toBe(0));
    // No longer saved, but listed as unknown until the list is rebuilt.
    await waitFor(() => expect(rowWord('perro').dataset.level).toBe('0'));
    expect(listedWords().sort()).toEqual(['casa', 'perro']);
    await act(() => {
      panel.value = null;
    });
    await act(() => {
      panel.value = 'vocab';
    });
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
  });

  it('keeps a word that leaves the filter listed with its new level until the filter changes', async () => {
    await openPanel();
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    clickWithMouse(rowWord('casa'));
    await waitFor(() => expect(rowWord('casa').dataset.level).toBe('2'));
    expect(listedWords()).toEqual(['casa']);
    // The picked level's number is the rows it lists, the word kept there included.
    expect(countOf('Learning')).toBe(1);
    clickWithMouse(rowWord('casa'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(0));
    fireEvent.click(filterButton('Known'));
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(screen.getByText('No words match the current filters.')).toBeTruthy());
  });

  it('offers to look at every level when a search finds nothing under the one picked', async () => {
    await openPanel();
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'perro' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Show all levels' }));
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
  });

  it('starts with every level and no search when the language changes', async () => {
    await openPanel();
    fireEvent.click(filterButton('Known'));
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'per' } });
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
    await act(() => {
      language.value = 'fr';
    });
    await act(() => {
      language.value = 'es';
    });
    expect(allLevelsListed()).toBe(true);
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
    expect(listedWords().sort()).toEqual(['casa', 'perro']);
  });

  it('opens a word when its row is tapped, without changing the level, and remembers it', async () => {
    await openPanel();
    await waitFor(() => row('casa'));
    fireEvent.click(row('casa'));
    await waitFor(() => expect(document.querySelector('.vt-word')).not.toBeNull());
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(lastLooked.value).toEqual({ language: 'es', word: 'casa' });
  });

  it('shows the reading after the word on its page, once the language\'s analyser gives one', async () => {
    await openPanel();
    await waitFor(() => row('casa'));
    fireEvent.click(row('casa'));
    await waitFor(() => expect(document.querySelector('.vt-word')).not.toBeNull());
    expect(document.querySelector('.vt-word-reading')).toBeNull();
    // An analyser that reads "casa" as "ka-sa", as the Japanese one gives a word in kanji its kana.
    setAnalyser('es', {
      tokenize: (text) => [{ text, isWord: true, ...(text === 'casa' && { reading: 'ka-sa' }) }],
    });
    try {
      act(() => void (wordSplitting.value = { count: wordSplitting.value.count + 1, language: 'es' }));
      await waitFor(() => expect(document.querySelector('.vt-word-reading')?.textContent).toBe('ka-sa'));
    } finally {
      setAnalyser('es', null);
    }
  });

  it('lists A to Z on request', async () => {
    await saveWords([{ word: 'abeja', level: 1 }]);
    await openPanel();
    fireEvent.click(within(screen.getByRole('group', { name: 'Order' })).getByRole('button', { name: 'A to Z' }));
    await waitFor(() => expect(listedWords()).toEqual(['abeja', 'casa', 'perro']));
    expect(document.querySelector('.vt-day-head')).toBeNull();
  });

  it('shows the first 60 rows and more on request', async () => {
    await saveWords(Array.from({ length: 150 }, (_, i) => ({ word: `w${String(i).padStart(3, '0')}`, level: 1 })));
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(60));
    fireEvent.click(screen.getByText(/Show more/));
    await waitFor(() => expect(listedWords()).toHaveLength(120));
  });
});

describe('closing the vocabulary panel (round E, CF2)', () => {
  it('ends in one Close row, with a book or without (on a computer with a book the footline\'s Close stands in, panel-frame.css)', async () => {
    await openPanel();
    expect(screen.getByRole('button', { name: 'Close vocabulary' }).closest('.frame-last')).not.toBeNull();
    await act(() => {
      bookSignal.value = bookOf();
    });
    expect(screen.getAllByRole('button', { name: 'Close vocabulary' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close vocabulary' }));
    expect(panel.value).toBeNull();
  });
});

describe('VocabPanel grouping', () => {
  beforeEach(async () => {
    await saveWords([{ word: 'casa', level: 1 }, { word: 'casas', level: 1 }, { word: 'perro', level: 2 }]);
    vi.mocked(fetchLemmas).mockResolvedValue(new Map([['casa', 'casa'], ['casas', 'casa'], ['perro', 'perro']]));
  });

  it('joins a saved form under the dictionary form fetched for it, counted once', async () => {
    // No table of forms will come for Spanish here: the form fetched is final, and the level moves to it.
    settleFormTable('es');
    await openPanel();
    // casas and casa were saved apart; once casas is known as a form of casa, its level is casa's (F1.4).
    // The forms found are taken in once the page is idle (use-lemmas.ts): jsdom has no requestIdleCallback, a timer of a second stands in.
    await waitFor(() => expect(vocabulary.saved('es').map((w) => w.word).sort()).toEqual(['casa', 'perro']), { timeout: 3000 });
    expect(vocabulary.level('es', 'casas')).toBe(1);
    await waitFor(() => expect(listedWords().sort()).toEqual(['casa', 'perro']));
    expect(countOf('Learning')).toBe(1);
  });

  it('marks a word and its forms as one', async () => {
    await openPanel();
    await waitFor(() => expect(vocabulary.saved('es').map((w) => w.word).sort()).toEqual(['casa', 'perro']));
    await vocabulary.set('es', [{ word: 'casas', level: 2 }]);
    expect(vocabulary.level('es', 'casa')).toBe(2);
    expect(vocabulary.saved('es').map((w) => w.word).sort()).toEqual(['casa', 'perro']);
  });
});

describe('VocabPanel with a book open', () => {
  beforeEach(async () => {
    await saveWords([{ word: 'casa', level: 1 }, { word: 'lejos', level: 2 }]);
    bookSignal.value = bookOf();
  });

  it('lists the reader\'s own words of the book, and its words never marked behind Unknown (R19 Q2)', async () => {
    await openPanel();
    await scanned();
    expect(orders()).toEqual({ labels: ['Recent', 'Most frequent', 'A to Z'], chosen: 'Recent' });
    // The book's words never marked wait behind the underlined "Aa" of the level row (GV1).
    await waitFor(() => expect(filterButton('Unknown').getAttribute('aria-label')).toBe('Unknown, 9 in this book'));
    expect(document.querySelector('.vt-unmarked')).toBeNull();
    expect(listedWords()).toEqual(['casa']);
    expect([...document.querySelectorAll('.vt-day-name')].map((d) => d.textContent)).toEqual(['Today']);
    fireEvent.click(filterButton('Unknown'));
    // One row per dictionary word: "casas" is listed under "casa".
    await waitFor(() => expect(listedWords()).toHaveLength(9));
    expect([...document.querySelectorAll('.vt-day-name')].map((d) => d.textContent)).toEqual(['Not marked yet']);
    expect(listedWords()).not.toContain('casa');
    expect(listedWords()).not.toContain('casas');
    expect(listedWords()).toContain('grande');
    expect(listedWords()).not.toContain('lejos');
    expect(rowWord('grande').dataset.level).toBe('0');
  });

  it('shows every Learning word on Show all, not every word of the book, and goes back to this book (simulated readers, 25 Dec 2026)', async () => {
    await saveWords([{ word: 'barco', level: 1 }]);
    await openPanel();
    await scanned();
    const showing = () => within(document.querySelector<HTMLElement>('.vt-showing')!);
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    fireEvent.click(await waitFor(() => showing().getByRole('button', { name: 'Show all 2' })));
    await waitFor(() => expect(listedWords().sort()).toEqual(['barco', 'casa']));
    expect(filterButton('Learning').getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('.vt-level-total-where')?.textContent).toBe('In all your Spanish books, not only this one');
    fireEvent.click(showing().getByRole('button', { name: 'Only this book' }));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    // Another level is this book's again.
    fireEvent.click(showing().getByRole('button', { name: 'Show all 2' }));
    fireEvent.click(filterButton('Known'));
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
  });

  it('says in the search what it looks through: every word of the book, not only the saved ones (R21)', async () => {
    await openPanel();
    await scanned();
    await waitFor(() => expect(filterButton('Unknown').getAttribute('aria-label')).toBe('Unknown, 9 in this book'));
    // One saved word of the book is listed, but the search finds its 9 words never marked too: no count of 10 to
    // read as the saved words.
    expect(listedWords()).toEqual(['casa']);
    expect(screen.getByRole('searchbox', { name: 'Search words' }).getAttribute('placeholder')).toBe('Search words in this book');
  });

  it('keeps a word given a level where it was in Recent until the list is rebuilt (design rule 2)', async () => {
    await openPanel();
    await scanned();
    // The book's words never marked wait behind the underlined "Aa" of the level row (GV1).
    await waitFor(() => expect(filterButton('Unknown').getAttribute('aria-label')).toBe('Unknown, 9 in this book'));
    expect(document.querySelector('.vt-unmarked')).toBeNull();
    fireEvent.click(filterButton('Unknown'));
    await waitFor(() => expect(listedWords()).toHaveLength(9));
    const before = listedWords();
    clickWithMouse(rowWord('grande'));
    await waitFor(() => expect(vocabulary.level('es', 'grande')).toBe(1));
    await waitFor(() => expect(listedWords()).toEqual(before));
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords().sort()).toEqual(['casa', 'grande']));
  });

  it('reads the book again when the word splitting changes', async () => {
    await openPanel();
    await scanned();
    fireEvent.click(filterButton('Unknown'));
    await waitFor(() => expect(listedWords()).toContain('perro'));
    // An analyser that gives "perro" the dictionary form "casa".
    setAnalyser('es', {
      tokenize: (text) =>
        text
          .split(/(\p{L}+)/u)
          .filter(Boolean)
          .map((part) => ({ text: part, isWord: /\p{L}/u.test(part), ...(part === 'perro' && { lemma: 'casa' }) })),
    });
    try {
      act(() => void (wordSplitting.value = { count: wordSplitting.value.count + 1, language: 'es' }));
      await waitFor(() => expect(listedWords()).not.toContain('perro'));
    } finally {
      setAnalyser('es', null);
    }
  });

  it('opens on the list with no word open, the word looked at last kept (story VT7)', async () => {
    lastLooked.value = { language: 'es', word: 'casa' };
    await openPanel();
    await scanned();
    await waitFor(() => expect(listedWords()).toContain('casa'));
    expect(document.querySelector('.vt-word')).toBeNull();
    expect(lastLooked.value).toEqual({ language: 'es', word: 'casa' });
  });

  it('opens at the top when the word looked at last was never marked, leaving the filter as it was (R19 Q2)', async () => {
    lastLooked.value = { language: 'es', word: 'perro' };
    await openPanel();
    await scanned();
    await waitFor(() => expect(filterButton('Unknown').getAttribute('aria-label')).not.toBe('Unknown, 0 in this book'));
    expect(listedWords()).toEqual(['casa']);
    expect(allLevelsListed()).toBe(true);
    expect(document.querySelector('.vb-row.kb')).toBeNull();
  });

  it('opens with no row picked when no word was looked at, or it is not in the list', async () => {
    lastLooked.value = { language: 'es', word: 'nunca' };
    await openPanel();
    await scanned();
    await waitFor(() => expect(filterButton('Unknown').getAttribute('aria-label')).not.toBe('Unknown, 0 in this book'));
    expect(document.querySelector('.vb-row.kb')).toBeNull();
  });

  it('switches to the most frequent, leaving Known out, with how often each comes up (story VT3)', async () => {
    await openPanel();
    await scanned();
    fireEvent.click(within(screen.getByRole('group', { name: 'Order' })).getByRole('button', { name: 'Most frequent' }));
    await waitFor(() => expect(listedWords().slice(0, 2)).toEqual(['la', 'casa']));
    expect(document.querySelector('.vb-row .vb-row-times')?.textContent).toBe('4 times');
    expect(screen.getByRole('button', { name: 'Known, left out here' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'All but Known' }).textContent).toBe('All');
    expect(screen.getByText('Words you don’t know yet, from this chapter on, most frequent first')).toBeTruthy();
  });

  it('keeps the chosen order after closing and reopening', async () => {
    await openPanel();
    await scanned();
    fireEvent.click(within(screen.getByRole('group', { name: 'Order' })).getByRole('button', { name: 'A to Z' }));
    await act(() => {
      panel.value = null;
    });
    await act(() => {
      panel.value = 'vocab';
    });
    expect(orders().chosen).toBe('A to Z');
    fireEvent.click(filterButton('Unknown'));
    await waitFor(() => expect(listedWords().slice(0, 3)).toEqual(['come', 'el', 'es']));
  });

  it('finds the reader\'s words met in sentences that hold the text typed (story VT5)', async () => {
    await saveWords([{ word: 'perro', level: 1 }]);
    await openPanel();
    await scanned();
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'come' } });
    await waitFor(() => expect(listedWords().sort()).toEqual(['come', 'perro']));
    expect(document.querySelector('.vt-info')?.textContent).toBe('1 of your words is in sentences with “come”');
  });

  it('lists the word typed first, then the words met in its sentences (R21, graham-3)', async () => {
    await saveWords([{ word: 'el', level: 1 }]);
    await openPanel();
    await scanned();
    // In Recent (A to Z goes to the word instead, as the next test shows).
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'Pérro' } });
    await waitFor(() => expect(listedWords()).toEqual(['perro', 'el']));
    expect(document.querySelector('.vt-found .vt-day-name')?.textContent).toBe('Words that match “Pérro”');
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'abandonar' } });
    await waitFor(() => expect(document.querySelector('.vb-empty')?.textContent).toBe('No words in this book match “abandonar”.'));
  });

  it('in A to Z, goes to the first word that starts with what is typed and keeps the whole list (letter jump 2D)', async () => {
    await saveWords([{ word: 'el', level: 1 }]);
    await openPanel();
    await scanned();
    fireEvent.click(within(screen.getByRole('group', { name: 'Order' })).getByRole('button', { name: 'A to Z' }));
    await waitFor(() => expect(listedWords().length).toBeGreaterThan(1));
    const all = listedWords();
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'pe' } });
    // The order stays in sight, and every word is still listed from a few rows above the one found.
    await waitFor(() => expect(screen.getByRole('group', { name: 'Order' })).toBeTruthy());
    const at = all.indexOf('perro');
    await waitFor(() => expect(listedWords()).toEqual(all.slice(Math.max(0, at - 3))));
    expect(document.querySelector('.vt-found')).toBeNull();
  });

  it('starts with every level when another book is opened', async () => {
    await openPanel();
    await scanned();
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    await act(() => {
      panel.value = null;
      bookSignal.value = { ...bookOf(), title: 'Another', textBlocks: async () => ['El gato duerme.'] };
    });
    await act(() => {
      panel.value = 'vocab';
    });
    // The book's words never marked wait behind the underlined "Aa" of the level row (GV1).
    await waitFor(() => expect(filterButton('Unknown').getAttribute('aria-label')).toBe('Unknown, 3 in this book'));
    expect(document.querySelector('.vt-unmarked')).toBeNull();
    expect(allLevelsListed()).toBe(true);
    fireEvent.click(filterButton('Unknown'));
    await waitFor(() => expect(listedWords()).toEqual(['duerme', 'el', 'gato']));
  });

  it('shows a word\'s definition when opened, and offers to look it up again when that failed', async () => {
    vi.mocked(lookupWord).mockResolvedValue({
      ok: true,
      entry: {
        word: 'casas',
        phonetic: '',
        definitions: [{ partOfSpeech: 'noun', text: 'plural of casa' }],
        lemma: 'casa',
        lemmaDefinitions: [{ partOfSpeech: 'noun', text: 'house' }],
      },
    });
    await openPanel();
    await waitFor(() => row('casa'));
    fireEvent.click(row('casa'));
    // An inflected form shows its dictionary form's definition.
    await waitFor(() => expect(document.querySelector('.vb-entry-meaning')?.textContent).toContain('house · noun'));
    expect(lookupWord).toHaveBeenCalledWith('es', 'casa', { fresh: false, signal: expect.any(AbortSignal) });
    expect(screen.queryByText('Try again')).toBeNull();
    vi.mocked(lookupWord).mockResolvedValue({ ok: false, reason: 'offline' });
    fireEvent.click(screen.getByRole('button', { name: 'Back to Vocabulary' }));
    await waitFor(() => expect(document.querySelector('.vt-word')).toBeNull());
    fireEvent.click(filterButton('Unknown'));
    await waitFor(() => row('come'));
    fireEvent.click(row('come'));
    fireEvent.click(await screen.findByText('Try again'));
    await waitFor(() => expect(lookupWord).toHaveBeenLastCalledWith('es', 'come', { fresh: true, signal: expect.any(AbortSignal) }));
  });
});

describe('VocabPanel with names', () => {
  beforeEach(async () => {
    const { addName } = await import('../src/app/corrections');
    await saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    // Printed in lower case, the name is kept in lower case and covers the saved word perro (story NM1).
    addName('es', 'perro', 'perro');
  });

  afterEach(async () => {
    const { corrections } = await import('../src/app/corrections');
    const { setCorrections } = await import('../src/text/corrections');
    setNotForMe('es', ['casa'], false);
    for (const list of wordLists('es')) deleteList('es', list.id);
    localStorage.removeItem('hilight-corrections');
    corrections.value = {};
    setCorrections('es', null);
    modal.value = null;
  });

  const ignoredButton = () => screen.queryByRole('button', { name: 'Ignored, 1' });

  it('leaves ignored words out of the saved words, and shows them behind the dotted "Aa" beside the levels', async () => {
    await openPanel();
    expect(listedWords()).toEqual(['casa']);
    fireEvent.click(ignoredButton()!);
    expect(listedWords()).toEqual([]);
    expect(document.querySelector('.vt-ignored-list')?.textContent).toBe('perroStop ignoring');
  });

  it('gives a word back its level, and keeps its row until the list is left', async () => {
    await openPanel();
    fireEvent.click(ignoredButton()!);
    fireEvent.click(screen.getByRole('button', { name: 'Stop ignoring' }));
    expect(correctionsOf('es').names).toEqual([]);
    expect(vocabulary.level('es', 'perro')).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Ignore' }));
    expect(correctionsOf('es').names).toEqual(['perro']);
    fireEvent.click(screen.getByRole('button', { name: 'Stop ignoring' }));
    fireEvent.click(filterButton('Known'));
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
  });

  it('counts a name again from its row, also when it is ignored in every form too', async () => {
    const { addName } = await import('../src/app/corrections');
    addName('es', 'Casa', 'casa');
    ignoreInEveryForm('es', ['casa']);
    await openPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Ignored, 3' }));
    const rowOf = (word: string) => [...document.querySelectorAll('.vt-ignored-list li')].find((li) => li.textContent?.startsWith(word));
    fireEvent.click(within(rowOf('Casa') as HTMLElement).getByRole('button'));
    expect(rowOf('Casa')?.textContent).toBe('CasaIgnore');
    expect(rowOf('casa')?.textContent).toBe('casaIgnore');
  });

  it('shows the ignored words with no list or other choice still on, and a list in place of them', async () => {
    createList('es', 'Animals', ['casa']);
    await openPanel();
    const lists = () => screen.getByRole('button', { name: 'Show a list' });
    fireEvent.click(lists());
    fireEvent.click(await screen.findByText('Animals'));
    expect(lists().dataset.pressed).toBe('true');
    fireEvent.click(ignoredButton()!);
    expect(lists().dataset.pressed).not.toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    expect(document.querySelector('.vt-showing')).toBeNull();
  });

  it('leaves names out of the words of the book and their number', async () => {
    bookSignal.value = bookOf();
    await openPanel();
    await waitFor(() => expect(filterButton('Unknown').getAttribute('aria-label')).not.toBe('Unknown, 0 in this book'));
    fireEvent.click(filterButton('Unknown'));
    await waitFor(() => expect(listedWords()).toHaveLength(8));
    expect(listedWords()).not.toContain('perro');
    expect(listedWords()).toContain('come');
  });

  it('has no dotted "Aa" when no word is ignored', async () => {
    const { removeName } = await import('../src/app/corrections');
    removeName('es', 'perro', 'perro');
    await openPanel();
    expect(screen.queryByRole('button', { name: /^Ignored/ })).toBeNull();
  });
});

describe('finding names from the vocabulary panel', () => {
  it('offers "Find names in this book" for an open Chinese book, opening Settings, and not for another language', async () => {
    language.value = 'zh';
    bookSignal.value = { ...bookOf(), language: 'zh', textBlocks: async () => [] };
    modal.value = null;
    await openPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Find names in this book' }));
    expect(modal.value).toBe('settings');
    modal.value = null;
    await act(() => {
      language.value = 'es';
    });
    expect(screen.queryByRole('button', { name: 'Find names in this book' })).toBeNull();
  });
});

describe('the level row', () => {
  beforeEach(() => saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }, { word: 'gato', level: 2 }]));

  it('names each level with the number of words listed with it, under a caption that says what it does', async () => {
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(3));
    expect(screen.getByRole('group', { name: 'Show words at level' })).toBeTruthy();
    expect(countOf('Unknown')).toBe(0);
    expect(countOf('Learning')).toBe(1);
    expect(countOf('Known')).toBe(2);
    // The counts follow the search.
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'per' } });
    await waitFor(() => expect(countOf('Known')).toBe(1));
  });
});

describe('the word list of a right-to-left book', () => {
  afterEach(() => void ((reader as unknown as { rtl: { value: boolean } }).rtl.value = false));

  it('runs right to left, and each word carries its language', async () => {
    await saveWords([{ word: 'casa', level: 1 }]);
    (reader as unknown as { rtl: { value: boolean } }).rtl.value = true;
    await openPanel();
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    expect(document.querySelector('.vocab-list')?.getAttribute('dir')).toBe('rtl');
    // The level row and buttons, the interface's own, keep their direction.
    expect(document.querySelector('.vt-level-row')?.closest('[dir]')).toBeNull();
    expect(document.querySelector('.vb-row-word')?.getAttribute('lang')).toBe('es');
  });
});

describe('a word row', () => {
  it('shows the word in its own mark', async () => {
    await saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(2));
    expect(rowWord('casa').matches('.level-mark[data-level="1"]')).toBe(true);
    expect(rowWord('perro').matches('.level-mark[data-level="2"]')).toBe(true);
  });
});

describe('the level row with the reader\'s levels', () => {
  const FOUR = parseLevels([
    { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
    { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
    { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
    { id: 2, name: 'Known', color: 'green', style: 'none' },
  ]);
  beforeEach(async () => {
    levels.value = FOUR;
    // "gato" is at 4, which this configuration lacks: listed, counted and marked as "Useful nouns".
    await saveWords([{ word: 'casa', level: 1 }, { word: 'mesa', level: 3 }, { word: 'gato', level: 4 }, { word: 'perro', level: 2 }]);
  });
  afterEach(() => void (levels.value = DEFAULT_LEVELS));

  it('has All, then one cell per level in the reader\'s order with its count; a second tap lists every level again', async () => {
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(4));
    const group = screen.getByRole('group', { name: 'Show words at level' });
    expect([...group.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['All', 'Unknown, 0', 'Learning, 1', 'Useful nouns, 2', 'Known, 1']);
    fireEvent.click(filterButton('Useful nouns'));
    await waitFor(() => expect(listedWords().sort()).toEqual(['gato', 'mesa']));
    // Shown as the level it falls under.
    expect(rowWord('gato').dataset.level).toBe('3');
    expect(filterButton('Useful nouns').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(filterButton('Useful nouns'));
    await waitFor(() => expect(listedWords()).toHaveLength(4));
  });

  it('a mouse click on a word moves it to the next level in order', async () => {
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(4));
    clickWithMouse(rowWord('casa'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(3));
  });
});

describe('a word\'s entry in a language without family data (story Q7)', () => {
  afterEach(async () => {
    await vocabulary.set('fr', vocabulary.saved('fr').map((w) => ({ word: w.word, level: 0 })));
  });

  it('has no family section at all', async () => {
    language.value = 'fr';
    await vocabulary.set('fr', [{ word: 'chat', level: 1 }]);
    await openPanel();
    await waitFor(() => row('chat'));
    fireEvent.click(row('chat'));
    await waitFor(() => expect(document.querySelector('.vt-word')).not.toBeNull());
    expect(document.querySelector('.vb-family')).toBeNull();
    expect(screen.queryByText('Family', { selector: 'h4' })).toBeNull();
  });
});
