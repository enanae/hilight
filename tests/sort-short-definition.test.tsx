import { cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, expect, it, vi } from 'vitest';
import type { Definition } from '../src/types';

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn() }));
vi.mock('../src/app/entry-for-card', () => ({ entryForCard: async (entry: unknown) => entry }));

const { lookupWord } = await import('../src/dictionary/lookup');
const { ShortDefinition } = await import('../src/app/components/sort/sort-parts');

afterEach(cleanup);

async function lineFor(word: string, definition: Definition): Promise<string> {
  vi.mocked(lookupWord).mockResolvedValue({ ok: true, entry: { word, definitions: [definition], sourceUrl: '', source: 'Wiktionary' } } as unknown as Awaited<ReturnType<typeof lookupWord>>);
  const item = { word, sentence: null, moreSentences: [] } as unknown as Parameters<typeof ShortDefinition>[0]['item'];
  const { container } = render(<ShortDefinition item={item} lang="es" class="line" />);
  await waitFor(() => expect(container.textContent).not.toBe(''));
  return container.textContent!;
}

it('gives the definition itself after the form it is of, not the form alone ("ir: va")', async () => {
  expect(await lineFor('ir', { partOfSpeech: 'Verb', text: 'goes, is going', printed: 'va' })).toBe('va: goes, is going');
});

it('gives the definition alone when the card is headed by the form in the sentence', async () => {
  expect(await lineFor('agua', { partOfSpeech: 'Noun', text: 'water: a clear liquid' })).toBe('water');
});

it('gives the definition of an expression after its name, not the name alone ("por: por qué")', async () => {
  expect(await lineFor('por', { partOfSpeech: '', text: 'por qué: why; for what reason', expression: 'por qué' })).toBe('por qué: why; for what reason');
});
