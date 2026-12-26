/**
 * A noun's article and German plural from the language's form tables on the device, so that the low word panel can
 * set them with the word from the first moment (Ane, 10 Dec: "for nouns there's a lag before the article is added",
 * which came from two Wiktionary requests made after the definition had arrived).
 */
import { readingDescriptionOf } from '../languages/reading/all';
import { articleFor, genderBehindArticle, isProperNoun, showsArticles } from '../dictionary/head-facts';
import { loadParadigms, type Paradigm, type ParadigmTable } from './paradigms';
import { primaryLanguage } from '../text/word-key';

export interface TableNounFacts {
  article: string | null;
  plural: string | null;
  /** The gender, where the article does not show it (genderBehindArticle). */
  after: string | null;
}

/** The cells that hold a noun's singular: a noun with none of them is used in the plural only ("die Leute"). */
const SINGULAR_CELLS = ['sg', 'nom.sg', 'indef.sg'];


function tablesOf(table: ParadigmTable, word: string): Paradigm[] {
  const found = table.of(word);
  return found.length > 0 || word.toLowerCase() === word ? found : table.of(word.toLowerCase());
}

/**
 * What the tables say of `word` as a noun, or undefined when they cannot say: the language shows no article, the
 * tables have no noun of that spelling or give it no gender, or, while the part of speech is not yet known, the
 * spelling is also another kind of word (a verb form, an adjective) and the dictionary has to tell which it is.
 */
export function nounFactsFromTable(language: string, table: ParadigmTable | null, word: string, partOfSpeech: string | null): TableNounFacts | undefined {
  const code = primaryLanguage(language);
  if (!table || !showsArticles(code)) return undefined;
  if (partOfSpeech !== null && !/\bnoun\b/i.test(partOfSpeech)) return undefined;
  // A name has no article, also where its spelling in lower case is a noun of the tables: Rosa is not "la Rosa".
  if (isProperNoun(partOfSpeech)) return undefined;
  const all = tablesOf(table, word);
  const nouns = all.filter((p) => p.kind === 'noun');
  if (nouns.length === 0 || nouns.some((p) => p.gender === undefined)) return undefined;
  if (partOfSpeech === null && all.length > nouns.length) return undefined;
  const genders = new Set(nouns.map((p) => p.gender));
  const noun = nouns[0]!;
  const gender = genders.size === 1 ? noun.gender : undefined;
  const pluralOnly = !SINGULAR_CELLS.some((cell) => noun.cells.has(cell));
  const one = gender === 'm' || gender === 'f' || gender === 'n' || gender === 'c' ? [gender] : [];
  const article = articleFor(language, noun.word, one, pluralOnly);
  const plurals = new Set(nouns.map((p) => p.cells.get('nom.pl') ?? null));
  const plural = readingDescriptionOf(code)?.wordPage?.besideTheWord === 'plural' && plurals.size === 1 && !pluralOnly ? noun.cells.get('nom.pl') ?? null : null;
  return { article, plural, after: genderBehindArticle(language, noun.word, one, pluralOnly) };
}

/** Fetch the language's form tables ahead, where its nouns show an article, so that the first word looked up has it. */
export async function loadNounTables(language: string): Promise<void> {
  if (showsArticles(language)) await loadParadigms(language);
}
