import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { BookCover } from '../src/app/components/BookCover';
import { shelf, shelfOfLanguages } from '../src/app/shelf';
import type { ShelfBook } from '../src/vocab/db';

const book = (id: string, language: string) => ({ id, title: id, author: '', language }) as unknown as ShelfBook;

afterEach(() => {
  cleanup();
  shelf.value = [];
});

describe('a shelf of more than one language (Q9)', () => {
  it('is told apart from a shelf of one language', () => {
    shelf.value = [book('a', 'es'), book('b', 'es')];
    expect(shelfOfLanguages.value).toBe(false);
    shelf.value = [book('a', 'es'), book('b', 'nb')];
    expect(shelfOfLanguages.value).toBe(true);
  });

  it('puts the language under the title on a cover only when given one', () => {
    const { container, rerender } = render(<BookCover title="Niebla" author="" language="es" size="shelf" />);
    expect(container.querySelector('.book-cover-language')).toBeNull();
    rerender(<BookCover title="Niebla" author="" language="es" size="shelf" languageName="Spanish" />);
    const cover = container.querySelector('.book-cover')!;
    expect([...cover.children].map((el) => el.className)).toEqual(['book-cover-title', 'book-cover-language']);
    expect(cover.textContent).toBe('NieblaSpanish');
  });
});
