/**
 * A practice card's sentence from the book comes from the pages the reader has read, or from those a warm-up is for:
 * never from further on, which may give the story away; and never one where the word is only part of a name (Ane,
 * 10 Dec: casi was shown in "Nick Casi Decapitado", from two chapters ahead).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { signal } from '@preact/signals';
import type { Book, LookupResult } from '../src/types';

const missing: LookupResult = { ok: false, reason: 'not-found' };
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: async () => missing }));

const sections = [
  ['Marta abrió la puerta de la casa.'],
  ['El perro casi se cae del muro.'],
  ['Habló con delicadeza Nick Casi Decapitado.'],
  ['Ya casi era de noche en el pueblo.'],
];
const book = { sectionCount: sections.length, textBlocks: async (index: number) => sections[index] ?? [] } as unknown as Book;
const shown = { book: signal<Book | null>(book), sectionIndex: signal(0) };
vi.mock('../src/app/actions', () => ({ reader: shown }));

const { cardSentence } = await import('../src/app/card-sentence');
const { keysOfSentence, onlyInNames } = await import('../src/text/examples');

const aborted = () => new AbortController().signal;

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
});

describe("a practice card's sentence from the book", () => {
  it('is none when the word comes only after the section open now', async () => {
    shown.sectionIndex.value = 0;
    expect(await cardSentence('casi', 'es', aborted())).toBe(null);
  });

  it('is from the section open now or before it, the nearest first, and never from further on', async () => {
    shown.sectionIndex.value = 2;
    expect(await cardSentence('casi', 'es', aborted())).toBe('El perro casi se cae del muro.');
  });

  it('comes from the pages a warm-up is for only when the pages read have none', async () => {
    shown.sectionIndex.value = 0;
    expect(await cardSentence('casi', 'es', aborted(), 1)).toBe('El perro casi se cae del muro.');
    shown.sectionIndex.value = 1;
    expect(await cardSentence('casi', 'es', aborted(), 3)).toBe('El perro casi se cae del muro.');
  });

  it('is never one where the word is only part of a name', async () => {
    shown.sectionIndex.value = 2;
    expect(await cardSentence('casi', 'es', aborted(), 2)).not.toContain('Nick');
  });
});

describe('a word that stands only in a name', () => {
  it('is one with a capital in mid-sentence, not at the start of the sentence', () => {
    expect(onlyInNames('Habló con delicadeza Nick Casi Decapitado.', 'es', (key) => key === 'casi')).toBe(true);
    expect(onlyInNames('Casi era de noche.', 'es', (key) => key === 'casi')).toBe(false);
    expect(onlyInNames('—Casi era de noche —dijo.', 'es', (key) => key === 'casi')).toBe(false);
    expect(onlyInNames('Nick Casi vio que casi era de noche.', 'es', (key) => key === 'casi')).toBe(false);
  });

  it('is never told by a capital in German, where every noun has one', () => {
    expect(keysOfSentence('Sie ging in das Haus am Fluss.', 'de').get('haus')?.onlyInNames).toBe(false);
  });
});
