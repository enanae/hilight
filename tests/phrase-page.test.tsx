// A saved phrase's page in Vocabulary: other forms of it in the open book, each counted as the phrase or not
// (src/app/components/vocab/PhraseSimilar.tsx), and its definition (PhraseDefinitionLine.tsx).
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PhraseDefinitionLine } from '../src/app/components/vocab/PhraseDefinitionLine';
import { PhraseSimilar } from '../src/app/components/vocab/PhraseSimilar';
import { shapesInBook } from '../src/phrases/also-seen';
import { lookUpPhrase } from '../src/phrases/dictionary';
import { phraseStore, type SavedPhrase } from '../src/phrases/store';
import type { Book } from '../src/types';

vi.mock('../src/phrases/also-seen', async (original) => ({ ...(await original<typeof import('../src/phrases/also-seen')>()), shapesInBook: vi.fn() }));
vi.mock('../src/phrases/dictionary', async (original) => ({ ...(await original<typeof import('../src/phrases/dictionary')>()), lookUpPhrase: vi.fn() }));

const SAVED = '2026-12-01T10:00:00.000Z';
const PHRASE: SavedPhrase = { language: 'es', id: 'seas tonto', text: 'seas tonto', words: ['seas', 'tonto'], sentence: 'No seas tonto.', translation: null, book: null, level: 1, saved: SAVED };
const SHAPE = { text: 'era tan tonto', words: ['era', 'tonto'], key: 'ser tonto', sectionIndex: 0, sentence: 'Él era tan tonto como yo.' };
const book = { title: 'Cuentos' } as unknown as Book;

const kept = () => phraseStore.get('es', PHRASE.id)!;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(async () => {
  vi.mocked(shapesInBook).mockResolvedValue([SHAPE]);
  await phraseStore.load('es');
  await phraseStore.put(PHRASE);
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await phraseStore.remove('es', PHRASE.id);
});

describe('other forms of a phrase in the book', () => {
  /** The page follows the saved phrase, as Vocabulary draws it again after each change. */
  function show(row = PHRASE, open: Book | null = book) {
    const page = () => <PhraseSimilar row={phraseStore.get('es', row.id) ?? row} form={row.text} book={open} />;
    const view = render(page());
    return { again: () => view.rerender(page()) };
  }

  it('one counted as the phrase is kept with it, until the reader presses Undo', async () => {
    const { again } = show();
    await screen.findByText('era tan tonto');
    press('Count it as this phrase');
    await screen.findByText('Counted as this phrase');
    await waitFor(() => expect(kept().variants).toMatchObject([{ text: 'era tan tonto', forms: ['ser', 'tonto'] }]));
    again();
    press('Undo');
    await waitFor(() => expect(kept().variants ?? []).toEqual([]));
    again();
    expect(screen.getByRole('button', { name: 'Count it as this phrase' })).toBeTruthy();
  });

  it('one that is not the same is not suggested again, until the reader presses Undo', async () => {
    const { again } = show();
    await screen.findByText('era tan tonto');
    press('Not the same');
    await waitFor(() => expect(kept().notSame).toEqual(['ser tonto']));
    again();
    press('Undo');
    await waitFor(() => expect(kept().notSame ?? []).toEqual([]));
  });

  it('one counted earlier can stop being counted', async () => {
    await phraseStore.put({ ...PHRASE, variants: [{ text: SHAPE.text, words: SHAPE.words, forms: ['ser', 'tonto'], sentence: SHAPE.sentence, added: SAVED }] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Stop counting it' }));
    await waitFor(() => expect(kept().variants ?? []).toEqual([]));
  });

  it('of a phrase not saved yet are shown, with no answer to give', async () => {
    show({ ...PHRASE, id: 'not saved' });
    await screen.findByText('era tan tonto');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText(/Pick a level to save this phrase/)).toBeTruthy();
  });

  it('are said to be none when the book has none or cannot be read, and to need a book when none is open', async () => {
    vi.mocked(shapesInBook).mockResolvedValue([]);
    show();
    await screen.findByText('No other forms of this phrase in this book.');
    cleanup();
    vi.mocked(shapesInBook).mockRejectedValue(new Error('unreadable'));
    show();
    await screen.findByText('No other forms of this phrase in this book.');
    cleanup();
    show(PHRASE, null);
    expect(screen.getByText('Open a book to see other forms of this phrase in it.')).toBeTruthy();
  });
});

describe('the definition of a saved phrase', () => {
  const write = (text: string) => {
    const box = screen.getByRole('textbox', { name: 'Your definition' });
    fireEvent.input(box, { target: { value: text } });
    fireEvent.keyDown(box, { key: 'Enter' });
  };

  it('found in the dictionary is kept with the phrase', async () => {
    vi.mocked(lookUpPhrase).mockResolvedValue({ kind: 'found', definition: { text: 'be silly', from: 'dictionary' } });
    render(<PhraseDefinitionLine row={PHRASE} />);
    press('Get definition');
    await waitFor(() => expect(kept().definition).toMatchObject({ text: 'be silly' }));
  });

  it('that cannot be looked up offline says so, and the reader can write one', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.mocked(lookUpPhrase).mockResolvedValue({ kind: 'offline' });
    render(<PhraseDefinitionLine row={PHRASE} />);
    expect(screen.queryByRole('button', { name: 'Add a definition' })).toBeNull();
    press('Get definition');
    await screen.findByText(/You are offline/);
    press('Add a definition');
    write('be a fool');
    await waitFor(() => expect(kept().definition?.text).toBe('be a fool'));
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it("is replaced by the reader's own, but not by an empty one", async () => {
    const row = { ...PHRASE, definition: { text: 'be silly', from: 'dictionary' } } satisfies SavedPhrase;
    await phraseStore.put(row);
    render(<PhraseDefinitionLine row={row} editable />);
    press('Write your own definition');
    write('  ');
    expect(kept().definition?.text).toBe('be silly');
    press('Write your own definition');
    write('be a fool');
    await waitFor(() => expect(kept().definition?.text).toBe('be a fool'));
  });
});
