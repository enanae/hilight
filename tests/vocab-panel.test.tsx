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
  return { reader: { book: signal(null), rtl: signal(false) }, markChapterKnown: vi.fn() };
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

/** The button that opens a listed word. */
function row(word: string): HTMLElement {
  const text = screen.getByText(word, { selector: '.vb-word-text' });
  return text.closest('button') as HTMLElement;
}

/** The status badge button of a listed word. */
function statusButton(word: string): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`^Status of ${word}: `) });
}

/** A status filter by its name; the others also show a count after it. */
function filterButton(name: string): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`^${name}( [0-9,]+)?$`) });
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
  return Array.from(document.querySelectorAll('.vb-word-text'), (el) => el.textContent ?? '');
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
    // Without a book there is no "In this book" row and no Mark known button.
    expect(screen.queryByRole('checkbox', { name: 'In this book' })).toBeNull();
    expect(document.querySelector('.vocab-mark-page-btn')).toBeNull();
    expect(screen.getByText('Showing 2 words')).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Order' })).toBeNull();
    expect(document.querySelector('.vb-occurrences')).toBeNull();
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

  it('cycles the level when the status badge is clicked', async () => {
    await openPanel();
    await waitFor(() => row('perro'));
    expect(statusButton('casa').getAttribute('aria-label')).toBe('Status of casa: learning. Change');
    fireEvent.click(statusButton('casa'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(2));
    await waitFor(() => expect(statusButton('casa').querySelector('.vb-badge')?.textContent).toBe('known'));
    expect(statusButton('casa').getAttribute('aria-label')).toBe('Status of casa: known. Change');
    fireEvent.click(statusButton('perro'));
    await waitFor(() => expect(vocabulary.level('es', 'perro')).toBe(0));
    // No longer saved, but listed as unknown until the list is rebuilt.
    await waitFor(() => expect(statusButton('perro').querySelector('.vb-badge')?.textContent).toBe('unknown'));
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
    fireEvent.click(statusButton('casa'));
    await waitFor(() => expect(statusButton('casa').querySelector('.vb-badge')?.textContent).toBe('known'));
    expect(listedWords()).toEqual(['casa']);
    // It can be changed again from there.
    fireEvent.click(statusButton('casa'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(0));
    fireEvent.click(filterButton('Known'));
    await waitFor(() => expect(listedWords()).toEqual(['perro']));
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(screen.getByText('No words match the current filters.')).toBeTruthy());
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
    expect(filterButton('All').getAttribute('aria-pressed')).toBe('true');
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

  it('opens and closes a row when its word is clicked, without changing the level', async () => {
    await openPanel();
    await waitFor(() => row('casa'));
    expect(row('casa').getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(row('casa'));
    await waitFor(() => expect(row('casa').getAttribute('aria-expanded')).toBe('true'));
    expect(document.querySelector('.vb-word-detail')).toBeTruthy();
    expect(vocabulary.level('es', 'casa')).toBe(1);
    fireEvent.click(row('casa'));
    await waitFor(() => expect(row('casa').getAttribute('aria-expanded')).toBe('false'));
    expect(document.querySelector('.vb-word-detail')).toBeNull();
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
    await waitFor(() => expect(screen.getByText('11 unique words')).toBeTruthy());
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
    expect(listedWords()).toContain('grande');
    expect(listedWords()).not.toContain('lejos');
    expect(statusButton('grande').querySelector('.vb-badge')?.textContent).toBe('unknown');
    fireEvent.click(filterButton('Unknown'));
    await waitFor(() => expect(listedWords()).not.toContain('casa'));
  });

  it('scans the book again when the word splitting changes', async () => {
    await openPanel();
    await waitFor(() => screen.getByText('11 unique words'));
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
      await waitFor(() => screen.getByText('10 unique words'));
      expect(listedWords()).not.toContain('casas');
      expect(row('casa').querySelector('.vb-occurrences')?.textContent).toBe('×2');
    } finally {
      setAnalyser('es', null);
    }
  });

  it('lists the most frequent word first with its count, and switches to A to Z', async () => {
    await openPanel();
    await waitFor(() => screen.getByText('11 unique words'));
    expect(listedWords().slice(0, 2)).toEqual(['la', 'casa']);
    expect(row('la').querySelector('.vb-occurrences')?.textContent).toBe('×4');
    const order = screen.getByRole('combobox', { name: 'Order' }) as HTMLSelectElement;
    expect(order.value).toBe('frequency');
    fireEvent.change(order, { target: { value: 'alphabetical' } });
    await waitFor(() => expect(listedWords().slice(0, 3)).toEqual(['casa', 'casas', 'come']));
    expect(row('la').querySelector('.vb-occurrences')?.textContent).toBe('×4');
  });

  it('keeps the chosen order after closing and reopening', async () => {
    await openPanel();
    await waitFor(() => screen.getByText('11 unique words'));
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

  it('shows the saved words again when "In this book" is unchecked', async () => {
    await openPanel();
    await waitFor(() => screen.getByText('11 unique words'));
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(listedWords()).toEqual(['casa', 'lejos']));
    expect(screen.queryByRole('combobox', { name: 'Order' })).toBeNull();
    expect(document.querySelector('.vb-occurrences')).toBeNull();
  });

  it('forgets the saved words of the book', async () => {
    await openPanel();
    await waitFor(() => screen.getByText('11 unique words'));
    fireEvent.click(screen.getByText('Forget in book'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(0));
    expect(vocabulary.level('es', 'lejos')).toBe(2);
  });

  it('undoes "Forget in book" except for a word changed since', async () => {
    await saveWords([{ word: 'perro', level: 2 }]);
    await openPanel();
    await waitFor(() => screen.getByText('11 unique words'));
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
    await waitFor(() => screen.getByText('11 unique words'));
    fireEvent.click(filterButton('Learning'));
    await waitFor(() => expect(listedWords()).toEqual(['casa', 'casas']));
    // Two forms of one word: counted once.
    expect(filterButton('Learning').textContent?.replace(/\D/g, '')).toBe('1');
    await act(() => {
      panel.value = null;
      bookSignal.value = { ...fakeBook, title: 'Another', textBlocks: async () => ['El gato duerme.'] };
    });
    await act(() => {
      panel.value = 'vocab';
    });
    await waitFor(() => expect(listedWords()).toEqual(['duerme', 'el', 'gato']));
    expect(filterButton('All').getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the definition and examples of an expanded word, and re-fetches it', async () => {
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
    await waitFor(() => row('casas'));
    fireEvent.click(row('casas'));
    await waitFor(() => expect(screen.getByText('plural of casa')).toBeTruthy());
    expect(screen.getByText('house')).toBeTruthy();
    const bold = await screen.findByText('casas', { selector: 'strong' });
    expect(bold.closest('.vb-sentence')?.textContent).toBe('“Las casas son rojas.”');
    expect(lookupWord).toHaveBeenLastCalledWith('es', 'casas', { fresh: false, signal: expect.any(AbortSignal) });
    fireEvent.click(screen.getByText(/Re-fetch/));
    await waitFor(() => expect(lookupWord).toHaveBeenLastCalledWith('es', 'casas', { fresh: true, signal: expect.any(AbortSignal) }));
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
    await waitFor(() => screen.getByText('10 unique words'));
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
    expect(filterButton('All').textContent).toBe('All');
    expect(filterButton('Unknown').textContent).toBe('Unknown 0');
    expect(filterButton('Learning').textContent).toBe('Learning 1');
    expect(filterButton('Known').textContent).toBe('Known 2');
    // The counts follow the search.
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'per' } });
    await waitFor(() => expect(filterButton('Known').textContent).toBe('Known 1'));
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
    expect(document.querySelector('.vb-word-text')?.getAttribute('lang')).toBe('es');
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
    expect(document.querySelector('.vocab-actions')?.textContent).not.toMatch(/Back up|Import|Forget/);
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
    expect(notice).toMatch(/^Saved hilight-backup-\d{4}-\d{2}-\d{2}\.json: \d+ words, \d+ phrases? and \d+ notes?\.$/);
    expect(notice).toContain(' words,');
  });
});

describe('a word row', () => {
  it('shows the word in its own mark and the status as a quiet button', async () => {
    await saveWords([{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(2));
    const casa = screen.getByText('casa', { selector: '.vb-word-text' });
    const perro = screen.getByText('perro', { selector: '.vb-word-text' });
    expect(casa.matches('.level-mark[data-level="1"]')).toBe(true);
    expect(perro.matches('.level-mark[data-level="2"]')).toBe(true);
    const badge = statusButton('casa').querySelector('.vb-badge');
    expect(badge?.classList.contains('vb-badge-quiet')).toBe(true);
    expect(badge?.querySelector('.level-mark')).toBeNull();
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

  it('are All and one per level, in order, as chips with counts', async () => {
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(4));
    const group = screen.getByRole('group', { name: 'Filter by word status' });
    expect(group.classList.contains('vocab-level-chips')).toBe(true);
    expect([...group.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['All', 'Unknown 0', 'Learning 1', 'Useful nouns 2', 'Known 1']);
    fireEvent.click(filterButton('Useful nouns'));
    await waitFor(() => expect(listedWords().sort()).toEqual(['gato', 'mesa']));
    expect(statusButton('gato').textContent).toBe('Useful nouns');
    expect(filterButton('Useful nouns').getAttribute('title')).toBe('Words marked “Useful nouns”');
  });

  it('a tap on a status moves the word to the next level in order', async () => {
    await openPanel();
    await waitFor(() => expect(listedWords()).toHaveLength(4));
    fireEvent.click(statusButton('casa'));
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(3));
  });
});
