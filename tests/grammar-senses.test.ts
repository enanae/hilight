// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { grammarSensesOf, loadGrammarSenses, parseGrammarSenses, useGrammarSenses, withGrammarSenses } from '../src/dictionary/grammar-senses';
import { entryFittingSentence } from './helpers/entry-fitting-sentence';
import { isOwnMeaning, shownLemma } from '../src/app/components/word-panel/senses';
import type { DictionaryEntry } from '../src/types';

const { readFileSync, readdirSync } = await vi.importActual<{
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string): string[];
}>('node:fs');

const DIR = 'src/dictionary/grammar-senses';
const CLASSES = new Set(
  'Conjunction Preposition Postposition Pronoun Article Determiner Adverb Particle Verb Auxiliary Adjective Numeral Interjection Classifier Noun Prefix Suffix Contraction'.split(' '),
).add('Proper noun').add('Helping verb');
/** Grammar words no learner should be shown: the jargon the files promise to leave out. */
const JARGON = /\b(?:nominative|accusative|genitive|dative|clitic|copula|enclitic|proclitic)\b/i;

const wiktionaryDe: DictionaryEntry = {
  word: 'de',
  phonetic: '',
  definitions: [
    { partOfSpeech: 'Article', text: 'plural definite article' },
    { partOfSpeech: 'Pronoun', text: 'nominative plural of den' },
  ],
};

describe('grammar senses', () => {
  it('English shortened forms say both their words: "isn\'t" was "am, are, is", without its "not"', async () => {
    await loadGrammarSenses('en');
    expect(grammarSensesOf('en', "isn't")?.[0]?.text).toBe('is not');
    expect(grammarSensesOf('en', "it's")?.[0]?.text).toBe('it is; it has');
  });

  it('every language file is well formed: three fields, a known word class, lower-case keys, at most 4 uses, plain words', () => {
    const files = readdirSync(DIR).filter((f) => f.endsWith('.txt'));
    expect(files.length).toBeGreaterThanOrEqual(20);
    for (const file of files) {
      const language = file.replace('.txt', '');
      const text = readFileSync(`${DIR}/${file}`, 'utf8');
      const lines = text.split('\n').filter((line) => line.trim() && !line.startsWith('#'));
      for (const line of lines) {
        const fields = line.split('\t');
        expect(fields, `${language}: ${line}`).toHaveLength(3);
        expect(CLASSES.has(fields[1]!), `${language}: ${line}`).toBe(true);
        expect(fields[0], `${language}: ${line}`).toBe(fields[0]!.toLocaleLowerCase(language));
        expect(JARGON.test(fields[2]!), `${language}: ${line}`).toBe(false);
      }
      const senses = parseGrammarSenses(text);
      // Korean writes its particles onto their nouns: only the few a quote mark can cut off stand as words (ko.txt).
      expect(senses.size, language).toBeGreaterThan(['words-ar', 'words-da', 'words-de', 'words-es', 'words-fr', 'words-hi', 'words-id', 'words-it', 'words-nb', 'words-nl', 'words-pt', 'words-ru', 'words-sv', 'words-uk'].includes(language) ? 2 : ['ko', 'words-pl'].includes(language) ? 20 : 100);
      for (const [word, uses] of senses) expect(uses.length, `${language} ${word}`).toBeLessThanOrEqual(4);
    }
  });

  it('keeps an Arabic word\'s own senses of the classes its vowelled entry has (Arabic story check, 18 Dec 2026)', () => {
    useGrammarSenses('ar', 'من\tPreposition\tfrom, of\nمن\tPronoun\twho, whoever\n');
    const who: DictionaryEntry = { word: 'من', phonetic: '', definitions: [{ partOfSpeech: 'Pronoun', text: '(interrogative) who?' }] };
    expect(withGrammarSenses('ar', 'من', who).definitions[0]!.text).toBe('who, whoever');
    const both: DictionaryEntry = { word: 'من', phonetic: '', definitions: [{ partOfSpeech: 'Preposition', text: 'of' }, { partOfSpeech: 'Pronoun', text: 'who?' }] };
    expect(withGrammarSenses('ar', 'من', both).definitions.map((d) => d.text).slice(0, 2)).toEqual(['from, of', 'who, whoever']);
  });

  it('puts the language own senses first and keeps every dictionary sense below them', () => {
    useGrammarSenses('da', 'de\tPronoun\tthey\nde\tArticle\tthe (before an adjective and a noun)\n');
    const entry = withGrammarSenses('da', 'De', wiktionaryDe);
    expect(entry.definitions.map((d) => d.text)).toEqual(['they', 'the (before an adjective and a noun)', 'plural definite article', 'nominative plural of den']);
    expect(entry.definitions[0]!.ownSense).toBe(true);
    // Only once, however often the entry passes through.
    expect(withGrammarSenses('da', 'de', entry)).toBe(entry);
    // The stored entry is left as the dictionary gave it.
    expect(wiktionaryDe.definitions).toHaveLength(2);
  });

  it('an own sense of a verb form names its verb, so the form keeps following the verb ("era": was, of ser)', () => {
    useGrammarSenses('es', 'era\tVerb\twas\n');
    const era: DictionaryEntry = {
      word: 'era',
      phonetic: '',
      lemma: 'ser',
      definitions: [
        { partOfSpeech: 'Noun', text: 'era, age' },
        { partOfSpeech: 'Verb', text: 'first/third-person singular imperfect indicative of ser', formOf: true, lemma: 'ser' },
      ],
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to be', of: 'ser' }],
    };
    const entry = withGrammarSenses('es', 'era', era);
    expect(entry.definitions[0]).toMatchObject({ text: 'was', ownSense: true, of: 'ser' });
    const was = { text: 'was', partOfSpeech: 'Verb', of: 'ser' };
    expect(isOwnMeaning(entry, was)).toBe(false);
    expect(shownLemma(entry, 'era', was)).toBe('ser');
  });

  it('an own sense of a pronoun stays its own, though the dictionary calls the word a form ("de": they)', () => {
    useGrammarSenses('da', 'de\tPronoun\tthey\n');
    const de: DictionaryEntry = { word: 'de', phonetic: '', lemma: 'den', definitions: [{ partOfSpeech: 'Pronoun', text: 'plural of den', formOf: true, lemma: 'den' }] };
    expect(withGrammarSenses('da', 'de', de).definitions[0]!.of).toBeUndefined();
  });

  it('Arabic: a grammar word written without hamza, or with "and" joined before it, has the grammar word\'s senses (15 Dec)', () => {
    useGrammarSenses('ar', 'في\tPreposition\tin, at\nأن\tConjunction\tthat\nمن\tPreposition\tfrom, of\nلم\tParticle\tdid not\n');
    expect(grammarSensesOf('ar', 'فى')?.map((d) => d.text)).toEqual(['in, at']);
    expect(grammarSensesOf('ar', 'ان')?.map((d) => d.text)).toEqual(['that']);
    expect(grammarSensesOf('ar', 'ومن')?.map((d) => d.text)).toEqual(['and from, of']);
    expect(grammarSensesOf('ar', 'فلم')?.map((d) => d.text)).toEqual(['so did not']);
    expect(grammarSensesOf('ar', 'وقت')).toBeNull();
    useGrammarSenses('ar', 'حققت\tVerb\tto achieve\nله\tPreposition\tto him\n');
    expect(grammarSensesOf('ar', 'وحققت')?.map((d) => d.text)).toEqual(['to achieve']);
    expect(grammarSensesOf('ar', 'وله')?.map((d) => d.text)).toEqual(['and to him']);
    useGrammarSenses('ar', 'الذي\tPronoun\twho, which\n');
    expect(grammarSensesOf('ar', 'الذى')?.map((d) => d.text)).toEqual(['who, which']);
  });

  it('leaves a word the file does not have as the dictionary gave it', () => {
    useGrammarSenses('da', 'de\tPronoun\tthey\n');
    const hus: DictionaryEntry = { word: 'hus', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'house' }] };
    expect(withGrammarSenses('da', 'hus', hus)).toBe(hus);
    expect(grammarSensesOf('sv', 'och')).toBeNull();
  });

  it('the sentence translation still chooses among the senses: "de" that turned into "the" is the article', () => {
    useGrammarSenses('da', 'de\tPronoun\tthey\nde\tArticle\tthe (before an adjective and a noun)\n');
    const entry = withGrammarSenses('da', 'de', wiktionaryDe);
    const asThe = entryFittingSentence(entry, { whole: 'the big houses', own: ['the'], to: 'en' });
    expect(asThe.definitions[0]!.text).toBe('the (before an adjective and a noun)');
    const asThey = entryFittingSentence(entry, { whole: 'they came', own: ['they'], to: 'en' });
    expect(asThey.definitions[0]!.text).toBe('they');
  });

  it('Norwegian og is "and", Swedish och is "and", English of is not "from", Japanese の is not an arrow shaft', () => {
    const first = (language: string, word: string) => parseGrammarSenses(readFileSync(`${DIR}/${language}.txt`, 'utf8')).get(word)?.[0]?.text;
    expect(first('nb', 'og')).toBe('and');
    expect(first('sv', 'och')).toBe('and');
    expect(first('en', 'of')).not.toMatch(/^from/);
    expect(first('ja', 'の')).not.toMatch(/arrow/);
  });

  it('Japanese words written in kana have their own short definitions, not the look-alike word Wiktionary gives (Round 5, 14 Dec)', () => {
    const first = (word: string) => parseGrammarSenses(readFileSync(`${DIR}/ja.txt`, 'utf8')).get(word)?.[0]?.text;
    expect(first('たち')).toMatch(/plural/);
    expect(first('さ')).toMatch(/-ness/);
    expect(first('すべて')).toBe('all, everything');
    expect(first('よる')).toMatch(/according to/);
  });
});

describe("a grammar word's own senses and the sentence's translation", () => {
  const av: DictionaryEntry = {
    word: 'av',
    phonetic: '',
    definitions: [
      { partOfSpeech: 'Preposition', text: 'of', ownSense: true },
      { partOfSpeech: 'Preposition', text: 'by', ownSense: true },
      { partOfSpeech: 'Preposition', text: 'from, off', ownSense: true },
      { partOfSpeech: 'Preposition', text: 'of; belonging to' },
    ],
  };

  it('picks the own sense that gives the word the translation turned it into, though "by" says nothing about a content word', () => {
    const translations = { whole: 'The book was written by her.', own: ['by'], to: 'en' };
    expect(entryFittingSentence(av, translations).definitions[0]!.text).toBe('by');
  });

  it('reads the words in brackets as a note, not as the sense', () => {
    const att: DictionaryEntry = {
      word: 'att',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Conjunction', text: 'that', ownSense: true },
        { partOfSpeech: 'Particle', text: 'to (before a verb)', ownSense: true },
      ],
    };
    expect(entryFittingSentence(att, { whole: 'I want to read.', own: ['to'], to: 'en' }).definitions[0]!.text).toBe('to (before a verb)');
    expect(entryFittingSentence(att, { whole: 'He said that it was late.', own: ['that'], to: 'en' }).definitions[0]!.text).toBe('that');
  });

  it('does not let a long reading choose', () => {
    const translations = { whole: 'x', own: ['the', 'man', 'was', 'seen', 'by'], to: 'en' };
    expect(entryFittingSentence(av, translations).definitions[0]!.text).toBe('of');
  });
});

describe('Dutch words made of er, daar, hier or waar and a preposition (24 Dec 2026)', () => {
  it('says what the word means before what it is made of', () => {
    useGrammarSenses('nl', readFileSync('src/dictionary/grammar-senses/nl.txt', 'utf8'));
    const line = { partOfSpeech: 'Adverb', text: 'pronominal adverb form of met + dat; therewith', formOf: true as const, lemma: 'met' };
    const shown = withGrammarSenses('nl', 'daarmee', { word: 'daarmee', phonetic: '', definitions: [line] });
    expect(shown.definitions.map((d) => d.text)).toEqual(['with that', line.text]);
  });
});

describe("Chinese words with HiLight's own definitions (25 Dec 2026)", () => {
  const words = parseGrammarSenses(readFileSync('src/dictionary/grammar-senses/words-zh.txt', 'utf8'));

  it('gives the common sense first, in both scripts', () => {
    for (const land of ['酒店', '帶', '带']) expect(words.get(land)?.[0]?.text, land).not.toMatch(/wine shop|belt/u);
    expect(words.get('張')).toEqual(words.get('张'));
  });

  it('has a measure word after the other uses, which only a number before it asks for', () => {
    const first = [...words].filter(([, senses]) => senses.length > 1 && senses[0]!.partOfSpeech === 'Classifier').map(([word]) => word);
    expect(first).toEqual([]);
  });

  it('does not read a verb\'s "to" as a word of the translation', () => {
    const up = { word: '上', definitions: [{ partOfSpeech: 'Postposition', text: 'on, above', ownSense: true as const }, { partOfSpeech: 'Verb', text: 'to go up, to get on', ownSense: true as const }] } as unknown as DictionaryEntry;
    expect(entryFittingSentence(up, { whole: 'He clung to the wall.', own: ['to'], to: 'en' }).definitions[0]!.text).toBe('on, above');
  });
});
