/** Paths through Vocabulary that no other test walks: choosing several words, the reader's lists, and what it opens on. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import type { ReadonlySignal, Signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reader } from '../src/app/book-reader';
import { VocabPanel } from '../src/app/components/VocabPanel';
import { correctionsOf, removeName } from '../src/app/corrections';
import { clickChangesLevel } from '../src/app/level-ring';
import { language, openVocabularyAt, panel, placedMessage, toasts, vocabFilter, vocabularySeek } from '../src/app/state';
import { fetchLemmas, lookupWord } from '../src/dictionary/lookup';
import { phraseStore, type SavedPhrase } from '../src/phrases/store';
import type { Book } from '../src/types';
import { notForMe, setNotForMe } from '../src/vocab/not-for-me';
import { vocabulary } from '../src/vocab/vocabulary';
import { createList, deleteList, wordLists } from '../src/vocab/word-lists';
import { pressesAreDeliberate } from './support/deliberate-press';

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(), fetchLemmas: vi.fn() }));

vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return { reader: { book: signal(null), rtl: signal(false), sectionLengths: signal(null), sectionIndex: signal(0), position: () => null, screenSpan: () => null, placeInSection: () => 0, revealWord: vi.fn() } };
});
vi.mock('../src/app/mark-chapter', () => ({ markChapterKnown: vi.fn() }));
vi.mock('../src/app/open-word', () => ({ retryDefinition: vi.fn() }));

const bookSignal = reader.book as ReadonlySignal<Book | null> as Signal<Book | null>;

const bookOf = (): Book => ({
  title: 'Cuentos',
  author: 'Someone',
  language: 'es',
  toc: [],
  sectionCount: 1,
  section: async (index) => ({ index, html: '', css: '' }),
  textBlocks: async () => ['La casa es grande.', 'El perro come.'],
  resolve: () => null,
  close: () => {},
});

const WORDS = ['casa', 'gato', 'perro'];
const PHRASE: SavedPhrase = { language: 'es', id: 'el perro viejo', text: 'el perro viejo', words: ['el', 'perro', 'viejo'], translation: 'the old dog', sentence: 'Vino el perro viejo.', book: 'Cuentos', level: 1, saved: '2026-11-30T10:00:00.000Z' };

const listed = () => Array.from(document.querySelectorAll('.vb-row-word'), (el) => el.textContent ?? '').sort();
const row = (word: string) => screen.getByText(word, { selector: '.vb-row-word' }).closest('button') as HTMLElement;
const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function openPanel(): Promise<void> {
  render(<VocabPanel />);
  await act(() => void (panel.value = 'vocab'));
}

/** Presses a row of ⋯ beside the search. */
async function pickInMenu(name: string): Promise<void> {
  fireEvent.click(document.querySelector<HTMLElement>('button.vt-more')!);
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

async function showList(name: string): Promise<void> {
  fireEvent.click(button('Show a list'));
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

beforeEach(async () => {
  language.value = 'es';
  bookSignal.value = null;
  panel.value = null;
  vocabFilter.value = 'all';
  vocabularySeek.value = null;
  toasts.value = [];
  placedMessage.value = null;
  vi.mocked(fetchLemmas).mockResolvedValue(new Map());
  vi.mocked(lookupWord).mockResolvedValue({ ok: false, reason: 'not-found' });
  await vocabulary.set('es', WORDS.map((word) => ({ word, level: 1 })));
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  for (const list of wordLists('es')) deleteList('es', list.id);
  for (const name of correctionsOf('es').names) removeName('es', name, name);
  setNotForMe('es', [...notForMe('es')], false);
  await vocabulary.set('es', vocabulary.saved('es').map((w) => ({ word: w.word, level: 0 })));
});

describe('choosing several words', () => {
  const level = (word: string) => vocabulary.level('es', word);

  it('gives the ticked words one level, and Undo gives them back the level they had', async () => {
    await openPanel();
    await pickInMenu('Select');
    expect(button('Give them a level…')).toHaveProperty('disabled', true);
    fireEvent.click(row('casa'));
    fireEvent.click(row('gato'));
    fireEvent.click(row('perro'));
    fireEvent.click(row('perro'));
    expect(screen.getByText('2 selected')).toBeTruthy();
    fireEvent.click(button('Give them a level…'));
    const review = screen.getByRole('dialog', { name: 'Review before saving' });
    expect(within(review).getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    fireEvent.click(within(review).getByRole('button', { name: /^Known/ }));
    fireEvent.click(within(review).getByRole('button', { name: 'Save' }));
    await screen.findByText('2 words are now Known', { selector: '.vb-all-message *' });
    expect([level('casa'), level('gato'), level('perro')]).toEqual([2, 2, 1]);
    expect(screen.queryByText('2 selected')).toBeNull();
    fireEvent.click(button('Undo'));
    await waitFor(() => expect([level('casa'), level('gato')]).toEqual([1, 1]));
  });

  it('ticks every word with Select all, and Cancel leaves them all as they were', async () => {
    await openPanel();
    await pickInMenu('Select');
    fireEvent.click(button('Select all'));
    expect(screen.getByText('3 selected')).toBeTruthy();
    fireEvent.click(button('Give them a level…'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(button('Cancel'));
    expect(screen.queryByText('3 selected')).toBeNull();
    expect(WORDS.map(level)).toEqual([1, 1, 1]);
  });

  it('ignores the ticked words instead, which leaves them out of the list', async () => {
    await openPanel();
    await pickInMenu('Select');
    fireEvent.click(row('gato'));
    fireEvent.click(button('Give them a level…'));
    fireEvent.click(button('Ignore it instead'));
    await screen.findByText('1 word is now ignored', { selector: '.vb-all-message *' });
    await waitFor(() => expect(button('1 word ignored')).toBeTruthy());
  });

  it('forgets the ticks when Vocabulary is closed and opened again', async () => {
    await openPanel();
    await pickInMenu('Select');
    fireEvent.click(row('casa'));
    await act(() => void (panel.value = null));
    await act(() => void (panel.value = 'vocab'));
    expect(screen.queryByText('1 selected')).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Search words' })).toBeTruthy();
  });
});

describe('the lists a reader made', () => {
  it('shows only the words on the list picked, and every word again', async () => {
    createList('es', 'Animals', ['gato', 'perro']);
    await openPanel();
    await showList('Animals');
    expect(listed()).toEqual(['gato', 'perro']);
    await showList('All words');
    expect(listed()).toEqual(WORDS);
  });

  it('shows an Unknown word on its list with no book open, as with one open', async () => {
    createList('es', 'Animals', ['gato', 'oso']);
    await openPanel();
    expect(listed()).toEqual(WORDS);
    await showList('Animals');
    expect(listed()).toEqual(['gato', 'oso']);
    await showList('All words');
    expect(listed()).toEqual(WORDS);
  });

  it('renames the list shown', async () => {
    createList('es', 'Animals', ['gato']);
    await openPanel();
    await showList('Animals');
    await pickInMenu('Rename this list');
    fireEvent.input(screen.getByRole('textbox', { name: 'Name of the list' }), { target: { value: 'Pets' } });
    fireEvent.click(button('Save'));
    expect(wordLists('es').map((list) => list.name)).toEqual(['Pets']);
    expect(screen.queryByRole('textbox', { name: 'Name of the list' })).toBeNull();
    expect(listed()).toEqual(['gato']);
  });

  it('deletes the list shown only once the reader confirms, keeps the levels, and lists every word again', async () => {
    createList('es', 'Animals', ['gato']);
    await openPanel();
    await showList('Animals');
    await pickInMenu('Delete this list');
    fireEvent.click(button('Keep it'));
    expect(wordLists('es')).toHaveLength(1);
    await pickInMenu('Delete this list');
    pressesAreDeliberate();
    fireEvent.click(button('Delete'));
    expect(wordLists('es')).toEqual([]);
    expect(listed()).toEqual(WORDS);
    expect(vocabulary.level('es', 'gato')).toBe(1);
  });
});

describe('what Vocabulary opens on', () => {
  const page = (name: string) => screen.findByRole('dialog', { name });

  beforeEach(() => void (bookSignal.value = bookOf()));

  it('opens the page of a word pressed outside the book, and Back leads to the list', async () => {
    render(<VocabPanel />);
    await act(() => openVocabularyAt('perro'));
    fireEvent.click((await page('perro') && screen.getByRole('button', { name: 'Back to Vocabulary' })));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(panel.value).toBe('vocab');
  });

  it('goes back to the book from a word opened from the word panel, with Back and with Escape', async () => {
    render(<VocabPanel />);
    await act(() => openVocabularyAt('perro', true));
    fireEvent.click((await page('perro') && screen.getByRole('button', { name: 'Close vocabulary' })));
    expect(panel.value).toBeNull();
    await act(() => openVocabularyAt('casa', true));
    await page('casa');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(panel.value).toBeNull();
  });

  it('goes back first to the word a linked word was opened from', async () => {
    render(<VocabPanel />);
    await act(() => openVocabularyAt('perro', true, { word: 'casa', tab: 'history' }));
    fireEvent.click((await page('perro') && screen.getByRole('button', { name: 'Back to casa' })));
    expect((await page('casa') && screen.getByRole('button', { name: 'Close vocabulary' }))).toBeTruthy();
  });

  it('opens the page of a phrase from the phrase panel, saved only once a level is picked, and Back leads to the book', async () => {
    const saved = vi.spyOn(phraseStore, 'put');
    render(<VocabPanel />);
    await act(() => {
      panel.value = 'vocab';
      vocabularySeek.value = { language: 'es', word: PHRASE.text, phraseId: PHRASE.id, phraseRow: { ...PHRASE, level: 0 }, page: true };
    });
    const sheet = await page(PHRASE.text);
    expect(within(sheet).queryByRole('button', { name: 'Forget this phrase' })).toBeNull();
    expect(saved).not.toHaveBeenCalled();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Known' }));
    await waitFor(() => expect(phraseStore.get('es', PHRASE.id)?.level).toBe(2));
    fireEvent.click(screen.getByRole('button', { name: 'Close vocabulary' }));
    expect(panel.value).toBeNull();
    await phraseStore.remove('es', PHRASE.id);
  });
});

it('says so when a level cannot be saved, and leaves the word as it was', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await openPanel();
  vi.spyOn(vocabulary, 'set').mockRejectedValueOnce(new Error('full'));
  const word = screen.getByText('casa', { selector: '.vb-row-word' });
  // A mouse click on a marked word moves it to its next level, for a reader whose clicks mark.
  clickChangesLevel.value = true;
  fireEvent.pointerDown(word, { pointerType: 'mouse', button: 0, pointerId: 1 });
  fireEvent.pointerUp(word, { pointerType: 'mouse', button: 0, pointerId: 1 });
  fireEvent.click(word, { detail: 1 });
  await waitFor(() => expect(toasts.value.map((toast) => toast.message)).toContain('Could not save that change. Please try again.'));
  expect(WORDS.map((word) => vocabulary.level('es', word))).toEqual([1, 1, 1]);
});
