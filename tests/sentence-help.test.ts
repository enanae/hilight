// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fittingSense, grammarWordSense, ownWords, type SenseLine } from '../src/dictionary/sense-fit';
import { clauseAround, splitAtWord, translationsFrom, wordFromSentence } from '../src/app/sentence-help';
import { entryFittingSentence } from './helpers/entry-fitting-sentence';
import { markedSentence, markedWords, withoutTags } from '../src/translate/marked';
import { kiwiTokens, type KiwiMorpheme } from '../src/text/analysers/korean-kiwi';
import { koreanForms } from '../src/dictionary/korean-particles';
import { hasMeanings } from '../src/dictionary/meanings';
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
    expect(grammarWordSense([{ partOfSpeech: 'Noun', text: 'jug' }, { partOfSpeech: 'Verb', text: 'can, to be able to', of: 'kunnen' }])).toBe(1); // Dutch kan
    expect(grammarWordSense(senses(['Abbreviation', 'min; minute'], ['Determiner', 'my']))).toBe(1); // Swedish min
    expect(grammarWordSense(senses(['Verb', 'to be'], ['Determiner', 'his']))).toBe(-1); // Dutch zijn stays "to be"
    expect(grammarWordSense(senses(['Adverb', 'also']))).toBe(-1);
  });

  it("weighs only the senses of the word the grammar word usually is, never another word's spelled the same", () => {
    // French plus: its own adverb "more", and plaire's "to please" (plus is also plaire's past participle).
    const plus: SenseLine[] = [{ partOfSpeech: 'Adverb', text: 'more, most' }, { partOfSpeech: 'Verb', text: 'to please', of: 'plaire' }];
    expect(grammarWordSense(plus, 'plus')).toBe(-1);
    // Swedish här: the adverb "here", and the rare verb hä.
    expect(grammarWordSense([{ partOfSpeech: 'Adverb', text: 'here' }, { partOfSpeech: 'Verb', text: 'to put', of: 'hä' }], 'här')).toBe(-1);
    // Dutch kan is usually kunnen's form: kunnen's "can" still wins over the noun "jug".
    expect(grammarWordSense([{ partOfSpeech: 'Noun', text: 'jug' }, { partOfSpeech: 'Verb', text: 'can, to be able to', of: 'kunnen' }], 'kunnen')).toBe(1);
    // English why: its own late verb sense "to ask why" is not its grammar job.
    expect(grammarWordSense(senses(['Adverb', 'for what reason'], ['Noun', 'reason'], ['Verb', 'to ask (someone) the question "why?"']), 'why')).toBe(-1);
    // Norwegian dens: its own line "it; that" counts, though its level word is den.
    expect(grammarWordSense(senses(['Noun', 'dens (anatomy)'], ['Pronoun', 'it; that']), 'den')).toBe(1);
  });

  it("reads a grammar word with HiLight's own definitions by them alone (round 8: Hindi का is \"of\", not \"made of\")", () => {
    const ka: SenseLine[] = [
      { partOfSpeech: 'Postposition', text: "of, 's (before a masculine word)", ownSense: true },
      { partOfSpeech: 'Postposition', text: 'made of, consisting of' },
    ];
    expect(fittingSense(ka, { whole: 'a house made of stone', own: ['made'], to: 'en' })).toBe(0);
    // Among its own lines the translation still chooses: Danish i "for" a time.
    const i: SenseLine[] = [
      { partOfSpeech: 'Preposition', text: 'in, inside', ownSense: true },
      { partOfSpeech: 'Preposition', text: 'for (a time: i tre år)', ownSense: true },
      { partOfSpeech: 'Preposition', text: 'during' },
    ];
    expect(fittingSense(i, { whole: 'He lived there for three years.', own: ['for'], to: 'en' })).toBe(1);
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

  it('stands in with a name alone, not with the words beside it', () => {
    expect(wordFromSentence({ whole: 'Hagrid is late.', own: ['Hagrid', 'late'], to: 'en' }, 'Hagrid')).toBe('Hagrid');
    expect(wordFromSentence({ whole: 'The envelope was damp.', own: ['damp'], to: 'en' }, 'húmedo')).toBe('damp');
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
      wordClass: 'noun or number',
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

describe('readings that guard against the translation engine slipping (10 Dec 2026)', () => {
  // Answers recorded from Mozilla's Bergamot esen model, 10 Dec 2026.
  const pasar = senses(['Verb', 'to pass, to hand, to slip'], ['Verb', 'to happen'], ['Verb', 'to spend (time)']);
  const ya = senses(['Adverb', 'already'], ['Conjunction', 'first (something) then (something else)']);

  it('reads the word in its clause first: "Ni que iba a pasar las próximas semanas…" is "spend", though the sentence came back "happen"', () => {
    const whole = 'Not that it was going to happen the next few weeks punctured and pinched by his cousin Dudley.';
    expect(fittingSense(pasar, { whole, own: ['happen'], to: 'en' })).toBe(1);
    expect(fittingSense(pasar, { whole, own: ['happen'], clause: ['spend'], to: 'en' })).toBe(2);
  });

  it('lets a clause that only gained a subject or helping verb say nothing ("passait sur la route": "was on")', () => {
    const passer = senses(['Verb', 'to pass; to go past'], ['Verb', 'to be allowed, accepted']);
    expect(fittingSense(passer, { whole: 'A man passed on the road.', own: ['passed'], clause: ['was', 'on'], to: 'en' })).toBe(0);
  });

  it('checks an empty mark against the translation without the word: ya in "¿ya conocías a Quirrell?" is "already"', () => {
    const parts = { whole: '“Oh, you already knew Quirrell, then?”', to: 'en', without: '“Oh, you know Quirrell, then?”' };
    const read = translationsFrom({ ...parts, word: { words: [], sentence: parts.whole } });
    expect(read.own).toEqual(['already', 'knew']);
    expect(fittingSense(ya, read)).toBe(0);
  });

  it('keeps a grammar word a grammar word when what it adds fits none of its senses (的 in 美味的野草)', () => {
    const de = senses(['Adjective', 'bright; clear'], ['Particle', 'possessive particle']);
    const whole = 'looking for delicious weeds to eat';
    const read = translationsFrom({ whole, to: 'en', without: 'looking for tasty weeds to eat', word: { words: [], sentence: whole } });
    expect(read.own).toEqual(['delicious']);
    expect(fittingSense(de, read)).toBe(1);
  });

  it('lets added words that stand far apart choose a sense, but never be the definition (Danish "end", 23 Dec 2026)', () => {
    const whole = 'Many run a greater financial risk than those who prostitute themselves';
    const read = translationsFrom({ whole, to: 'en', without: 'Many run a greater economic risk than those who sell themselves', word: null });
    expect(read.own).toEqual(['financial', 'prostitute']);
    expect(ownWords(read)).toBeNull();
    expect(fittingSense(senses(['Adjective', 'sharp'], ['Adjective', 'financial']), read)).toBe(1);
  });

  it('measures how far apart added words stand between those that say something (dykkerekspeditionen, 23 Dec 2026)', () => {
    const whole = 'He posted pictures of the diving expedition, which was led by archaeologists';
    expect(ownWords(translationsFrom({ whole, to: 'en', without: 'He posted pictures of, which were led by archaeologists', word: null }))).toBe('diving expedition');
  });

  it('takes the empty mark as it is when the translation without the word adds nothing', () => {
    const whole = 'looking for delicious weeds to eat';
    const read = translationsFrom({ whole, to: 'en', without: whole, word: { words: [], sentence: whole } });
    expect(read).toEqual({ whole, own: [], to: 'en' });
  });

  it('cuts the word\'s clause at the punctuation around it, only when it has words enough', () => {
    const around = splitAtWord('Hagrid se secó las lágrimas, se subió a la moto y le dio una patada.', 'es', (key) => key === 'moto')!;
    expect(clauseAround(around, 'es')).toEqual({ before: 'se subió a la ', after: ' y le dio una patada' });
    expect(clauseAround(splitAtWord('Elle fut placée, et tint ferme.', 'fr', (key) => key === 'tint')!, 'fr')).toBeNull();
    expect(clauseAround(splitAtWord('Ella sabe que pagó su pasaje', 'es', (key) => key === 'pagó')!, 'es')).toBeNull();
  });
});

describe('a word after "muy", "très" or "sehr" (10 Dec 2026)', () => {
  const bajo = senses(['', 'under'], ['Adjective', 'short (of little height)'], ['Adjective', 'low'], ['Preposition', 'under']);

  it('is read as an adjective or adverb: "muy bajo para su edad" is "short", not "under"', () => {
    const around = splitAtWord('Harry había sido siempre flaco y muy bajo para su edad.', 'es', (key) => key === 'bajo')!;
    expect(around.wordClass).toBe('adjective or adverb');
    expect(fittingSense(bajo, null, around.wordClass)).toBe(1);
    // The translation's "too" says nothing of bajo's senses; its class still chooses.
    expect(fittingSense(bajo, { whole: 'Harry had always been skinny and too low for his age.', own: ['too'], to: 'en' }, around.wordClass)).toBe(1);
  });

  it('leaves a word after other words alone, and a word after "más", which also comes before nouns', () => {
    expect(splitAtWord('Lo puso bajo la mesa.', 'es', (key) => key === 'bajo')!.wordClass).toBeUndefined();
    expect(splitAtWord('Quiero más agua.', 'es', (key) => key === 'agua')!.wordClass).toBeUndefined();
  });
});

describe('an entry that only says whose form the word is', () => {
  it('counts as no definition, so the sentence translation stands in (acordarse: "verb form of acordar")', () => {
    const form = { partOfSpeech: 'Verb', text: 'infinitive of acordar combined with se', formOf: true as const, lemma: 'acordar' };
    expect(hasMeanings({ word: 'acordarse', phonetic: '', definitions: [form] })).toBe(false);
    expect(hasMeanings({ word: 'acordarse', phonetic: '', definitions: [form], lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to remember, recall' }] })).toBe(true);
  });
});

describe('a sense the dictionary form adds (manzanas, 10 Dec 2026)', () => {
  it('fits "two blocks away" to manzana\'s "city block", not "apple"', () => {
    const senses = [
      { text: 'apple', partOfSpeech: 'Noun' },
      { text: 'butterfingers', partOfSpeech: 'Noun' },
      { text: 'an area corresponding to 10,000 varas, equivalent to c. 6987 m²', partOfSpeech: 'Noun' },
      { text: 'city block', partOfSpeech: 'Noun' },
    ];
    const whole = 'Every year, Harry stayed with Mrs. Figg, a crazy old woman who lived two blocks away.';
    expect(fittingSense(senses, { whole, own: ['blocks'], to: 'en' })).toBe(3);
  });
});
