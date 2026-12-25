import { cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import type { LookupResult } from '../src/types';

/** The signal of each lookup started, by word; the lookups never answer. */
const signals = new Map<string, AbortSignal | undefined>();
vi.mock('../src/dictionary/lookup', () => ({
  lookupWord: (_language: string, word: string, options: { signal?: AbortSignal } = {}) => {
    signals.set(word, options.signal);
    return new Promise<LookupResult>(() => {});
  },
  fetchLemmas: (_language: string, words: string[], options: { signal?: AbortSignal } = {}) => {
    signals.set(`lemma:${words.join(' ')}`, options.signal);
    return new Promise(() => {});
  },
}));

const { defineWord, retryDefinition } = await import('../src/app/open-word');
await import('../src/app/actions');
const { vocabulary } = await import('../src/vocab/vocabulary');
const { definition, language } = await import('../src/app/state');
const { WordSheet } = await import('../src/app/components/vocab/WordSheet');

function span(word: string, parts?: string): HTMLElement {
  const element = document.createElement('span');
  element.className = 'hl-word';
  element.dataset.word = word;
  if (parts) element.dataset.parts = parts;
  element.textContent = word;
  document.body.replaceChildren(element);
  return element;
}

beforeEach(() => {
  signals.clear();
  definition.value = null;
  language.value = 'nb';
});
afterEach(cleanup);

describe('the popup lookup', () => {
  it('is cancelled when another word is opened', () => {
    defineWord(span('krigsakademiet'));
    const first = signals.get('krigsakademiet');
    expect(first?.aborted).toBe(false);
    defineWord(span('hund'));
    expect(first?.aborted).toBe(true);
    expect(signals.get('hund')?.aborted).toBe(false);
  });

  it('is cancelled when the popup closes', () => {
    defineWord(span('hund'));
    definition.value = null;
    expect(signals.get('hund')?.aborted).toBe(true);
  });

  it('goes on for a word the reader has marked as Learning, which is then left with its definition', async () => {
    await vocabulary.load('nb');
    await vocabulary.set('nb', [{ word: 'katt', level: 0 }]);
    defineWord(span('katt'));
    await vocabulary.set('nb', [{ word: 'katt', level: 1 }]);
    defineWord(span('hund'));
    expect(signals.get('katt')?.aborted).toBe(false);
    expect(signals.get('hund')?.aborted).toBe(false);
  });

  it('is cancelled by a retry, which starts its own', () => {
    defineWord(span('hund'));
    const first = signals.get('hund');
    retryDefinition();
    expect(first?.aborted).toBe(true);
    expect(signals.get('hund')?.aborted).toBe(false);
  });
});

describe('the word entry\'s lookup', () => {
  const props = { language: 'nb', book: null, splitting: 0, note: null, chapterOf: null, onReadThere: () => {}, family: null, backLabel: 'Back to list', onBack: () => {}, onOpenWord: () => {} };
  const group = (word: string) => ({ key: word, words: [{ word, level: 0 as const }] });

  it('is cancelled when the entry shows another word', () => {
    const { rerender } = render(<WordSheet {...props} group={group('hund')} />);
    const first = signals.get('hund');
    rerender(<WordSheet {...props} group={group('katt')} />);
    expect(first?.aborted).toBe(true);
    expect(signals.get('katt')?.aborted).toBe(false);
  });
});
