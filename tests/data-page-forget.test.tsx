/**
 * Forgetting saved words, on Settings' Data page (story VT11). It was in Vocabulary's ⋯ menu.
 */
import type { Signal } from '@preact/signals';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { reader } from '../src/app/book-reader';
import { DataPage } from '../src/app/components/settings/DataPage';
import { language, placedMessage, toasts } from '../src/app/state';
import type { Book } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

const openedBook = reader.book as Signal<Book | null>;

/** A book of one paragraph with these words, open in the reader. */
function openBook(title: string, words: string[]): void {
  openedBook.value = {
    title,
    author: 'Someone',
    language: 'es',
    sectionCount: 1,
    toc: [],
    section: async (index: number) => ({ index, html: '', css: '' }),
    textBlocks: async () => [words.join(' ')],
    resolve: () => null,
    close: () => {},
  };
}

beforeEach(async () => {
  language.value = 'es';
  await vocabulary.set('es', vocabulary.saved('es').map((w) => ({ word: w.word, level: 0 })));
  await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
  toasts.value = [];
  placedMessage.value = null;
});

afterEach(() => {
  cleanup();
  openedBook.value = null;
});

describe('forgetting words on the Data page', () => {
  it('offers only the words of the language with no book open', () => {
    render(<DataPage onGo={() => {}} />);
    expect(screen.getByText('Your books and notes stay.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Set words in this book to Unknown' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Set all my Spanish words to Unknown' })).toBeTruthy();
  });

  it('asks first, and Keep my words forgets nothing', () => {
    render(<DataPage onGo={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Set all my Spanish words to Unknown' }));
    expect(screen.getByText('Set 2 words in Spanish back to Unknown?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep my words' }));
    expect(screen.queryByRole('button', { name: 'Set 2 words to Unknown' })).toBeNull();
    expect(vocabulary.saved('es')).toHaveLength(2);
  });

  it('forgets every word, says so under the row with Undo, and Undo keeps a word changed since', async () => {
    render(<DataPage onGo={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Set all my Spanish words to Unknown' }));
    fireEvent.click(screen.getByRole('button', { name: 'Set 2 words to Unknown' }));
    await waitFor(() => expect(vocabulary.saved('es')).toEqual([]));
    // Said once the change is made, a moment after the words are gone from the list.
    await waitFor(() => expect(placedMessage.value?.message).toBe('2 words were set back to Unknown.'));
    expect(placedMessage.value?.key).toBe('forget');
    await vocabulary.set('es', [{ word: 'casa', level: 2 }]);
    await placedMessage.value?.undo?.();
    expect(vocabulary.level('es', 'casa')).toBe(2);
    expect(vocabulary.level('es', 'perro')).toBe(2);
  });

  it('asks before the words in the open book are set back, with how many, and leaves the other words', async () => {
    openBook('La casa azul', ['casa', 'azul']);
    render(<DataPage onGo={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Set words in this book to Unknown' }));
    expect(await screen.findByText('Set 1 word in “La casa azul” back to Unknown?')).toBeTruthy();
    expect(vocabulary.saved('es')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Set 1 word to Unknown' }));
    await waitFor(() => expect(vocabulary.saved('es').map((w) => w.word)).toEqual(['perro']));
  });

  it('says so when no word in the open book has a level, with nothing to press but Keep', async () => {
    openBook('El sol', ['sol']);
    render(<DataPage onGo={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Set words in this book to Unknown' }));
    expect(await screen.findByText('You have no words with a level in “El sol”.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /to Unknown$/ })).toBeNull();
  });
});
