/**
 * Forgetting saved words, on Settings' Data page (story VT11). It was in Vocabulary's ⋯ menu.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DataPage } from '../src/app/components/settings/DataPage';
import { language, placedMessage, toasts } from '../src/app/state';
import { vocabulary } from '../src/vocab/vocabulary';

beforeEach(async () => {
  language.value = 'es';
  await vocabulary.set('es', vocabulary.saved('es').map((w) => ({ word: w.word, level: 0 })));
  await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
  toasts.value = [];
  placedMessage.value = null;
});

afterEach(() => cleanup());

describe('forgetting words on the Data page', () => {
  it('offers only "Forget all my words" with no book open', () => {
    render(<DataPage onGo={() => {}} />);
    expect(screen.getByText('Sets them back to Unknown. Your books stay.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Forget this book’s words' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Forget all my words' })).toBeTruthy();
  });

  it('asks first, and Cancel forgets nothing', () => {
    render(<DataPage onGo={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forget all my words' }));
    expect(screen.getByText('Set all 2 Spanish words back to Unknown?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Yes, forget' })).toBeNull();
    expect(vocabulary.saved('es')).toHaveLength(2);
  });

  it('forgets every word, says so under the row with Undo, and Undo keeps a word changed since', async () => {
    render(<DataPage onGo={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forget all my words' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, forget' }));
    await waitFor(() => expect(vocabulary.saved('es')).toEqual([]));
    // Said once the change is made, a moment after the words are gone from the list.
    await waitFor(() => expect(placedMessage.value?.message).toBe('2 words were set back to Unknown.'));
    expect(placedMessage.value?.key).toBe('forget');
    await vocabulary.set('es', [{ word: 'casa', level: 2 }]);
    await placedMessage.value?.undo?.();
    expect(vocabulary.level('es', 'casa')).toBe(2);
    expect(vocabulary.level('es', 'perro')).toBe(2);
  });
});
