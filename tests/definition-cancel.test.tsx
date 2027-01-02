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
const { tellFormTable } = await import('../src/forms/tables-in-use');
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

  it('is cancelled by a retry, which starts its own', () => {
    defineWord(span('hund'));
    const first = signals.get('hund');
    retryDefinition();
    expect(first?.aborted).toBe(true);
    expect(signals.get('hund')?.aborted).toBe(false);
  });

  it('is made again when the table of word forms arrives after a form was not found', () => {
    defineWord(span('hunden'));
    definition.value = { ...definition.value!, result: { ok: false, reason: 'not-found' } };
    tellFormTable('de');
    expect(definition.value.result).not.toBeNull();
    tellFormTable('nb');
    expect(definition.value.result).toBeNull();
    expect(signals.get('hunden')?.aborted).toBe(false);
  });

  it('is not made again for a word whose definition is there', () => {
    defineWord(span('hund'));
    const found = { ok: true, entry: { word: 'hund' } } as LookupResult;
    definition.value = { ...definition.value!, result: found };
    tellFormTable('nb');
    expect(definition.value.result).toBe(found);
  });
});

describe('the word entry\'s lookup', () => {
  const props = { language: 'nb', book: null, splitting: 0, note: null, chapterOf: null, onReadThere: () => {}, family: null, back: null, onOpenWord: () => {} };
  const group = (word: string) => ({ key: word, words: [{ word, level: 0 as const }] });

  it('is cancelled when the entry shows another word', () => {
    const { rerender } = render(<WordSheet {...props} group={group('hund')} />);
    const first = signals.get('hund');
    rerender(<WordSheet {...props} group={group('katt')} />);
    expect(first?.aborted).toBe(true);
    expect(signals.get('katt')?.aborted).toBe(false);
  });
});
