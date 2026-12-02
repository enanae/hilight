import { cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordEntry } from '../src/app/components/vocab/WordEntry';
import { forms } from '../src/phrases/forms';
import type { Book } from '../src/types';

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(async () => ({ ok: false, reason: 'not-found' })), fetchLemmas: vi.fn(async () => new Map()) }));

/** A book of one section holding the given blocks. */
function bookOf(blocks: string[]): Book {
  return { sectionCount: 1, textBlocks: async () => blocks } as unknown as Book;
}

afterEach(cleanup);

describe('every sentence of a word\'s entry', () => {
  it('holds the printed forms of a saved dictionary form, each marked, with where it is in the book', async () => {
    forms.learn('es', 'cantaba', 'cantar');
    const book = bookOf(['Ella cantaba sola. Nadie oía.', 'Quiero cantar contigo.']);
    const group = { key: 'cantar', words: [{ word: 'cantar', level: 0 as const }] };
    const { container } = render(<WordEntry group={group} language="es" book={book} splitting={0} position={null} note={null} onReadThere={() => {}} />);
    await waitFor(() => expect(container.querySelectorAll('.vb-sentence-card')).toHaveLength(2));
    const cards = [...container.querySelectorAll('.vb-sentence-card')];
    expect(cards.map((card) => card.querySelector('.vb-sentence-text')?.textContent)).toEqual(['Ella cantaba sola.', 'Quiero cantar contigo.']);
    expect(cards.map((card) => card.querySelector('.vb-met')?.textContent)).toEqual(['cantaba', 'cantar']);
    expect(cards[0]!.querySelector('.vb-sentence-meta')?.textContent).toMatch(/^cantaba · \d+% into the book/);
  });

  it('lists as met the forms its sentences mark, most frequent first, before the forms not met', async () => {
    forms.learn('es', 'bailaba', 'bailar');
    forms.learn('es', 'bailó', 'bailar');
    const book = bookOf(['Ella bailaba sola. Él bailó. Ellos bailaba mal.']);
    const group = { key: 'bailar', words: [{ word: 'bailar', level: 1 as const }] };
    const { container } = render(<WordEntry group={group} language="es" book={book} splitting={0} position={null} note={null} onReadThere={() => {}} />);
    await waitFor(() => expect(container.querySelectorAll('.vb-sentence-card')).toHaveLength(3));
    const met = [...container.querySelectorAll('.vb-forms-met')].map((item) => item.textContent);
    expect(met).toEqual(['bailaba', 'bailó', 'bailar']);
    const unmet = [...container.querySelectorAll('.vb-forms-unmet')].map((item) => item.textContent);
    expect(unmet).not.toContain('bailaba');
  });
});
