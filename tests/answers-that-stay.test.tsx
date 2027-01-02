import { act, renderHook } from '@testing-library/preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShownDefinition } from '../src/phrases/definition';
import type { SavedPhrase } from '../src/phrases/store';

const { made } = vi.hoisted(() => ({ made: { sentence: false, finishPieces: () => {} } }));

vi.mock('../src/translate/translator', async (original) => ({
  ...(await original<object>()),
  targetLanguage: () => 'en',
  translate: async () => void (made.sentence = true),
  translatePieces: () => new Promise<void>((resolve) => (made.finishPieces = resolve)),
  knownTranslation: () => (made.sentence ? 'He took a decision.' : null),
  knownPiecesTranslation: () => null,
}));
vi.mock('../src/phrases/dictionary-form', async (original) => ({ ...(await original<object>()), dictionaryFormOf: () => 'tomar una decisión', verbFormIn: () => () => null, needsFormTranslation: () => false }));
vi.mock('../src/forms/paradigms', async (original) => ({ ...(await original<object>()), loadParadigms: async () => ({}) }));

const { useInEnglish } = await import('../src/app/components/word-panel/use-in-english');
const { usePhraseForms } = await import('../src/app/components/vocab/use-phrase-forms');

describe('what is shown already stays when the rest of the answer comes', () => {
  beforeEach(() => Object.assign(made, { sentence: false }));

  it('keeps a sentence in English while its bold words are looked for, once the definition is found', async () => {
    const sentences = [[{ text: 'Tomó una decisión.' }]] as unknown as Parameters<typeof useInEnglish>[0];
    const definition = { source: 'Dictionary', text: 'decision' } as ShownDefinition;
    const { result, rerender } = renderHook(({ of }: { of: ShownDefinition | null }) => useInEnglish(sentences, of, 'es', true), { initialProps: { of: null as ShownDefinition | null } });
    await vi.waitFor(() => expect(result.current).toMatchObject({ working: false, all: [{ text: 'He took a decision.' }] }));
    await act(async () => rerender({ of: definition }));
    expect(result.current).toMatchObject({ working: false, all: [{ text: 'He took a decision.' }] });
    const before = result.current.all;
    made.finishPieces();
    // Read anew, so that the bold words are seen.
    await vi.waitFor(() => expect(result.current.all).not.toBe(before));
  });

  it('keeps the phrases of Vocabulary in their dictionary form while it closes', async () => {
    const row = { id: '1', text: 'tomó una decisión' } as SavedPhrase;
    const { result, rerender } = renderHook(({ open }: { open: boolean }) => usePhraseForms(open, 'es', []), { initialProps: { open: true } });
    await act(async () => {});
    await vi.waitFor(() => expect(result.current(row)).toBe('tomar una decisión'));
    rerender({ open: false });
    expect(result.current(row)).toBe('tomar una decisión');
  });
});
