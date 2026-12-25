// What Vocabulary says when a list has no rows (src/app/components/vocab/empty-list.tsx), and which words count as
// marked by the reader (marked-filter.ts).
import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyMessage, phraseEmpty } from '../src/app/components/vocab/empty-list';
import { markedAs } from '../src/app/components/vocab/marked-filter';
import { vocabulary } from '../src/vocab/vocabulary';

afterEach(cleanup);

/** The line as the reader sees it. */
const said = (line: ReturnType<typeof phraseEmpty>) => render(<>{line}</>).container.textContent;

describe('a list with no rows', () => {
  it('of phrases says why it is empty', () => {
    expect(said(phraseEmpty(0, 'all', '', false))).toContain('No phrases yet.');
    expect(said(phraseEmpty(3, 'all', 'xyz', false))).toBe('No phrases match “xyz” with these filters.');
    expect(said(phraseEmpty(3, 0, '', false))).toBe('A phrase is saved only once you give it a level, so no phrase is Unknown.');
    expect(said(phraseEmpty(3, 1, '', false))).toBe('No phrases match the current filters.');
  });

  it('of words says why it is empty, with a book open and with none', () => {
    expect(said(emptyMessage(true, { index: null } as never, 0, 'all', ''))).toBe('Listing the words in the book…');
    expect(said(emptyMessage(true, null, 0, 'all', ''))).toContain('No readable words were found in this book.');
    expect(said(emptyMessage(false, null, 0, 'all', '', false))).toContain('No words yet.');
    expect(said(emptyMessage(false, null, 3, 0, '', true))).toBe('Unknown words are not saved in your vocabulary list.');
    expect(said(emptyMessage(false, null, 3, 0, '', false))).toContain('Open a book to browse the unknown words in it.');
    expect(said(emptyMessage(true, null, 3, 'all', 'xyz'))).toBe('No words in this book match “xyz”.');
    expect(said(emptyMessage(false, null, 3, 'all', 'xyz'))).toBe('No words match “xyz”.');
    expect(said(emptyMessage(true, null, 3, 1, 'xyz'))).toBe('No words match “xyz” with these filters.');
    expect(said(emptyMessage(true, null, 3, 1, ''))).toBe('No words match the current filters.');
  });
});

describe('the words listed as marked by the reader', () => {
  it('are those with a level that HiLight did not give', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'gato', level: 2 }]);
    const marked = { 'read-past': new Set(['gato']), 'rest-of-chapter': new Set<string>(), copy: new Set<string>() };
    expect(['casa', 'gato', 'perro'].filter((word) => markedAs(marked, 'you', 'es', word))).toEqual(['casa']);
    expect(['casa', 'gato', 'perro'].filter((word) => markedAs(marked, 'read-past', 'es', word))).toEqual(['gato']);
  });
});
