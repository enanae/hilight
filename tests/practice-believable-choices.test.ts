/**
 * Practice's wrong choices are of the answer's own kind and shape, so that only the meaning tells them apart (Ane,
 * 28 Dec 2026: "good options", for words, phrases and grammar, in every language).
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { partnerEntry, withPrintedSense, wordOfEntry } from '../src/app/sentence-help';
import { loadWordPairs } from '../src/forms/word-pairs';
import { loadExpressions } from '../src/phrases/expressions';
import { shortMeaning, threeChoices } from '../src/practice/choices';
import { listedPhraseOptions } from '../src/practice/listed-phrases';
import { entryClass, namesNoWord, ofClass, ownClass, PATTERN_CLASS, PHRASE_CLASS } from '../src/practice/word-class';
import type { Definition, DictionaryEntry } from '../src/types';

const { readdirSync, readFileSync } = await vi.importActual<{ readdirSync(path: string): string[]; readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

const entryOf = (word: string, ...definitions: Definition[]): DictionaryEntry => ({ word, phonetic: '', definitions });
const sense = (partOfSpeech: string, text: string, more: Partial<Definition> = {}): Definition => ({ partOfSpeech, text, ...more });

describe('a word inside a fixed expression', () => {
  const suerte = entryOf('suerte', sense('', 'mala suerte: bad luck', { expression: 'mala suerte' }), sense('Noun', 'luck, fortune'));

  it('is asked by the expression’s meaning without its name, beside the meanings of phrases', () => {
    expect(shortMeaning(suerte, 'es')).toBe('bad luck');
    expect(entryClass(suerte)).toBe(PHRASE_CLASS);
  });

  it('is still a noun where the word itself is asked for', () => {
    expect(ownClass(suerte)).toBe('noun');
  });
});

describe('the text of a choice', () => {
  const shown = (text: string) => shortMeaning(entryOf('x', sense('Noun', text)), 'th');

  it('has no full stop and no capital that only some definitions have', () => {
    expect([shown('dugong.'), shown('A small house; cottage'), shown('To be used.')]).toEqual(['dugong', 'a small house', 'to be used']);
  });

  it('keeps the full stop of a short form, and the capital of a name', () => {
    expect([shown('and so on, etc.'), shown('Paris (a city)'), shown('I know')]).toEqual(['and so on, etc.', 'Paris (a city)', 'I know']);
  });
});

describe('a long definition in a choice', () => {
  const shown = (text: string, language = 'nl') => shortMeaning(entryOf('x', sense('Noun', text)), language);

  it('is the word alone where the rest explains it', () => {
    expect(shown('a chair, a piece of furniture used for sitting, normally portable and having four legs')).toBe('a chair');
    expect(shown('neighbourhood, quarter (a part of a town or a city with its people)')).toBe('neighbourhood, quarter');
  });

  it('is the first few of many words for the same thing, each of them whole', () => {
    expect(shown('to crush, to squash, to crack, to press (down, hard), to push, to squeeze, to mash')).toBe('to crush, to squash, to crack, to press (down, hard)');
  });

  it('stays whole where it is one description, or a sentence that explains an English word', () => {
    const cake = 'a typically multilayered, often round cake with fillings of all kinds';
    const twist = 'if you twist something, you turn one part of it and hold the other part';
    expect([shown(cake), shown(twist, 'en')]).toEqual([cake, twist]);
  });
});

describe('choices of one shape', () => {
  it('sets what a verb means beside what other verbs mean', () => {
    expect(threeChoices('to hug', ['soon', 'behind', 'to eat', 'to sleep'], 'abrazar')?.sort()).toEqual(['to eat', 'to hug', 'to sleep']);
  });

  it('does not offer a compound told by its parts beside plain translations', () => {
    expect(threeChoices('house', ['paper + rest', 'dog', 'cat'], 'casa')?.sort()).toEqual(['cat', 'dog', 'house']);
  });

  it('never offers a definition that names a word of the language instead of a meaning', () => {
    expect(['synonym of anteeksi', 'diminutive of amigo', 'honorific of 있다 (itda)', '【座る】 to sit'].map(namesNoWord)).toEqual([true, true, true, true]);
    expect(['a form of government', 'café owner', 'member of a crew'].map(namesNoWord)).toEqual([false, false, false]);
  });

  it('tells a Chinese character that is a verb from one that is not', () => {
    expect(entryClass(entryOf('忘', sense('Han character', 'to forget')))).toBe('verb');
    expect(entryClass(entryOf('鳥', sense('Han character', 'bird')))).toBe('noun');
  });
});

describe('a grammar pattern and an idiom', () => {
  it('are never offered beside each other', () => {
    const options = [{ text: 'want to (do)', wordClass: PATTERN_CLASS }, { text: 'to hug', wordClass: PHRASE_CLASS }];
    expect([ofClass(PATTERN_CLASS, options), ofClass(PHRASE_CLASS, options)]).toEqual([['want to (do)'], ['to hug']]);
  });

  it('are drawn from the language’s own lists for a reader who has saved only one', async () => {
    const listed = await listedPhraseOptions('es', 60, (items) => [...items]);
    for (const kind of [PATTERN_CLASS, PHRASE_CLASS]) expect(listed.filter((option) => option.wordClass === kind).length).toBe(60);
    expect(listed.filter((option) => /^[~^]/u.test(option.text) || option.text.length > 40)).toEqual([]);
  });

  it('are phrases of everyday sentences, each still in the language’s list with a definition of its own', async () => {
    const languages = readdirSync('src/practice/everyday-phrases').map((file) => file.slice(0, 2));
    expect(languages.length).toBe(20);
    for (const language of languages) {
      const names = readFileSync(`src/practice/everyday-phrases/${language}.txt`, 'utf8').split('\n').filter(Boolean);
      const expressions = await loadExpressions(language);
      expect([language, names.filter((name) => !expressions.has(name) || /^[~^]/u.test(expressions.get(name)!))]).toEqual([language, []]);
      const offered = await listedPhraseOptions(language, 200, (items) => [...items]);
      expect(offered.filter((option) => option.wordClass === PHRASE_CLASS).length, language).toBeGreaterThanOrEqual(40);
    }
  });
});

describe('the definition of the form printed in the sentence', () => {
  it('is asked where it is another kind of word: apposta is "on purpose", not "to affix"', () => {
    const apporre = entryOf('apporre', sense('Verb', 'to affix'));
    const asked = withPrintedSense(apporre, entryOf('apposta', sense('Adverb', 'on purpose')), 'apposta');
    expect([shortMeaning(asked, 'it'), asked.word, asked.definitions[0]?.printed]).toEqual(['on purpose', 'apporre', 'apposta']);
  });

  const era = entryOf('era', sense('Verb', 'was', { ownSense: true }));

  it('is not asked where HiLight has a definition of the verb itself: "to be" for era, not "was"', () => {
    const essere = entryOf('essere', sense('Verb', 'to be', { ownSense: true }));
    expect(withPrintedSense(essere, era, 'era')).toBe(essere);
  });

  it('is asked where the verb has only the dictionary’s: wiegte is "rocked", not "to weigh"', () => {
    const wiegen = entryOf('wiegen', sense('Verb', 'to weigh'));
    expect(shortMeaning(withPrintedSense(wiegen, entryOf('wiegte', sense('Verb', 'rocked', { ownSense: true })), 'wiegte'), 'de')).toBe('rocked');
  });

  it('is the verb’s where the form’s entry says so: يحمل is "to carry", not "carrying"', () => {
    const form: DictionaryEntry = { ...entryOf('يحمل', sense('Verb', 'form of حمل', { formOf: true })), lemma: 'حمل', lemmaDefinitions: [sense('Verb', 'to carry')] };
    const asked = withPrintedSense(entryOf('حمل', sense('Noun', 'carrying'), sense('Verb', 'to carry')), form, 'يحمل');
    expect(asked.definitions.map(({ text, printed }) => [text, printed])).toEqual([['to carry', undefined], ['carrying', undefined]]);
  });
});

describe('a word that has the level of another word', () => {
  beforeAll(() => Promise.all(['es', 'de'].map(loadWordPairs)));
  const asks = (saved: DictionaryEntry, printed: DictionaryEntry, form: string, language = 'es') => {
    const entry = partnerEntry(saved, printed, form, language);
    return entry && [wordOfEntry(entry, saved.word), shortMeaning(entry, language)];
  };
  const abuelo = entryOf('abuelo', sense('Noun', 'grandfather'));

  it('is asked by its own definition: abuela is "grandmother", not abuelo, "grandfather"', () => {
    expect(asks(abuelo, entryOf('abuela', sense('Noun', 'grandmother'), sense('Noun', 'old woman')), 'abuela')).toEqual(['abuela', 'grandmother']);
  });

  it('is asked by its dictionary form where the sentence has another form: chicas is chica, "girl"', () => {
    const chicas = { ...entryOf('chicas', sense('Noun', 'plural of chica', { formOf: true })), lemma: 'chica', lemmaDefinitions: [sense('Noun', 'girl', { of: 'chica' })] };
    expect(asks(entryOf('chico', sense('Noun', 'boy')), chicas, 'chicas')).toEqual(['chica', 'girl']);
  });

  it('leaves the definitions of the other word out', () => {
    const entry = partnerEntry(abuelo, { ...entryOf('abuela', sense('Noun', 'grandmother')), lemma: 'abuelo', lemmaDefinitions: [sense('Noun', 'grandfather')] }, 'abuela', 'es');
    expect([entry?.definitions.map(({ text }) => text), entry?.lemmaDefinitions]).toEqual([['grandmother'], undefined]);
  });

  it('is asked as the saved word where that says the same: "vieja" is viejo, "old"', () => {
    expect(asks(entryOf('viejo', sense('Adjective', 'old')), entryOf('vieja', sense('Adjective', 'old')), 'vieja')).toBeNull();
  });

  it('is asked as the verb where it is its participle: erlaubt is "to allow"', () => {
    expect(asks(entryOf('erlauben', sense('Verb', 'to allow')), entryOf('erlaubt', sense('Adjective', 'allowed')), 'erlaubt', 'de')).toBeNull();
  });

  it('is asked as the saved word in a form of that word: abuelos is abuelo', () => {
    const abuelos = { ...entryOf('abuelos', sense('Noun', 'plural of abuelo', { formOf: true })), lemma: 'abuelo', lemmaDefinitions: [sense('Noun', 'grandfather', { of: 'abuelo' })] };
    expect(asks(abuelo, abuelos, 'abuelos')).toBeNull();
  });
});

describe('the wrong answers beside a phrase', () => {
  const every = 'every month';
  const pool = ['taxi', 'happy new year', 'a lot of', 'in front of', 'guinea pig', 'suddenly', 'fire engine', 'as if'];
  const wrongFor = (right: string, from: readonly string[]) => [0, 1, 2, 3].flatMap((shown) => threeChoices(right, from, 'x', new Set(), shown)!.filter((choice) => choice !== right));

  it('begin with a small word where its definition does: "every month" beside "in front of", not "taxi"', () => {
    expect(wrongFor(every, pool).every((wrong) => ['a lot of', 'in front of', 'suddenly', 'as if'].includes(wrong))).toBe(true);
  });

  it('are of things where its definition is: "magnifying glass" beside "guinea pig", not "as if"', () => {
    expect(wrongFor('magnifying glass', pool).every((wrong) => ['taxi', 'happy new year', 'guinea pig', 'fire engine'].includes(wrong))).toBe(true);
  });

  it('are others where there are too few alike', () => {
    expect(threeChoices(every, ['taxi', 'as if', 'guinea pig'], 'x')).toContain('as if');
  });

  it('do not say the same as each other: "must, have to" and "have to, must"', () => {
    expect(wrongFor('will, be going to', ['must, have to', 'have to, must', 'taxi']).filter((wrong) => wrong === 'taxi')).toHaveLength(4);
  });
});
