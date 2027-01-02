/**
 * A practice card's sentence from the book comes from the pages the reader has read, or from those a warm-up is for:
 * never from further on, which may give the story away; and never one where the word is only part of a name (Ane,
 * 10 Dec: casi was shown in "Nick Casi Decapitado", from two chapters ahead).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { signal } from '@preact/signals';
import { openEpub } from '../src/epub/epub';
import type { Book, LookupResult } from '../src/types';
import { readBook } from '../src/vocab/book-scan';
import { examplesInBook } from '../src/vocab/word-examples';

const missing: LookupResult = { ok: false, reason: 'not-found' };
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: async () => missing }));

const sections = [
  ['Marta abrió la puerta de la casa.'],
  ['El perro casi se cae del muro.'],
  ['Habló con delicadeza Nick Casi Decapitado.'],
  ['Ya casi era de noche en el pueblo.', 'Dumbledore le dejó el Apagador en su testamento.'],
];
const book = { title: '', author: '', toc: [], sectionCount: sections.length, textBlocks: async (index: number) => sections[index] ?? [] } as unknown as Book;
const shown = { book: signal<Book | null>(book), sectionIndex: signal(0) };
vi.mock('../src/app/book-reader', () => ({ reader: shown }));

const { cardSentence, formsMet, missingSentence } = await import('../src/app/card-sentence');
const { updateReading } = await import('../src/app/book-reading');
const { recordEncounter } = await import('../src/app/encounters');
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

  it('is one of only two words when the pages read have no better one', async () => {
    const story = [['Estoy cantando.', '¡Zas!'], ['La niña está cantando con su madre.'], ['Está llamando.']];
    shown.book.value = { ...book, textBlocks: async (index: number) => story[index] ?? [], sectionCount: story.length } as unknown as Book;
    try {
      shown.sectionIndex.value = 0;
      expect(await cardSentence('cantando', 'es', aborted())).toBe('Estoy cantando.');
      expect((await formsMet('cantando', 'es')).map((met) => met.sentence)).toEqual(['Estoy cantando.']);
      expect(await cardSentence('zas', 'es', aborted())).toBe('¡Zas!');
      shown.sectionIndex.value = 2;
      expect(await cardSentence('cantando', 'es', aborted())).toBe('La niña está cantando con su madre.');
      expect(await cardSentence('llamando', 'es', aborted())).toBe('Está llamando.');
    } finally {
      shown.book.value = book;
    }
  });

  it('is the two-word one the word was looked up in only when the book has no better one', async () => {
    recordEncounter('es', 'casi', { sentence: 'Casi lloro.', book: 'Otro libro', at: 9 });
    shown.sectionIndex.value = 1;
    expect(await cardSentence('casi', 'es', aborted())).toBe('El perro casi se cae del muro.');
    shown.sectionIndex.value = 0;
    expect(await cardSentence('casi', 'es', aborted())).toBe('Casi lloro.');
  });

  it('is never one where the word is only part of a name', async () => {
    shown.sectionIndex.value = 2;
    expect(await cardSentence('casi', 'es', aborted(), 2)).not.toContain('Nick');
  });
});

describe('a sentence where the word was looked up (Ane, 11 Dec: a warm-up after story 2 showed one from story 6)', () => {
  const titled = { ...book, title: 'Cuentos' } as Book;
  const later = { sentence: 'Ya casi era de noche en el pueblo.', book: 'Cuentos', at: 5 };

  function withTitledBook(test: () => Promise<void>): () => Promise<void> {
    return async () => {
      shown.book.value = titled;
      try {
        await test();
      } finally {
        shown.book.value = book;
      }
    };
  }

  it(
    'is not taken from further on in the open book, even for a warm-up: the pages read give the sentence',
    withTitledBook(async () => {
      recordEncounter('es', 'casi', { ...later, section: 3 });
      shown.sectionIndex.value = 1;
      expect(await cardSentence('casi', 'es', aborted())).toBe('El perro casi se cae del muro.');
      expect(await cardSentence('casi', 'es', aborted(), 2)).toBe('El perro casi se cae del muro.');
      expect((await formsMet('casi', 'es')).map((met) => met.sentence)).toEqual(['El perro casi se cae del muro.']);
    }),
  );

  it(
    'is taken from the section open now or before it in the open book',
    withTitledBook(async () => {
      recordEncounter('es', 'casi', { ...later, section: 3 });
      shown.sectionIndex.value = 3;
      expect(await cardSentence('casi', 'es', aborted())).toBe('Ya casi era de noche en el pueblo.');
    }),
  );

  it(
    'is not taken from the open book when it was kept before its section was',
    withTitledBook(async () => {
      recordEncounter('es', 'casi', later);
      shown.sectionIndex.value = 1;
      expect(await cardSentence('casi', 'es', aborted())).toBe('El perro casi se cae del muro.');
    }),
  );

  it(
    'is taken from another book the reader looked it up in',
    withTitledBook(async () => {
      recordEncounter('es', 'casi', { sentence: 'La niña casi llora de risa.', book: 'Otro libro', at: 6, section: 9 });
      shown.sectionIndex.value = 1;
      expect(await cardSentence('casi', 'es', aborted())).toBe('La niña casi llora de risa.');
    }),
  );
});

describe('a chapter further on that was read to its end (heuristic walkthrough, 28 Dec 2026)', () => {
  const chapter = (sectionIndex: number) => ({ label: `Cuento ${sectionIndex + 1}`, location: { sectionIndex, fragment: null }, children: [] });
  const stories = { ...book, title: 'Cuentos leídos', toc: sections.map((_, i) => chapter(i)) } as unknown as Book;

  it('counts among the chapters read after going back, and one only looked into does not', async () => {
    shown.book.value = stories;
    shown.sectionIndex.value = 0;
    try {
      expect(await cardSentence('casi', 'es', aborted())).toBe(null);
      updateReading(stories, (entry) => ({ ...entry, read: ['3'] }));
      expect(await cardSentence('casi', 'es', aborted())).toBe('Ya casi era de noche en el pueblo.');
      expect((await formsMet('casi', 'es')).map((met) => met.sentence)).toEqual(['Ya casi era de noche en el pueblo.']);
      expect((await missingSentence('perro', 'es', aborted()))?.why).toBe('ahead');
    } finally {
      shown.book.value = book;
    }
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

describe('a word that is in no sentence, only in a heading or a short line (Ane, 27 Dec: "المستوى 1")', () => {
  async function inBook(blocks: string[][], test: () => Promise<void>, title = ''): Promise<void> {
    shown.book.value = { title, author: '', toc: [], sectionCount: blocks.length, textBlocks: async (index: number) => blocks[index] ?? [] } as unknown as Book;
    try {
      await test();
    } finally {
      shown.book.value = book;
    }
  }

  it.each([
    ['ar', 'المستوى', ['لنعد الحيوانات', 'المستوى 1', 'فيل واحد ذاهب لشرب الماء.'], 'المستوى 1'],
    ['es', 'nivel', ['Nivel 1', 'Un elefante va a beber agua.'], 'Nivel 1'],
    ['de', 'tiere', ['Tiere zählen', 'Ein Elefant geht zum Wasser.'], 'Tiere zählen'],
    ['th', 'ระดับ', ['ระดับ 1', 'ช้างหนึ่งตัวกำลังไปดื่มน้ำ'], 'ระดับ 1'],
    ['hi', 'स्तर', ['स्तर 1', 'एक हाथी पानी पीने जा रहा है।'], 'स्तर 1'],
  ])('is shown in that line (%s)', async (language, word, section, line) => {
    await inBook([section], async () => {
      shown.sectionIndex.value = 0;
      expect(await cardSentence(word, language, aborted())).toBe(line);
    });
  });

  it('is shown in a sentence rather than a heading, even when the heading is nearer', async () => {
    await inBook([['El nivel del agua sube.'], ['Nivel 2', 'Otra cosa pasa aquí.']], async () => {
      shown.sectionIndex.value = 1;
      expect(await cardSentence('nivel', 'es', aborted())).toBe('El nivel del agua sube.');
    });
  });

  it('is offered from further on, and never said to be nowhere in the book', async () => {
    await inBook([['Marta abrió la puerta.'], ['Nivel 2', 'Otra cosa pasa aquí.']], async () => {
      shown.sectionIndex.value = 0;
      expect(await cardSentence('nivel', 'es', aborted())).toBe(null);
      expect(await missingSentence('nivel', 'es', aborted())).toEqual({ why: 'ahead', later: 'Nivel 2' });
    });
  });

  it('is shown in the title only when the story has it nowhere', async () => {
    await inBook([['Cuentos del nivel', 'Marta abrió la puerta.'], ['Nivel 2', 'Otra cosa pasa aquí.']], async () => {
      shown.sectionIndex.value = 1;
      expect(await cardSentence('nivel', 'es', aborted())).toBe('Nivel 2');
      expect(await cardSentence('cuentos', 'es', aborted())).toBe('Cuentos del nivel');
    }, 'Cuentos del nivel');
  });

  it('is shown in the heading it was looked up in when no book is open', async () => {
    recordEncounter('es', 'nivel', { sentence: 'Nivel 1', book: 'Cuentos', at: 1, section: 0 });
    shown.book.value = null;
    try {
      expect(await cardSentence('nivel', 'es', aborted())).toBe('Nivel 1');
    } finally {
      shown.book.value = book;
    }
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
      title: '',
      author: '',
      toc: [],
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
      const broken = { title: '', author: '', toc: [], sectionCount: 2, textBlocks: async (index: number) => (index === 1 ? Promise.reject(new Error('NotReadableError')) : ['Marta abrió la puerta de la casa.']) } as unknown as Book;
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

describe('the free books', () => {
  it.each(['ar', 'de', 'ja'])('have a sentence or a line for every word in them (%s)', async (language) => {
    const starter = await openEpub(new Uint8Array(readFileSync(`public/starters/${language}.epub`)));
    const text = { book: starter, language, splitting: 0 };
    const { words } = await readBook(text);
    const all = await examplesInBook(text, () => true);
    const missing = [...words.keys()].filter((word) => !all.examples.has(word) && !all.lastResort.has(word) && !all.lines.has(word));
    // Those only on the title page or in the notes at the end are found when they are looked for on their own.
    for (const word of missing) expect((await examplesInBook(text, (key) => key === word)).lines.has(word), word).toBe(true);
  });
});
