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
  ['Ya casi era de noche en el pueblo.', 'Dumbledore le dejó el Apagador en su testamento.'],
];
const book = { sectionCount: sections.length, textBlocks: async (index: number) => sections[index] ?? [] } as unknown as Book;
const shown = { book: signal<Book | null>(book), sectionIndex: signal(0) };
vi.mock('../src/app/actions', () => ({ reader: shown }));

const { cardSentence, missingSentence } = await import('../src/app/card-sentence');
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

describe('a word the book prints only with a capital, as part of a name (Ane, 10 Dec: el Apagador)', () => {
  it("is shown in that sentence when there is no other, and the card never says the book doesn't have it", async () => {
    shown.sectionIndex.value = 3;
    expect(await cardSentence('apagador', 'es', aborted())).toBe('Dumbledore le dejó el Apagador en su testamento.');
    shown.sectionIndex.value = 0;
    expect(await missingSentence('apagador', 'es', aborted())).toEqual({ why: 'ahead', later: 'Dumbledore le dejó el Apagador en su testamento.' });
  });
});

describe("a card with no sentence from the chapters read says why (Ane, 10 Dec)", () => {
  it('names Sort only when the word was marked there, and offers the first sentence from further on', async () => {
    shown.sectionIndex.value = 0;
    expect(await missingSentence('casi', 'es', aborted())).toEqual({ why: 'ahead', later: 'El perro casi se cae del muro.' });
    localStorage.setItem('hilight-sorted', JSON.stringify({ es: ['casi'] }));
    expect(await missingSentence('casi', 'es', aborted())).toEqual({ why: 'sorted', later: 'El perro casi se cae del muro.' });
  });

  it('is none, said calmly, when the book has no sentence with the word anywhere', async () => {
    shown.sectionIndex.value = 0;
    expect(await missingSentence('ventana', 'es', aborted())).toEqual({ why: 'none', later: null });
  });

  it("reads a chapter that failed once again, and never says none while a chapter can't be read (Ane, 10 Dec: treinta)", async () => {
    let failures = 1;
    const flaky = {
      sectionCount: 3,
      textBlocks: async (index: number) => {
        if (index === 2 && failures-- > 0) throw new Error('NotReadableError');
        return [['Marta abrió la puerta de la casa.'], ['El perro durmió en el jardín.'], ['Tenía treinta años cuando llegó.']][index]!;
      },
    } as unknown as Book;
    shown.book.value = flaky;
    try {
      shown.sectionIndex.value = 0;
      // A chapter that fails once is read again in the same pass.
      expect(await missingSentence('treinta', 'es', aborted())).toEqual({ why: 'ahead', later: 'Tenía treinta años cuando llegó.' });
      const broken = { sectionCount: 2, textBlocks: async (index: number) => (index === 1 ? Promise.reject(new Error('NotReadableError')) : ['Marta abrió la puerta de la casa.']) } as unknown as Book;
      shown.book.value = broken;
      expect(await missingSentence('treinta', 'es', aborted())).toBe(null);
    } finally {
      shown.book.value = book;
    }
  });

  it('says nothing with no book open', async () => {
    shown.book.value = null;
    try {
      expect(await missingSentence('casi', 'es', aborted())).toBe(null);
    } finally {
      shown.book.value = book;
    }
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
