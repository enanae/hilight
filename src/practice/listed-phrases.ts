/**
 * The meanings of phrases and grammar patterns that HiLight has a list of, as wrong choices at Recognise: a reader who
 * has saved one phrase, or one pattern, has no others of the kind to pick between, and a word met inside a fixed
 * expression ("mala suerte": bad luck) is asked by a phrase's meaning beside words.
 */
import { loadExpressions, ALONE, MACHINE } from '../phrases/expressions';
import { isSavedPattern } from '../phrases/chunks';
import { loadPatterns, patternDefinition, patternWords } from '../phrases/grammar-patterns';
import { practiceGloss } from './phrase-definition';
import { PATTERN_CLASS, PHRASE_CLASS, type ClassedOption, type WordClass } from './word-class';

/** A longer one stands out among short ones. */
const LONGEST = 40;

/** Expressions of more words are mostly idioms, which are seen to be wrong ("to cut the Gordian knot"). */
const MOST_WORDS = 2;

const asPrinted = (word: string) => word;

/** A listed phrase's or pattern's words and definition, and which of the two it is. */
interface Listed {
  words: readonly string[];
  text: string;
  wordClass: WordClass;
}

/**
 * Up to `most` phrases' meanings and `most` patterns' in `language`, the first of each kind in the order `inOrder`
 * puts them in; none where the language has no list. Only so many are read, as a list has thousands. A definition made
 * by a machine, or doubtful for its words, is left out.
 */
export async function listedPhraseOptions(language: string, most: number, inOrder: <T>(items: readonly T[]) => T[]): Promise<ClassedOption[]> {
  const [expressions, patterns] = await Promise.all([loadExpressions(language), loadPatterns(language)]);
  const listed: Listed[] = [
    ...[...expressions].filter(([, text]) => !text.startsWith(MACHINE) && !text.startsWith(ALONE)).map(([name, text]) => ({ words: name.split(' '), text, wordClass: PHRASE_CLASS })),
    ...patterns.map((pattern) => {
      const words = patternWords(pattern);
      return { words, text: patternDefinition(pattern).text, wordClass: isSavedPattern({ words }) ? PATTERN_CLASS : PHRASE_CLASS };
    }),
  ].filter(({ words, wordClass }) => wordClass === PATTERN_CLASS || words.length <= MOST_WORDS);
  const some = (kind: WordClass): ClassedOption[] => {
    const found: ClassedOption[] = [];
    for (const { words, text } of inOrder(listed.filter(({ wordClass }) => wordClass === kind))) {
      if (found.length === most) break;
      const meaning = practiceGloss({ language, words: [...words], translation: null, definition: { text, from: 'dictionary' } }, asPrinted);
      if (meaning && meaning.length <= LONGEST) found.push({ text: meaning, wordClass: kind });
    }
    return found;
  };
  return [...some(PHRASE_CLASS), ...some(PATTERN_CLASS)];
}
