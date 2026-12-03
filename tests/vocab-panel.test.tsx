import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import type { ReadonlySignal, Signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reader } from '../src/app/actions';
import { VocabPanel } from '../src/app/components/VocabPanel';
import { language, levels, modal, panel, toasts, vocabFilter, wordSplitting } from '../src/app/state';
import { DEFAULT_LEVELS, parseLevels } from '../src/levels/config';
import { fetchLemmas, lookupWord } from '../src/dictionary/lookup';
import { forms } from '../src/phrases/forms';
import { setAnalyser } from '../src/text/tokenizer';
import type { Book, WordLevel } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

vi.mock('../src/dictionary/lookup', () => ({
  lookupWord: vi.fn(),
  fetchLemmas: vi.fn(),
}));

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return { reader: { book: signal(null), rtl: signal(false), position: () => null, revealWord: vi.fn() }, markChapterKnown: vi.fn() };
});

const bookSignal = reader.book as ReadonlySignal<Book | null> as Signal<Book | null>;

const fakeBook: Book = {
  title: 'Test',
  author: 'Someone',
  language: 'es',
  toc: [],
  sectionCount: 1,
  section: async (index) => ({ index, html: '', css: '' }),
  textBlocks: async () => ['La casa es grande. Las casas son rojas.', 'El perro come.', 'La la la.'],
  resolve: () => null,
  close: () => {},
};

async function saveWords(entries: WordLevel[]): Promise<void> {
  await vocabulary.set('es', entries);
}

/** A listed word: the headword of its row, wearing its level's mark. */
function rowWord(word: string): HTMLElement {
  return screen.getByText(word, { selector: '.vb-row-word' });
}

/** The button of a listed word's row, which opens its peek. */
function row(word: string): HTMLElement {
  return rowWord(word).closest('button') as HTMLElement;
}

/** A click with a mouse, which moves a marked word to its next level as in the book (a finger's tap is the row's). */
function clickWithMouse(element: HTMLElement): void {
  fireEvent.pointerDown(element, { pointerType: 'mouse', button: 0, pointerId: 1 });
  fireEvent.pointerUp(element, { pointerType: 'mouse', button: 0, pointerId: 1 });
  fireEvent.click(element, { detail: 1 });
}

/** A key of the band under the list, which is the level filter: "12 learning". */
function filterButton(name: string): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`^([0-9,]+ )?${name}$`, 'i') });
}

/** Whether no level is listed alone. */
function allLevelsListed(): boolean {
  return Array.from(document.querySelectorAll('.vb-band-key')).every((key) => key.getAttribute('aria-pressed') === 'false');
}

/** Wait for the book's scan, which the band's "N% of this book's words you know" shows. */
async function scanned(): Promise<void> {
  await waitFor(() => expect(document.querySelector('.vb-band-line')).toBeTruthy());
}

/** The list's "Show" choice: words in this book, all my words, or my phrases. */
function scope(): HTMLSelectElement {
  return screen.getByRole('combobox', { name: 'Show' }) as HTMLSelectElement;
}

/** The header's More menu, opened. */
function openMenu(): void {
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
}

/** "Forget all" in the More menu, then "Yes, forget" in the question that replaces it. */
function forgetAll(): void {
  openMenu();
  fireEvent.click(screen.getByText('Forget all'));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Yes, forget' }));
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
  await vocabulary.set('es', vocabulary.saved('es').map((w) => ({ word: w.word, level: 0 })));
  bookSignal.value = null;
  toasts.value = [];
  panel.value = null;
  vi.mocked(fetchLemmas).mockResolvedValue(new Map());
  vi.mocked(lookupWord).mockResolvedValue({ ok: false, reason: 'not-found' });
});

afterEach(() => {
  cleanup();
  // The level filter is a signal (state.ts) that outlives the panel.
  vocabFilter.value = 'all';
});

describe('VocabPanel with saved words', () => {
  beforeEach(() => saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]));

  it('lists the saved words when open', async () => {
    render(<VocabPanel />);
    expect(document.getElementById('vocab-panel')?.classList.contains('open')).toBe(false);
    panel.value = 'vocab';
    await waitFor(() => expect(listedWords()).toEqual(['casa', 'perro']));
    expect(document.getElementById('vocab-panel')?.classList.contains('open')).toBe(true);
    // Without a book there is no "Words in this book" to choose, no band of the book, and no order.
    expect(Array.from(scope().options, (option) => option.value)).toEqual(['saved', 'phrases']);
    expect(document.querySelector('.vb-band-line')).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Order' })).toBeNull();
  });

  it('filters by level', async () => {
    await openPanel();
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    fireEvent.click(filterButton('Unknown'));
    await waitFor(() => expect(screen.getByText(/not saved in your vocabulary list/)).toBeTruthy());
  });

  it('filters by search', async () => {
    await openPanel();
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'PER' } });
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'xyz' } });
    await waitFor(() => expect(screen.getByText(/No words matching “xyz”/)).toBeTruthy());
  });

  it('moves a word to its next level when its word is clicked with a mouse, as in the book', async () => {
    await openPanel();
    await waitFor(() => row('perro'));
    expect(rowWord('casa').dataset.level).toBe('1');
    clickWithMouse(rowWord('casa'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(2));
    await waitFor(() => expect(rowWord('casa').dataset.level).toBe('2'));
    // The click is the word's: the row's peek stays closed.
    expect(row('casa').getAttribute('aria-expanded')).toBe('false');
    // A click is easily given by accident in a list: it can be undone.
    await waitFor(() => expect(toasts.value.find((toast) => toast.kind === 'undo')?.message).toBe('“casa” is now Known'));
    const undo = toasts.value.find((toast) => toast.kind === 'undo');
    await act(async () => {
      if (undo?.kind === 'undo') await undo.undo?.();
    });
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(1));
    clickWithMouse(rowWord('casa'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(2));
    clickWithMouse(rowWord('perro'));
    await waitFor(() => expect(vocabulary.level('es', 'perro')).toBe(0));
    // No longer saved, but listed as unknown until the list is rebuilt.
    await waitFor(() => expect(rowWord('perro').dataset.level).toBe('0'));
    expect(listedWords()).toEqual(['casa', 'perro']);
    await act(() => {
      panel.value = null;
    });
    await act(() => {
      panel.value = 'vocab';
    });
    expect(listedWords()).toEqual(['casa']);
  });

  it('keeps a word that leaves the filter listed with its new status until the filter changes', async () => {
    await openPanel();
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    clickWithMouse(rowWord('casa'));
    await waitFor(() => expect(rowWord('casa').dataset.level).toBe('2'));
    expect(listedWords()).toEqual(['casa']);
    // The pressed filter's number is the rows it lists, the word kept there included.
    expect(filterButton('Learning').textContent).toBe('1 Learning');
    // It can be changed again from there.
    clickWithMouse(rowWord('casa'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(0));
    fireEvent.click(filterButton('Known'));
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(screen.getByText('No words match the current filters.')).toBeTruthy());
  });

  it('offers to look in all statuses when a search finds nothing under the chosen one', async () => {
    await openPanel();
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'perro' } });
    const widen = await screen.findByRole('button', { name: 'Show 1 word in all statuses' });
    fireEvent.click(widen);
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
  });

  it('starts with all statuses and no search when the language changes', async () => {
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
    expect(listedWords()).toEqual(['casa', 'perro']);
  });

  it('forgets all words, and undo keeps a word changed since', async () => {
    await openPanel();
    forgetAll();
    await waitFor(() => expect(vocabulary.saved('es')).toEqual([]));
    await vocabulary.set('es', [{ word: 'casa', level: 2 }]);
    await toasts.value.find((t) => t.kind === 'undo')?.undo?.();
    expect(vocabulary.level('es', 'casa')).toBe(2);
    expect(vocabulary.level('es', 'perro')).toBe(2);
  });

  it('opens and closes a row\'s peek when the row is tapped, without changing the level', async () => {
    await openPanel();
    await waitFor(() => row('casa'));
    expect(row('casa').getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(row('casa'));
    await waitFor(() => expect(row('casa').getAttribute('aria-expanded')).toBe('true'));
    expect(document.querySelector('.vb-peek')).toBeTruthy();
    expect(vocabulary.level('es', 'casa')).toBe(1);
    fireEvent.click(row('casa'));
    await waitFor(() => expect(row('casa').getAttribute('aria-expanded')).toBe('false'));
    expect(document.querySelector('.vb-peek')).toBeNull();
  });

  it('forgets all words, with undo', async () => {
    await openPanel();
    expect((screen.getByText('Forget in book') as HTMLButtonElement).disabled).toBe(true);
    forgetAll();
    await waitFor(() => expect(vocabulary.saved('es')).toEqual([]));
    await waitFor(() => expect(screen.getByText(/No vocabulary saved yet/)).toBeTruthy());
    const toast = toasts.value.find((t) => t.kind === 'undo');
    expect(toast?.message).toBe('Set 2 words back to unknown');
    await toast?.undo?.();
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(vocabulary.level('es', 'perro')).toBe(2);
  });

  it('shows the first 300 groups and more on request', async () => {
    await saveWords(Array.from({ length: 650 }, (_, i) => ({ word: `w${String(i).padStart(3, '0')}`, level: 1 })));
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(300));
    fireEvent.click(screen.getByText(/Show more/));
    await waitFor(() => expect(listedWords()).toHaveLength(600));
  });

  it('says how many words an import stored', async () => {
    await openPanel();
    const input = document.querySelector('.vocab-import-input') as HTMLInputElement;
    const rows = [{ language: 'es', word: 'gato', level: 2 }, { language: 'es', word: 'luna', level: 1 }, { nope: true }];
    fireEvent.change(input, { target: { files: [new File([JSON.stringify(rows)], 'v.json')] } });
    await waitFor(() => expect(toasts.value.find((t) => t.kind === 'notice')?.message).toBe('Imported 2 words.'));
    fireEvent.change(input, { target: { files: [new File(['[]'], 'v.json')] } });
    await waitFor(() => expect(toasts.value.find((t) => t.kind === 'notice')?.message).toBe('No new words were found in that file.'));
  });

  it('reports a failed import', async () => {
    await openPanel();
    const input = document.querySelector('.vocab-import-input') as HTMLInputElement;
    const file = new File(['not json'], 'vocab.json', { type: 'application/json' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() =>
      expect(toasts.value.find((t) => t.kind === 'error')?.message).toBe('That file is not a HiLight backup or word list.'),
    );
  });
});

describe('VocabPanel backup', () => {
  it('writes one file with the words of every language, named by date', async () => {
    await saveWords([{ word: 'casa', level: 1 }]);
    await vocabulary.set('fr', [{ word: 'chat', level: 2 }]);
    let blob: Blob | null = null;
    let name = '';
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
      blob = b as Blob;
      return 'blob:backup';
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
    });
    await openPanel();
    const button = screen.getByRole('menuitem', { name: /Back up/, hidden: true });
    expect(button.getAttribute('title')).toBe('Save all your words, corrections, and settings to a backup file');
    fireEvent.click(button);
    await waitFor(() => expect(click).toHaveBeenCalled());
    click.mockRestore();
    expect(name).toMatch(/^hilight-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const file = JSON.parse(await (blob as unknown as Blob).text()) as { app: string; words: { language: string; word: string }[] };
    expect(file.app).toBe('hilight');
    expect(file.words.map((w) => `${w.language}:${w.word}`).sort()).toEqual(['es:casa', 'fr:chat']);
  });

  it('restores a backup from the Import button', async () => {
    await openPanel();
    const input = document.querySelector('.vocab-import-input') as HTMLInputElement;
    const backup = { app: 'hilight', backup: 1, created: '', words: [{ language: 'es', word: 'gato', level: 2 }], settings: {} };
    fireEvent.change(input, { target: { files: [new File([JSON.stringify(backup)], 'b.json')] } });
    await waitFor(() => expect(toasts.value.find((t) => t.kind === 'notice')?.message).toBe('Restored 1 word in 1 language.'));
    expect(vocabulary.level('es', 'gato')).toBe(2);
  });
});

describe('VocabPanel grouping', () => {
  beforeEach(async () => {
    await saveWords([{ word: 'casa', level: 1 }, { word: 'casas', level: 1 }, { word: 'perro', level: 2 }]);
    vi.mocked(fetchLemmas).mockResolvedValue(new Map([['casa', 'casa'], ['casas', 'casa'], ['perro', 'perro']]));
  });

  it('joins a saved form under the dictionary form fetched for it, counted once', async () => {
    await openPanel();
    // casas and casa were saved apart; once casas is known as a form of casa, its level is casa's (F1.4).
    await waitFor(() => expect(vocabulary.saved('es').map((w) => w.word).sort()).toEqual(['casa', 'perro']));
    expect(vocabulary.level('es', 'casas')).toBe(1);
    await waitFor(() => expect(listedWords()).toEqual(['casa', 'perro']));
    expect(filterButton('Learning').textContent?.replace(/\D/g, '')).toBe('1');
  });

  it('marks a word and its forms as one, with undo', async () => {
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
    bookSignal.value = fakeBook;
  });

  it('lists every word of the book with its level', async () => {
    await openPanel();
    await scanned();
    expect(scope().value).toBe('book');
    // One row per dictionary word: "casas" is listed under "casa".
    await waitFor(() => expect(listedWords()).toHaveLength(10));
    expect(listedWords()).not.toContain('casas');
    expect(listedWords()).toContain('grande');
    expect(listedWords()).not.toContain('lejos');
    expect(rowWord('grande').dataset.level).toBe('0');
    fireEvent.click(filterButton('Unknown'));
    await waitFor(() => expect(listedWords()).not.toContain('casa'));
  });

  it('scans the book again when the word splitting changes', async () => {
    await openPanel();
    await waitFor(() => expect(row('casa').querySelector('.vb-row-forms')?.textContent).toContain('casas'));
    // An analyser that gives "casas" the dictionary form "casa".
    setAnalyser('es', {
      tokenize: (text) =>
        text
          .split(/(\p{L}+)/u)
          .filter(Boolean)
          .map((part) => ({ text: part, isWord: /\p{L}/u.test(part), ...(part === 'casas' && { lemma: 'casa' }) })),
    });
    try {
      act(() => void (wordSplitting.value = { count: wordSplitting.value.count + 1, language: 'es' }));
      // The book is read again: "casas" is now counted as "casa" itself, so the row has no other form.
      await waitFor(() => expect(row('casa').querySelector('.vb-row-forms')).toBeNull());
    } finally {
      setAnalyser('es', null);
    }
  });

  it('lists the most frequent word first, and switches to A to Z', async () => {
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(10));
    expect(listedWords().slice(0, 2)).toEqual(['la', 'casa']);
    const order = screen.getByRole('combobox', { name: 'Order' }) as HTMLSelectElement;
    expect(order.value).toBe('frequency');
    fireEvent.change(order, { target: { value: 'alphabetical' } });
    await waitFor(() => expect(listedWords().slice(0, 3)).toEqual(['casa', 'come', 'el']));
  });

  it('keeps the chosen order after closing and reopening', async () => {
    await openPanel();
    await scanned();
    fireEvent.change(screen.getByRole('combobox', { name: 'Order' }), { target: { value: 'alphabetical' } });
    await act(() => {
      panel.value = null;
    });
    await act(() => {
      panel.value = 'vocab';
    });
    expect((screen.getByRole('combobox', { name: 'Order' }) as HTMLSelectElement).value).toBe('alphabetical');
    expect(listedWords()[0]).toBe('casa');
  });

  it('shows the saved words again when "All my words" is chosen', async () => {
    await openPanel();
    await scanned();
    fireEvent.change(scope(), { target: { value: 'saved' } });
    await waitFor(() => expect(listedWords()).toEqual(['casa', 'lejos']));
    expect(screen.queryByRole('combobox', { name: 'Order' })).toBeNull();
    expect(document.querySelector('.vb-band-line')).toBeNull();
  });

  it('forgets the saved words of the book', async () => {
    await openPanel();
    await scanned();
    fireEvent.click(screen.getByText('Forget in book'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(0));
    expect(vocabulary.level('es', 'lejos')).toBe(2);
  });

  it('undoes "Forget in book" except for a word changed since', async () => {
    await saveWords([{ word: 'perro', level: 2 }]);
    await openPanel();
    await scanned();
    fireEvent.click(screen.getByText('Forget in book'));
    await waitFor(() => expect(vocabulary.level('es', 'perro')).toBe(0));
    await vocabulary.set('es', [{ word: 'casa', level: 2 }]);
    await toasts.value.find((t) => t.kind === 'undo')?.undo?.();
    expect(vocabulary.level('es', 'casa')).toBe(2);
    expect(vocabulary.level('es', 'perro')).toBe(2);
  });

  it('starts with all statuses when another book is opened', async () => {
    // casas is a form of casa, so it shows casa's level and is listed with it (F1.2).
    forms.learn('es', 'casas', 'casa');
    await openPanel();
    await scanned();
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa']));
    // Two forms of one word: one row, counted once.
    expect(row('casa').querySelector('.vb-row-forms')?.textContent).toContain('casas');
    expect(filterButton('Learning').textContent?.replace(/\D/g, '')).toBe('1');
    await act(() => {
      panel.value = null;
      bookSignal.value = { ...fakeBook, title: 'Another', textBlocks: async () => ['El gato duerme.'] };
    });
    await act(() => {
      panel.value = 'vocab';
    });
    await waitFor(() => expect(listedWords()).toEqual(['duerme', 'el', 'gato']));
    expect(allLevelsListed()).toBe(true);
  });

  it('shows a sentence of a word in its peek, and its meaning in its entry, which offers to look it up again when it failed', async () => {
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
    const met = await screen.findByText('casa', { selector: '.vb-peek-sentence .vb-met' });
    expect(met.closest('.vb-peek-sentence')?.textContent).toBe('La casa es grande.');
    // The next sentence holds the other form.
    fireEvent.click(screen.getByRole('button', { name: 'Next sentence' }));
    await screen.findByText('casas', { selector: '.vb-peek-sentence .vb-met' });
    fireEvent.click(screen.getByRole('button', { name: 'Open entry' }));
    // An inflected form shows its dictionary form's meaning.
    await waitFor(() => expect(document.querySelector('.vb-entry-meaning')?.textContent).toContain('house · noun'));
    expect(lookupWord).toHaveBeenLastCalledWith('es', 'casa', { fresh: false, signal: expect.any(AbortSignal) });
    // A meaning found reads alone, as in the locked mockup.
    expect(screen.queryByText('Look up again')).toBeNull();
    vi.mocked(lookupWord).mockResolvedValue({ ok: false, reason: 'offline' });
    fireEvent.click(screen.getByRole('button', { name: /Vocabulary/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open entry' }));
    fireEvent.click(await screen.findByText('Look up again'));
    await waitFor(() => expect(lookupWord).toHaveBeenLastCalledWith('es', 'casa', { fresh: true, signal: expect.any(AbortSignal) }));
  });
});

describe('VocabPanel with names', () => {
  beforeEach(async () => {
    const { addName } = await import('../src/app/corrections');
    await saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    addName('es', 'Perro', 'perro');
  });

  afterEach(async () => {
    const { corrections } = await import('../src/app/corrections');
    const { setCorrections } = await import('../src/text/corrections');
    localStorage.removeItem('hilight-corrections');
    corrections.value = {};
    setCorrections('es', null);
    modal.value = null;
  });

  it('leaves names out of the saved words, keeps their level, and says how many were set aside', async () => {
    await openPanel();
    expect(listedWords()).toEqual(['casa']);
    expect(vocabulary.level('es', 'perro')).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: '1 name set aside' }));
    expect(modal.value).toBe('settings');
  });

  it('leaves names out of the words of the book and their number', async () => {
    bookSignal.value = fakeBook;
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(9));
    expect(listedWords()).not.toContain('perro');
    expect(listedWords()).toContain('come');
  });

  it('shows no names line when there are none', async () => {
    const { removeName } = await import('../src/app/corrections');
    removeName('es', 'perro', 'perro');
    await openPanel();
    expect(screen.queryByRole('button', { name: /set aside/ })).toBeNull();
  });
});

describe('finding names from the vocabulary panel', () => {
  it('offers "Find names in this book" for an open Chinese book, opening Settings, and not for another language', async () => {
    language.value = 'zh';
    bookSignal.value = { ...fakeBook, language: 'zh', textBlocks: async () => [] };
    modal.value = null;
    await openPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Find names in this book' }));
    expect(modal.value).toBe('settings');
    modal.value = null;
    await act(() => {
      language.value = 'es';
    });
    expect(screen.queryByRole('button', { name: 'Find names in this book' })).toBeNull();
  });
});

describe('the status filters and Forget all', () => {
  beforeEach(() => saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }, { word: 'gato', level: 2 }]));

  it('name each status with the number of words listed with it', async () => {
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(3));
    // The number first, as in "109 known" (design rule 4).
    expect(filterButton('Unknown').textContent).toBe('0 Unknown');
    expect(filterButton('Learning').textContent).toBe('1 Learning');
    expect(filterButton('Known').textContent).toBe('2 Known');
    // The counts follow the search.
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'per' } });
    await waitFor(() => expect(filterButton('Known').textContent).toBe('1 Known'));
  });

  it('asks before forgetting all words, and Cancel forgets nothing', async () => {
    await openPanel();
    openMenu();
    // The question is said from a live region that is in the menu before it is asked.
    const region = document.querySelector('#vocab-menu .vocab-forget [aria-live]')!;
    expect(region.textContent).toBe('');
    fireEvent.click(screen.getByText('Forget all'));
    expect(document.querySelector('.vocab-forget-question')?.textContent?.trim()).toBe('Set all 3 words back to unknown?');
    await waitFor(() => expect(region.textContent).toBe('Set all 3 words back to unknown?'));
    expect(document.querySelector('#vocab-menu .vocab-forget [aria-live]')).toBe(region);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Cancel'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cancel' }));
    expect(screen.queryByRole('menuitem', { name: 'Yes, forget' })).toBeNull();
    expect(vocabulary.saved('es')).toHaveLength(3);
    await waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe('Forget all'));
    // The menu stayed open throughout.
    expect(screen.getByRole('button', { name: 'More' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('closes the menu after "Yes, forget" and leaves the focus on its button', async () => {
    await openPanel();
    forgetAll();
    await waitFor(() => expect(vocabulary.saved('es')).toEqual([]));
    const more = screen.getByRole('button', { name: 'More' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    await waitFor(() => expect(document.activeElement).toBe(more));
  });

  it('takes the question back after a few seconds', async () => {
    vi.useFakeTimers();
    try {
      await openPanel();
      fireEvent.click(screen.getByText('Forget all'));
      expect(screen.getByRole('menuitem', { name: 'Yes, forget' })).toBeTruthy();
      await act(() => void vi.advanceTimersByTime(5000));
      expect(screen.queryByRole('menuitem', { name: 'Yes, forget' })).toBeNull();
      expect(screen.getByText('Forget all')).toBeTruthy();
      expect(vocabulary.saved('es')).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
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
    // The filters and buttons, the interface's own, keep their direction.
    expect(document.querySelector('.vocab-filters')?.closest('[dir]')).toBeNull();
    expect(document.querySelector('.vb-row-word')?.getAttribute('lang')).toBe('es');
  });
});

describe('the More menu of the vocabulary panel', () => {
  beforeEach(() => saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]));

  it('holds Back up, Import and the two Forget buttons, and closes with Escape without closing the panel', async () => {
    await openPanel();
    const more = screen.getByRole('button', { name: 'More' });
    const menu = document.getElementById('vocab-menu')!;
    expect(more.getAttribute('aria-controls')).toBe('vocab-menu');
    expect(menu.classList.contains('open')).toBe(false);
    for (const name of ['Back up', 'Import', 'Forget in book', 'Forget all']) expect(menu.textContent).toContain(name);
    for (const name of [/Back up/, /Import/, /Forget/]) expect(screen.getAllByText(name).every((element) => menu.contains(element))).toBe(true);
    openMenu();
    expect(menu.classList.contains('open')).toBe(true);
    (screen.getByText('Forget all') as HTMLButtonElement).focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(menu.classList.contains('open')).toBe(false));
    expect(document.activeElement).toBe(more);
    expect(panel.value).toBe('vocab');
  });

  it('closes when a click lands outside it, and a menu item closes it too', async () => {
    await openPanel();
    openMenu();
    const menu = document.getElementById('vocab-menu')!;
    fireEvent.click(document.body);
    await waitFor(() => expect(menu.classList.contains('open')).toBe(false));
    openMenu();
    const input = document.querySelector('.vocab-import-input') as HTMLInputElement;
    const chooser = vi.spyOn(input, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('menuitem', { name: /Import/ }));
    expect(chooser).toHaveBeenCalled();
    await waitFor(() => expect(menu.classList.contains('open')).toBe(false));
  });
});

describe('the More menu of the vocabulary panel, from the keyboard', () => {
  beforeEach(() => saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]));

  it('opens on its first item; the arrows, Home and End move; Escape and Tab close it and give focus back to its button', async () => {
    await openPanel();
    const more = screen.getByRole('button', { name: 'More' });
    const menu = document.getElementById('vocab-menu')!;
    more.focus();
    // Enter or Space on a button: a click without a pointer (detail 0).
    fireEvent.click(more, { detail: 0 });
    await waitFor(() => expect(menu.classList.contains('open')).toBe(true));
    const name = () => document.activeElement?.textContent?.trim();
    await waitFor(() => expect(name()).toBe('Back up'));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(name()).toBe('Import');
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(name()).toBe('Forget all');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(name()).toBe('Back up');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(name()).toBe('Forget all');
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(name()).toBe('Back up');
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(menu.classList.contains('open')).toBe(false));
    expect(document.activeElement).toBe(more);
    // The down arrow on the button opens it too; Tab closes it.
    fireEvent.keyDown(more, { key: 'ArrowDown' });
    await waitFor(() => expect(name()).toBe('Back up'));
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    await waitFor(() => expect(menu.classList.contains('open')).toBe(false));
    expect(document.activeElement).toBe(more);
  });
});

describe('a backup made from the panel', () => {
  it('says which file it saved and how many words, phrases and notes it holds', async () => {
    await saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    URL.createObjectURL = vi.fn(() => 'blob:backup');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await openPanel();
    fireEvent.click(screen.getByRole('menuitem', { name: /Back up/, hidden: true }));
    await waitFor(() => expect(toasts.value.some((t) => t.kind === 'notice')).toBe(true));
    click.mockRestore();
    const notice = toasts.value.find((t) => t.kind === 'notice')!.message;
    expect(notice).toMatch(/^hilight-backup-\d{4}-\d{2}-\d{2}\.json holds \d+ words, \d+ phrases? and \d+ notes?\.$/);
    expect(notice).toContain(' words,');
  });
});

describe('a word row', () => {
  it('shows the word in its own mark', async () => {
    await saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(2));
    const casa = rowWord('casa');
    const perro = rowWord('perro');
    expect(casa.matches('.level-mark[data-level="1"]')).toBe(true);
    expect(perro.matches('.level-mark[data-level="2"]')).toBe(true);
  });
});

describe('the status filters with the reader\'s levels', () => {
  const FOUR = parseLevels([
    { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
    { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
    { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
    { id: 2, name: 'Known', color: 'green', style: 'none' },
  ]);
  beforeEach(async () => {
    levels.value = FOUR;
    // "gato" is at 4, which this configuration lacks: listed, counted and badged as "Useful nouns".
    await saveWords([{ word: 'casa', level: 1 }, { word: 'mesa', level: 3 }, { word: 'gato', level: 4 }, { word: 'perro', level: 2 }]);
  });
  afterEach(() => void (levels.value = DEFAULT_LEVELS));

  it('are one per level, known first and then the furthest along, each with its count; a second tap lists every level again', async () => {
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(4));
    const group = screen.getByRole('group', { name: 'Show words at level' });
    expect([...group.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['1 Known', '2 Useful nouns', '1 Learning', '0 Unknown']);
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
    fireEvent.click(await screen.findByRole('button', { name: 'Open entry' }));
    await waitFor(() => expect(document.querySelector('.vb-entry')).not.toBeNull());
    expect(document.querySelector('.vb-family')).toBeNull();
    expect(screen.queryByText('Family', { selector: 'h4' })).toBeNull();
  });
});
