import { describe, expect, it } from 'vitest';
import { fittingSense, grammarWordSense, ownWords, type SenseLine } from '../src/app/sense-fit';
import { entryFittingSentence, splitAtWord } from '../src/app/sentence-help';
import { markedSentence, markedWords, withoutTags } from '../src/translate/marked';
import { kiwiTokens, type KiwiMorpheme } from '../src/text/analysers/korean-kiwi';
import { koreanForms } from '../src/dictionary/korean-particles';
import type { DictionaryEntry } from '../src/types';

const senses = (...lines: [string, string][]): SenseLine[] => lines.map(([partOfSpeech, text]) => ({ partOfSpeech, text }));

describe("the word's own words in the translation, from the engine's alignment", () => {
  // Answers recorded from Mozilla's Bergamot models (esen, zhen) with the word wrapped in <b>, 8 Dec 2026.
  it('reads what the tag wraps', () => {
    expect(markedWords('The envelope was <b>damp</b> and the lyrics were elegant.')).toEqual(['damp']);
    expect(markedWords('Mao <b>was</b> burned <b>by</b> fire.')).toEqual(['was', 'by']);
    expect(markedWords('The hippos were looking for delicious <b></b>weeds to eat.')).toEqual([]);
    expect(markedWords('A translation that lost the tag.')).toBeNull();
  });

  it('marks the word and escapes the rest', () => {
    expect(markedSentence('a < b, ', 'c', ' & d')).toBe('a &lt; b, <b>c</b> &amp; d');
    expect(withoutTags('Who is afraid of <b></b>lions &amp; tigers?')).toBe('Who is afraid of lions & tigers?');
  });
});

describe('the sense that fits the sentence', () => {
  const de = senses(['Adjective', 'bright; clear; distinct'], ['Adjective', 'white; white-coloured'], ['Particle', 'genitive case marker'], ['Particle', 'nominalizer']);
  const whole = 'The hippos were also there, hanging out while looking for delicious weeds to eat.';

  it('gives a word that turned into no word of its own its grammar sense: 的 is the particle', () => {
    expect(fittingSense(de, { whole, own: [], to: 'en' })).toBe(2);
    expect(fittingSense(de, { whole: 'the house of my father', own: ['of'], to: 'en' })).toBe(2);
  });

  it('gives a grammar word its first sense outside the content-word classes when nothing else tells', () => {
    expect(grammarWordSense(senses(['Noun', 'jug'], ['Verb', 'can, to be able to']))).toBe(1); // Dutch kan
    expect(grammarWordSense(senses(['Abbreviation', 'min; minute'], ['Determiner', 'my']))).toBe(1); // Swedish min
    expect(grammarWordSense(senses(['Verb', 'to be'], ['Determiner', 'his']))).toBe(-1); // Dutch zijn stays "to be"
    expect(grammarWordSense(senses(['Adverb', 'also']))).toBe(-1);
  });

  it('counts a conjunction as a grammar sense: Arabic أَنْ in "I love to read" is "that", not the verb "to leave"', () => {
    const an = senses(['Verb', 'to leave, to forsake'], ['Conjunction', 'introduces a verb clause in place of the definite verbal noun']);
    expect(fittingSense(an, { whole: 'I love to read.', own: ['to'], to: 'en' })).toBe(1);
  });

  it('chooses by the words the word turned into: 해 in "Go find the sun" is "sun", not "year"', () => {
    const hae = senses(['Noun', 'year'], ['Noun', 'sun'], ['Noun', 'harm']);
    expect(fittingSense(hae, { whole: 'It was a good year. Go find the sun.', own: ['the', 'sun'], to: 'en' })).toBe(1);
  });

  it('falls back on the whole translation when the word\'s own words say nothing', () => {
    const era = senses(['Noun', 'era, age'], ['Verb', 'to be (essentially or identified as)']);
    expect(fittingSense(era, { whole: 'The handwriting was elegant.', own: null, to: 'en' })).toBe(1);
  });

  it('stands in with the word\'s own words when the dictionary has none', () => {
    expect(ownWords({ whole: 'The envelope was damp.', own: ['damp'], to: 'en' })).toBe('damp');
    expect(ownWords({ whole: 'x', own: [], to: 'en' })).toBeNull();
    expect(ownWords({ whole: 'x', own: null, to: 'en' })).toBeNull();
  });
});

describe('the entry shown with the fitting sense first', () => {
  it("weighs a form's own senses and its dictionary form's together: era in \"was\" is ser's \"to be\"", () => {
    const era: DictionaryEntry = {
      word: 'era',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'era, age' },
        { partOfSpeech: 'Verb', text: 'first/third-person singular imperfect indicative of ser', formOf: true },
      ],
      lemma: 'ser',
      lemmaDefinitions: [
        { partOfSpeech: 'Verb', text: 'to be (essentially or identified as)' },
        { partOfSpeech: 'Verb', text: 'to happen, to take place' },
      ],
    };
    const shown = entryFittingSentence(era, { whole: 'The handwriting was elegant.', own: ['was'], to: 'en' });
    expect(shown.definitions.filter((d) => !d.formOf).map((d) => d.text)).toEqual(['to be (essentially or identified as)', 'era, age']);
    expect(shown.lemmaDefinitions!.map((d) => d.text)).toEqual(['to happen, to take place']);
    expect(entryFittingSentence(era, null)).toBe(era);
  });

  it('cuts the sentence at the word', () => {
    expect(splitAtWord('Nadaban en el estanque.', 'es', (key) => key === 'estanque')).toEqual({
      sentence: 'Nadaban en el estanque.',
      before: 'Nadaban en el ',
      word: 'estanque',
      after: '.',
    });
  });
});

describe("the Korean analyser's head of a word, looked up when the word has none", () => {
  const morphemes = (...pieces: [string, string][]): KiwiMorpheme[] => {
    let position = 0;
    return pieces.map(([str, tag]) => ({ str, tag, position: (position += str.length) - str.length, length: str.length }));
  };

  it('finds 해 under 해님께로, and keeps the word itself as the key', () => {
    const [token] = kiwiTokens('해님께로', morphemes(['해', 'NNG'], ['님', 'XSN'], ['께', 'JKB'], ['로', 'JKB']));
    expect(token).toMatchObject({ lemma: '해님', head: '해' });
  });

  it('gives no head to a word without such a suffix, or to a plural', () => {
    expect(kiwiTokens('사람들은', morphemes(['사람', 'NNG'], ['들', 'XSN'], ['은', 'JX']))[0]!.head).toBeUndefined();
    expect(kiwiTokens('공부했다', morphemes(['공부', 'NNG'], ['하', 'XSV'], ['었', 'EP'], ['다', 'EF']))[0]!.head).toBeUndefined();
  });

  it('leaves the list of particles to particles', () => {
    expect(koreanForms('해님께')).toEqual(['해님']);
  });
});

describe('when the word turned into no word of its own', () => {
  it("never lets the sentence's other words choose: 在 in 你在做什麼 is the progressive, not \"to be alive\"", () => {
    const zai = senses(['', 'to exist'], ['', 'to be alive'], ['', '(used before a verb to indicate an action in progress)']);
    expect(fittingSense(zai, { whole: 'What are you doing?', own: [], to: 'en' })).toBe(2);
    expect(fittingSense(senses(['Noun', 'house'], ['Noun', 'home']), { whole: 'What are you doing?', own: [], to: 'en' })).toBe(-1);
  });
});
