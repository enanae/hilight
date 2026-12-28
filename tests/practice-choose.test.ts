// @vitest-environment node
// Choose's options (stories CH3 and CH4): words in the same form as the answer, fair beside it and each other.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { parseParadigms, type ParadigmTable } from '../src/forms/paradigms';
import { classKey, meaningsIn, namesNoWord, nearlySame, ofClass, sharesMeaning } from '../src/practice/word-class';
import * as choose from '../src/practice/choose';
import { choosesIn, lookAlike, type Candidate, type ChooseSources, type FormTables } from '../src/practice/choose';

/** The words offered. What stands behind each is looked at in practice-wrong-answer.test.ts. */
const words = (options: readonly Candidate[] | null): string[] | null => options && options.map((option) => option.word);
const formOptions = (...args: Parameters<typeof choose.formOptions>) => words(choose.formOptions(...args));
const unchangingOptions = (...args: Parameters<typeof choose.unchangingOptions>) => words(choose.unchangingOptions(...args));

let table: ParadigmTable;
beforeAll(async () => {
  const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
  table = parseParadigms(readFileSync('tests/fixtures/paradigms-es-sample.txt', 'utf8'));
});

/** The tables of the sample; a printed form's dictionary form from a small list, as the app's form store gives it. */
const LEMMAS: Record<string, string> = { hablaba: 'hablar', vivía: 'vivir', miraba: 'mirar', comía: 'comer', era: 'ser', hallaba: 'hallar', llegaba: 'llegar', casas: 'casa', ventanas: 'ventana', cartas: 'carta', libros: 'libro' };
const tables: FormTables = { language: 'es', of: (w) => table.of(w), formOf: (printed) => LEMMAS[printed] ?? printed, gendered: true };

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
  it('is on in the languages with form tables and in Chinese, Vietnamese and Thai, off elsewhere until a form table comes', () => {
    expect(['es', 'zh', 'zh-Hant', 'vi', 'th'].map(choosesIn)).toEqual([true, true, true, true, true]);
    expect(['fr', 'it', 'pt-BR', 'de', 'nl', 'sv', 'da', 'nb', 'en', 'ru', 'pl', 'fi', 'hi'].every(choosesIn)).toBe(true);
    expect(['ja', 'ko', 'ar', 'tr'].map(choosesIn)).toEqual([false, false, false, false]);
  });

  it('counts one or two letters apart in long words as look-alikes, not short different words', () => {
    expect(lookAlike('hablaba', 'hallaba')).toBe(true);
    expect(lookAlike('casa', 'cosa')).toBe(true);
    expect(lookAlike('era', 'iba')).toBe(false);
    expect(words(choose.pickFair('a', null, [{ word: 'bbbb', lemma: 'bbbb', definition: null }, { word: 'cccc', lemma: 'cccc', definition: null }]))).toEqual(['bbbb', 'cccc']);
  });
});

// Each test parses a whole language's real form table (about a second alone): a busy machine needs more than 5 s.
describe('Choose options from the form tables of story CH8', { timeout: 20_000 }, () => {
  let read: (language: string) => ParadigmTable;
  beforeAll(async () => {
    const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
    const { gunzipSync } = await vi.importActual<{ gunzipSync(bytes: Uint8Array): Uint8Array }>('node:zlib');
    read = (language) => parseParadigms(new TextDecoder().decode(gunzipSync(readFileSync(`public/forms/paradigms.${language}.txt.gz`))));
  });
  /** Tables whose printed words follow the one dictionary word that has them, as the app does where no lemma is known. */
  const tablesOf = (table: ParadigmTable, gendered: boolean): FormTables => ({
    language: '',
    of: (w) => table.of(w),
    formOf: (printed) => {
      const lemmas = table.lemmasOf(printed);
      return lemmas.length === 1 ? lemmas[0]! : printed;
    },
    gendered,
  });

  describe('only words of the answer\'s own kind (Ane, 10 Dec: "diez" beside "andar" and "poder")', () => {
    const classes: Record<string, string> = { diez: 'Numeral', tres: 'Numeral', cinco: 'Numeral', andar: 'Verb', poder: 'Verb', mesa: 'Noun', silla: 'Noun', cama: 'Noun' };
    const classed = (own: string[], book: string[] = []): ChooseSources => ({ ...sources(own, book), classOf: (w) => classes[w] ?? null });
    const spanish = () => ({ ...tablesOf(read('es'), true), infinitiveNouns: true });

    it('never takes a verb\'s or a numeral\'s noun table for a noun', () => {
      // diez, andar and poder all have a masculine noun\'s table ("un diez", "el andar", "el poder").
      expect(formOptions('diez', 'diez', spanish(), classed(['andar', 'poder']), 'x')).toBeNull();
    });

    it('offers a numeral beside numerals, as they are printed', () => {
      expect(unchangingOptions('diez', 'es', classed(['andar', 'tres', 'poder', 'cinco']), 'x', (w) => classes[w] ?? null)?.sort()).toEqual(['cinco', 'tres']);
    });

    it('leaves out an infinitive whose class is not known, where infinitives double as nouns', () => {
      const unknown = { ...sources(['andar', 'poder', 'silla', 'cama']), classOf: (w: string) => (w === 'mesa' ? 'Noun' : null) };
      expect(formOptions('mesa', 'mesa', spanish(), unknown, 'x', 'noun')?.sort()).toEqual(['cama', 'silla']);
    });

    it('never offers a definition nearly the same as the answer, or a letter\'s name (Ane, 10 Dec: oír)', () => {
      expect(nearlySame('to hear', 'I heard it')).toBe(true);
      expect(nearlySame('cupboard', 'small cupboard')).toBe(true);
      expect(nearlySame('a large house', 'a large dog')).toBe(false);
      expect(nearlySame('to hear', 'to have')).toBe(false);
      expect(namesNoWord('The name of the Latin script letter D/d.')).toBe(true);
      expect(namesNoWord('to write a letter')).toBe(false);
      const options = [{ text: 'I heard it', wordClass: 'verb' }, { text: 'The name of the Latin script letter D/d.', wordClass: 'verb' }, { text: 'to run', wordClass: 'verb' }];
      expect(ofClass('verb', options, 'to hear')).toEqual(['to run']);
    });

    it('never offers a definition that lists one of the answer\'s meanings, or of the word\'s other senses (Ane, 10 Dec: deslizar)', () => {
      expect(meaningsIn('to slip (to give discreetly)')).toEqual(['to slip', 'to give discreetly']);
      expect(sharesMeaning('to slip (to give discreetly)', 'to pass, to hand, to slip')).toBe(true);
      expect(sharesMeaning('to slip (to give discreetly)', 'to go up or come up')).toBe(false);
      expect(sharesMeaning('a large house', 'a large dog; a hound')).toBe(false);
      const options = [{ text: 'to pass, to hand, to slip', wordClass: 'verb' }, { text: 'to go up or come up', wordClass: 'verb' }, { text: 'to glide; to skate', wordClass: 'verb' }, { text: 'to eat', wordClass: 'verb' }];
      expect(ofClass('verb', options, 'to slip (to give discreetly)')).toEqual(['to go up or come up', 'to glide; to skate', 'to eat']);
      // The word's other senses count too: deslizar is also "to glide".
      expect(ofClass('verb', options, ['to slip (to give discreetly)', 'to slide, glide'])).toEqual(['to go up or come up', 'to eat']);
    });

    it('names a class the same way whatever the dictionary calls it', () => {
      expect([classKey('Verb'), classKey('num'), classKey('Numeral'), classKey('Proper noun'), classKey('Adverb'), classKey('Past participle')]).toEqual(['verb', 'numeral', 'numeral', 'proper noun', 'adverb', 'adjective']);
      expect(ofClass('noun', [{ text: 'cupboard', wordClass: 'noun' }, { text: 'I know that', wordClass: 'interjection' }, { text: 'maybe, perhaps', wordClass: 'adverb' }, { text: 'table', wordClass: null }])).toEqual(['cupboard']);
    });
  });

  it('puts French verbs saved as printed into the answer\'s form', () => {
    const french = tablesOf(read('fr'), true);
    expect(formOptions('parlait', 'parlait', french, sources(['finissait', 'aimer']), 'x')?.sort()).toEqual(['aimait', 'finissait']);
  });

  it('keeps German nouns to the answer\'s gender, capital and all', () => {
    const german = tablesOf(read('de'), true);
    // Haus is neuter: Kind and Buch fit, Frau does not.
    expect(formOptions('Häuser', 'Haus', german, sources(['Frau', 'Kind', 'Buch']), 'x', 'noun')?.sort()).toEqual(['Bücher', 'Kinder']);
  });

  it('takes first the words that start as the answer does, where the start changes the word before the gap (l’âne, le chat)', () => {
    const french = { ...tablesOf(read('fr'), true), language: 'fr' };
    const own = ['chat', 'livre', 'mur', 'arbre', 'oiseau', 'jardin'];
    expect(formOptions('ami', 'ami', french, sources(own), 'x', 'noun')?.sort()).toEqual(['arbre', 'oiseau']);
    expect(formOptions('chien', 'chien', french, sources(own), 'x', 'noun')?.some((word) => /^[ao]/u.test(word))).toBe(false);
  });

  it('takes any English noun, as English nouns have no gender', () => {
    const english = tablesOf(read('en'), false);
    expect(formOptions('cats', 'cat', english, sources(['dog', 'house']), 'x', 'noun')?.sort()).toEqual(['dogs', 'houses']);
  });

  it('makes no Choose step of a pronoun: han, honom and hans are told apart by grammar, not by meaning', () => {
    const swedish = tablesOf(read('sv'), true);
    expect(formOptions('honom', 'han', swedish, sources(['hon', 'jag', 'vi']), 'x')).toBeNull();
  });

  it('puts Russian verbs into the answer\'s person, without stress marks', () => {
    const russian = tablesOf(read('ru'), true);
    expect(formOptions('говорю', 'говорить', russian, sources(['читать', 'знать']), 'x', 'verb')?.sort()).toEqual(['знаю', 'читаю']);
  });
});
