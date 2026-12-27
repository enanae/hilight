/**
 * Setting saved words back to Unknown, on Settings' page "Reset or delete" (story VT11). It was in Vocabulary's ⋯ menu.
 */
import type { Signal } from '@preact/signals';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reader } from '../src/app/book-reader';
import { SettingsBook } from '../src/app/components/settings/SettingsBook';
import { requestSettingsPlace } from '../src/app/settings-book';
import { language, placedMessage, toasts } from '../src/app/state';
import { pressesAreDeliberate } from './support/deliberate-press';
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
  vi.restoreAllMocks();
  openedBook.value = null;
});

function openReset(): void {
  requestSettingsPlace({ page: 'reset' });
  render(<SettingsBook />);
}
const press = async (name: RegExp) => fireEvent.click(await screen.findByRole('button', { name }));

describe('Reset or delete', () => {
  it('offers only the words of the language with no book open, with how many there are', async () => {
    openReset();
    expect(await screen.findByRole('button', { name: /^All Spanish words\s*2$/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Words in this book/ })).toBeNull();
  });

  it('asks first, and Keep my words forgets nothing', async () => {
    openReset();
    await press(/^All Spanish words/);
    expect(screen.getByText('Set 2 words in Spanish back to Unknown?')).toBeTruthy();
    await press(/^Keep my words$/);
    expect(await screen.findByRole('button', { name: /^All Spanish words/ })).toBeTruthy();
    expect(vocabulary.saved('es')).toHaveLength(2);
  });

  it('takes no press on the red button before the question can have been read', async () => {
    openReset();
    await press(/^All Spanish words/);
    await press(/^Set 2 words to Unknown$/);
    expect(vocabulary.saved('es')).toHaveLength(2);
    expect(screen.getByText('Set 2 words in Spanish back to Unknown?')).toBeTruthy();
  });

  it('greys out the red button for as long as it takes no press', async () => {
    openReset();
    await press(/^All Spanish words/);
    const red = await screen.findByRole('button', { name: /^Set 2 words to Unknown/ });
    expect(red.getAttribute('aria-disabled')).toBe('true');
    await waitFor(() => expect(red.hasAttribute('aria-disabled')).toBe(false));
  });

  it('forgets every word, says so over the row with Undo, and Undo keeps a word changed since', async () => {
    openReset();
    await press(/^All Spanish words/);
    pressesAreDeliberate();
    await press(/^Set 2 words to Unknown$/);
    await waitFor(() => expect(vocabulary.saved('es')).toEqual([]));
    // Said once the change is made, a moment after the words are gone from the list.
    const said = await screen.findByText('2 words were set back to Unknown.');
    expect(said.closest('.reset-row')?.textContent).toContain('All Spanish words');
    await vocabulary.set('es', [{ word: 'casa', level: 2 }]);
    await placedMessage.value?.undo?.();
    expect(vocabulary.level('es', 'casa')).toBe(2);
    expect(vocabulary.level('es', 'perro')).toBe(2);
  });

  it('says so and offers Undo for a language other than the one being read, which has no words left (25 Dec 2026)', async () => {
    await vocabulary.set('fr', [{ word: 'maison', level: 1 }]);
    openReset();
    await press(/^All French words/);
    pressesAreDeliberate();
    await press(/^Set 1 word to Unknown$/);
    const said = await screen.findByText('1 word was set back to Unknown.');
    expect(said.closest('.reset-row')?.textContent).toContain('All French words');
    await press(/^Undo/);
    await waitFor(() => expect(vocabulary.level('fr', 'maison')).toBe(1));
    await vocabulary.set('fr', [{ word: 'maison', level: 0 }]);
  });

  it('asks before the words in the open book are set back, with how many, and leaves the other words', async () => {
    openBook('La casa azul', ['casa', 'azul']);
    openReset();
    await press(/^Words in this book.*1$/);
    expect(await screen.findByText('Set 1 word in “La casa azul” back to Unknown?')).toBeTruthy();
    expect(screen.getByText('They are set to Unknown in your other Spanish books too, because a word has the same level in every book.')).toBeTruthy();
    expect(vocabulary.saved('es')).toHaveLength(2);
    pressesAreDeliberate();
    await press(/^Set 1 word to Unknown$/);
    await waitFor(() => expect(vocabulary.saved('es').map((w) => w.word)).toEqual(['perro']));
  });

  it('has nothing to press when no word in the open book has a level', async () => {
    openBook('El sol', ['sol']);
    openReset();
    await waitFor(() => expect(document.querySelector('.reset-row .fact-row')?.textContent).toMatch(/El sol0$/));
    expect(screen.queryByRole('button', { name: /^Words in this book/ })).toBeNull();
  });

  it('asks before everything is deleted, and Keep everything goes back', async () => {
    openReset();
    await press(/^Delete everything/);
    expect(screen.getByText('You cannot undo this.')).toBeTruthy();
    expect(await screen.findByText(/^Your 2 words, reading log and settings will be deleted\./)).toBeTruthy();
    expect(screen.getByText('You have not backed up yet, so you could not get anything back.')).toBeTruthy();
    await press(/^Keep everything$/);
    expect(await screen.findByRole('button', { name: /^All Spanish words/ })).toBeTruthy();
  });
});
