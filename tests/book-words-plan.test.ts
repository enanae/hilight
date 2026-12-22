import { describe, expect, it } from 'vitest';
import { planBookWords } from '../src/app/book-words-plan';
import type { Sitting } from '../src/diary/sittings';
import type { Level } from '../src/types';

const sitting = (book: string, language: string, words: { word: string; to?: Level }[], extra: Partial<Sitting> = {}): Sitting => ({
  id: `${book}-${language}-${words.length}`,
  language,
  book,
  title: book,
  start: 0,
  end: 1,
  startSection: 0,
  endSection: 0,
  words,
  ...extra,
});

const levels = (saved: Record<string, Level>) => (word: string): Level => saved[word] ?? 0;

describe('the words that go with a book whose language was corrected (F3)', () => {
  const sittings = [
    sitting('danish-book', 'es', [{ word: 'til', to: 1 }, { word: 'hus', to: 2 }, { word: 'og' }, { word: 'de', to: 1 }], { bulk: [{ at: 1, level: 2, words: ['jeg'] }], phrases: ['til hus'] }),
    sitting('spanish-book', 'es', [{ word: 'de', to: 2 }], { passed: [{ word: 'no', n: 3 }] }),
    sitting('danish-book', 'da', [{ word: 'kat', to: 1 }]),
  ];
  const input = {
    sittings,
    book: 'danish-book',
    from: 'es',
    levelFrom: levels({ til: 1, hus: 2, de: 1, jeg: 2 }),
    levelTo: levels({ hus: 1 }),
    hasPhrase: (id: string) => id === 'til hus',
  };

  it('takes the words marked in this book in the old language, by hand or all at once, and its phrases', () => {
    const plan = planBookWords(input)!;
    expect(plan.words.sort()).toEqual(['de', 'hus', 'jeg', 'til']);
    expect(plan.phrases).toEqual(['til hus']);
  });

  it('keeps a word met in another book of the old language there too, and the level a word already has in the new one', () => {
    const plan = planBookWords(input)!;
    expect(plan.shared).toEqual(['de']);
    expect(plan.there).toEqual(['hus']);
  });

  it('leaves out words no longer saved, and asks nothing when nothing was marked', () => {
    expect(planBookWords({ ...input, levelFrom: levels({ til: 1 }), hasPhrase: () => false })!.words).toEqual(['til']);
    expect(planBookWords({ ...input, levelFrom: levels({}), hasPhrase: () => false })).toBeNull();
    expect(planBookWords({ ...input, book: 'another-book' })).toBeNull();
  });
});
