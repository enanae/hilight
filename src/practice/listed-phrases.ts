/**
 * The meanings of phrases and grammar patterns that HiLight has a list of, as wrong choices at Recognise: a reader who
 * has saved one phrase, or one pattern, has no others of the kind to pick between, and a word met inside a fixed
 * expression ("mala suerte": bad luck) is asked by a phrase's meaning beside words.
 */
import { loadExpressions, ALONE, MACHINE, shown } from '../phrases/expressions';
import { isSavedPattern } from '../phrases/chunks';
import { loadPatterns, patternDefinition, patternWords } from '../phrases/grammar-patterns';
import { practiceGloss } from './phrase-definition';
import { PATTERN_CLASS, PHRASE_CLASS, type WordClass } from './word-class';
import { phraseBehind, type DefinitionOption } from './wrong-answer';
import { writtenWithoutSpaces } from '../languages/writing';
import { wordLists } from '../text/word-lists';

/** A longer one stands out among short ones. */
const LONGEST = 40;

/**
 * The expressions offered: up to 150 of each language that everyday sentences use most, one on a line as the language's
 * expressions file has it. Drawn from the whole file, a wrong answer was often odd or rude and so was seen to be wrong
 * ("to pull out of your ass", "alla breve"; 29 Dec 2026).
 */
const everyday = wordLists(import.meta.glob('./everyday-phrases/*.txt', { query: '?raw', import: 'default' }), (text) => new Set(text.split('\n').filter(Boolean)));

const asPrinted = (word: string) => word;

/** A listed phrase's or pattern's name as it is shown, its words and definition, and which of the two it is. */
interface Listed {
  name: string;
  words: readonly string[];
  text: string;
  wordClass: WordClass;
}

/**
 * Up to `most` phrases' meanings and `most` patterns' in `language`, the first of each kind in the order `inOrder`
 * puts them in; none where the language has no list. Only so many are read, as a list has thousands. A definition made
 * by a machine, or doubtful for its words, is left out.
 */
export async function listedPhraseOptions(language: string, most: number, inOrder: <T>(items: readonly T[]) => T[]): Promise<DefinitionOption[]> {
  const [expressions, patterns, offered] = await Promise.all([loadExpressions(language), loadPatterns(language), everyday.load(language)]);
  // Listed with a space between its words, also in Thai, which has none.
  const written = (name: string) => (writtenWithoutSpaces(language) ? name.replaceAll(' ', '') : name);
  const listed: Listed[] = [
    ...[...expressions].filter(([name, text]) => (!offered || offered.has(name)) && !text.startsWith(MACHINE) && !text.startsWith(ALONE)).map(([name, text]) => ({ name: written(shown(name)), words: name.split(' '), text, wordClass: PHRASE_CLASS })),
    ...patterns.map((pattern) => {
      const words = patternWords(pattern);
      return { name: pattern.shown, words, text: patternDefinition(pattern).text, wordClass: isSavedPattern({ words }) ? PATTERN_CLASS : PHRASE_CLASS };
    }),
  ];
  const some = (kind: WordClass): DefinitionOption[] => {
    const found: DefinitionOption[] = [];
    for (const { name, words, text } of inOrder(listed.filter(({ wordClass }) => wordClass === kind))) {
      if (found.length === most) break;
      const meaning = practiceGloss({ language, words: [...words], translation: null, definition: { text, from: 'dictionary' } }, asPrinted);
      if (meaning && meaning.length <= LONGEST) found.push({ text: meaning, wordClass: kind, behind: phraseBehind(name, meaning, kind) });
    }
    return found;
  };
  return [...some(PHRASE_CLASS), ...some(PATTERN_CLASS)];
}
