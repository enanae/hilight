import { cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordDetail } from '../src/app/components/vocab/WordDetail';
import { forms } from '../src/phrases/forms';
import type { Book } from '../src/types';

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(async () => ({ ok: false, reason: 'not-found' })), fetchLemmas: vi.fn(async () => new Map()) }));

/** A book of one section holding the given blocks. */
function bookOf(blocks: string[]): Book {
  return { sectionCount: 1, textBlocks: async () => blocks } as unknown as Book;
}

afterEach(cleanup);

describe('the word list\'s examples from the book', () => {
  it('include the printed forms of a saved dictionary form, in bold', async () => {
    forms.learn('es', 'cantaba', 'cantar');
    const book = bookOf(['Ella cantaba sola. Nadie oía.', 'Quiero cantar contigo.']);
    const { container } = render(<WordDetail language="es" word="cantar" book={book} hasLemma onLemma={() => {}} />);
    await waitFor(() => expect(container.querySelectorAll('.vb-sentence')).toHaveLength(2));
    const sentences = [...container.querySelectorAll('.vb-sentence')];
    expect(sentences.map((s) => s.textContent)).toEqual(['“Ella cantaba sola.”', '“Quiero cantar contigo.”']);
    expect(sentences.map((s) => s.querySelector('strong')?.textContent)).toEqual(['cantaba', 'cantar']);
  });
});
