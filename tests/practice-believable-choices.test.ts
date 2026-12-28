/**
 * Practice's wrong choices are of the answer's own kind and shape, so that only the meaning tells them apart (Ane,
 * 28 Dec 2026: "good options", for words, phrases and grammar, in every language).
 */
import { describe, expect, it } from 'vitest';
import { withPrintedSense } from '../src/app/sentence-help';
import { shortMeaning, threeChoices } from '../src/practice/choices';
import { listedPhraseOptions } from '../src/practice/listed-phrases';
import { entryClass, namesNoWord, ofClass, ownClass, PATTERN_CLASS, PHRASE_CLASS } from '../src/practice/word-class';
import type { Definition, DictionaryEntry } from '../src/types';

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
    expect(entryClass(entryOf('忙', sense('Han character', 'busy')))).toBe('han character');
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
