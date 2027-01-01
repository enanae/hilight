import { describe, expect, it, vi } from 'vitest';
import { stepBackFrom } from '../src/app/components/vocab/step-back';

const way = { words: ['casa'], phrase: null, wordFromBook: false, phraseFromBook: false };
const panel = { book: null, language: 'es', inColumn: false, goBack: vi.fn() };

describe('the step back in Vocabulary', () => {
  it('leads to the word before, else to the phrase, else to Vocabulary', () => {
    expect(stepBackFrom({ ...way, words: ['casa', 'casita'], wordFromBook: true }, panel).inLastRow).toMatchObject({ label: 'casa', lang: 'es' });
    expect(stepBackFrom({ ...way, phrase: 'a casa' }, panel).inLastRow).toMatchObject({ label: 'a casa', lang: 'es' });
    expect(stepBackFrom(way, panel).inLastRow).toMatchObject({ label: 'Vocabulary', name: 'Back to Vocabulary', lang: undefined });
    expect(stepBackFrom({ ...way, words: [], phrase: 'a casa' }, panel).inLastRow).toMatchObject({ label: 'Vocabulary' });
  });

  it('is left out where Close goes to the same place, the book', () => {
    expect(stepBackFrom({ ...way, wordFromBook: true }, panel)).toEqual({ onPage: null, inLastRow: null });
    expect(stepBackFrom({ ...way, words: [], phrase: 'a casa', phraseFromBook: true }, panel)).toEqual({ onPage: null, inLastRow: null });
  });

  it('is on the page beside the book, where there is no last row', () => {
    expect(stepBackFrom({ ...way, wordFromBook: true }, { ...panel, inColumn: true })).toMatchObject({ onPage: { name: 'Back to Book' }, inLastRow: null });
  });
});
