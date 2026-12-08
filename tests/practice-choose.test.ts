// Choose's options (stories CH3 and CH4): words in the same form as the answer, fair beside it and each other.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { parseParadigms, type ParadigmTable } from '../src/forms/paradigms';
import { choosesIn, formOptions, lookAlike, pickFair, unchangingOptions, type ChooseSources, type FormTables } from '../src/practice/choose';

let table: ParadigmTable;
beforeAll(async () => {
  const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
  table = parseParadigms(readFileSync('tests/fixtures/paradigms-es-sample.txt', 'utf8'));
});

/** The tables of the sample; a printed form's dictionary form from a small list, as the app's form store gives it. */
const LEMMAS: Record<string, string> = { hablaba: 'hablar', vivía: 'vivir', miraba: 'mirar', comía: 'comer', era: 'ser', hallaba: 'hallar', llegaba: 'llegar', casas: 'casa', ventanas: 'ventana', cartas: 'carta', libros: 'libro' };
const tables: FormTables = { of: (w) => table.of(w), formOf: (printed) => LEMMAS[printed] ?? printed };

function sources(own: string[], book: string[] = [], definitions: Record<string, string> = {}): ChooseSources {
  return { own, book, definitionOf: (w) => definitions[w] ?? null };
}

describe('Choose options from form tables (Spanish)', () => {
  it('puts the reader\'s own words into the answer\'s form', () => {
    const options = formOptions('hablaba', 'hablar', tables, sources(['vivir', 'mirar']), 'hablar');
    expect(options?.sort()).toEqual(['miraba', 'vivía']);
  });

  it('takes only words whose form is the same for every reading of an ambiguous answer', () => {
    // hablaba is first or third person singular imperfect: ser gives "era" for both, so it fits.
    expect(formOptions('hablaba', 'hablar', tables, sources(['ser', 'vivir']), 'x')?.sort()).toEqual(['era', 'vivía']);
  });

  it('never makes up a form: a word with no table, or of another class, is left out', () => {
    expect(formOptions('hablaba', 'hablar', tables, sources(['vivir', 'casa', 'inventado']), 'hablar')).toBeNull();
  });

  it('tops up from the book with words in the same form, exactly as printed there', () => {
    const options = formOptions('hablaba', 'hablar', tables, sources(['vivir'], ['comía', 'casas', 'hablaba', 'comer']), 'hablar');
    expect(options?.sort()).toEqual(['comía', 'vivía']);
  });

  it('gives nouns the answer\'s gender, so that the article gives nothing away', () => {
    // casa is feminine: libro (masculine) is left out, ventana and carta fit.
    expect(formOptions('casa', 'casa', tables, sources(['libro', 'ventana', 'carta']), 'casa', 'noun')?.sort()).toEqual(['carta', 'ventana']);
    expect(formOptions('casas', 'casa', tables, sources(['libro', 'ventana', 'carta']), 'casa', 'noun')?.sort()).toEqual(['cartas', 'ventanas']);
  });

  it('never offers a look-alike, or two words with the same definition', () => {
    expect(formOptions('hablaba', 'hablar', tables, sources(['hallar', 'vivir', 'mirar']), 'a')?.includes('hallaba')).toBe(false);
    const same = sources(['vivir', 'mirar', 'comer'], [], { vivir: 'to live', mirar: 'to live', comer: 'to eat' });
    const options = formOptions('hablaba', 'hablar', tables, same, 'b')!;
    expect(options).toHaveLength(2);
    expect(options.includes('vivía') && options.includes('miraba')).toBe(false);
  });

  it('is null with fewer than two fair options, so the card goes to Produce', () => {
    expect(formOptions('hablaba', 'hablar', tables, sources(['vivir']), 'hablar')).toBeNull();
    expect(formOptions('hablaba', 'hablar', tables, sources([]), 'hablar')).toBeNull();
  });

  it('keeps the answer\'s capital at the start of a sentence', () => {
    expect(formOptions('Hablaba', 'hablar', tables, sources(['vivir', 'mirar']), 'hablar')?.sort()).toEqual(['Miraba', 'Vivía']);
  });
});

describe('Choose options in languages whose words don\'t change form', () => {
  const classes: Record<string, string> = { 喜欢: 'Verb', 学习: 'Verb', 吃: 'Verb', 朋友: 'Noun', 知道: 'Verb', 看: 'Verb' };
  const classOf = (w: string) => classes[w] ?? null;

  it('takes words of the same class and, in Chinese, the same number of characters', () => {
    expect(unchangingOptions('喜欢', 'zh', sources(['学习', '吃', '朋友', '知道']), 'x', classOf)?.sort()).toEqual(['学习', '知道'].sort());
  });

  it('needs no same length in Vietnamese or Thai', () => {
    expect(unchangingOptions('喜欢', 'vi', sources(['吃', '看']), 'x', classOf)?.sort()).toEqual(['吃', '看'].sort());
  });
});

describe('where Choose is on the path', () => {
  it('is on in Spanish, Chinese, Vietnamese and Thai, off elsewhere until a form table comes', () => {
    expect(['es', 'zh', 'zh-Hant', 'vi', 'th'].map(choosesIn)).toEqual([true, true, true, true, true]);
    expect(['fr', 'de', 'ja', 'nb'].map(choosesIn)).toEqual([false, false, false, false]);
  });

  it('counts one or two letters apart in long words as look-alikes, not short different words', () => {
    expect(lookAlike('hablaba', 'hallaba')).toBe(true);
    expect(lookAlike('casa', 'cosa')).toBe(true);
    expect(lookAlike('era', 'iba')).toBe(false);
    expect(pickFair('a', null, [{ word: 'bbbb', definition: null }, { word: 'cccc', definition: null }])).toEqual(['bbbb', 'cccc']);
  });
});
