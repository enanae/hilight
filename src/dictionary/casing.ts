/**
 * Which entries a German word printed with a capital may be (first-page check, 8 Dec 2026). The app saves German
 * words in lower case (Haar is saved as haar), but Wiktionary's page names keep the capital, and the two are often
 * different words: Haar "hair" and haar, a form of haaren "to moult"; Bis "B-sharp" and bis "until".
 *
 * - A word printed in lower case is that word: haar.
 * - A word printed with a capital inside a sentence is a noun (German writes every noun so): Haar first, then haar
 *   when Haar has no entry.
 * - A word printed with a capital at the start of a sentence, a heading or a quotation may be either: "Bis es
 *   wieder hungrig wird" is bis "until", "Feuer brennt" is Feuer "fire". Both entries are looked up and their
 *   definitions put together (see bothCasings), so that the definition that fits the sentence's translation can be
 *   picked from all of them.
 *
 * - A word asked for without its print, by Practice or the word list, may be either as well (see eitherCasing).
 *
 * Each way of asking is cached apart (see casingSource), so that the answer for one print never stands for another.
 */
import { known } from '../languages/shape';
import { descriptionOf } from '../languages/all';
import { isBookName } from '../text/book-names';
import { wellKnownName } from './well-known-names';
import type { Definition, DictionaryEntry } from '../types';
import { primaryLanguage } from '../text/word-key';
import { capitalisesNouns, namesHoldOrdinaryWords } from '../languages/writing';
import listedEveryday from './everyday-words-en.txt?raw';

/**
 * How a word is asked for: in lower case, capitalised first, both ways, or (`inside`) in lower case for an English
 * word printed with a capital inside a sentence, kept apart from the plain lower-case answers so that it never makes
 * the word look like an ordinary word of the book to the name guess (app/ordinary-word.ts): Pat in "Pat McGrath".
 * `printed`: with every capital it is printed with, for a word with more than one (see ownCapitals).
 */
export type Casing = 'lower' | 'capital' | 'either' | 'inside' | 'printed';

/**
 * The word as printed when it has a capital after its first letter: Hà Nội, États-Unis, Zuid-Korea, USA, GmbH. Words
 * are saved in lower case, and with only the first capital put back (Hà nội, Usa) the dictionary has no page for them
 * (24 Dec 2026). Null for any other word.
 */
export function ownCapitals(language: string, word: string, printed: string | undefined): string | null {
  if (!printed) return null;
  const locale = primaryLanguage(language);
  const [, ...rest] = [...printed];
  const after = rest.join('');
  return after !== after.toLocaleLowerCase(locale) && printed.toLocaleLowerCase(locale) === word ? printed : null;
}

/** Whether every letter is a capital: a short form (USA), or any word of a heading in capitals. */
export const allCapitals = (text: string): boolean => /\p{Lu}/u.test(text) && !/\p{Ll}/u.test(text);

/**
 * Characters that end what comes before a sentence: its end, a colon, opening quotation marks and brackets, dashes,
 * and Spanish's opening question and exclamation marks (¿Quién…? is quién "who", not a name: walk of 21 Dec 2026).
 */
const OPENS_AFTER = /[.!?…:;„“"«»‚‘(\[–—\-¿¡]\s*$/u;

/** Whether a word after `before` (the text before it in its block) starts a sentence, a heading or a quotation. */
export function opensSentence(before: string): boolean {
  const text = before.replace(/\s+$/u, '');
  return text === '' || OPENS_AFTER.test(text);
}

/**
 * Whether a word may be taken for a noun without its page. Where nouns have a capital, only a capital says so, and none
 * that may be there because the word opens a sentence: "du" and "Du" were "das du" (the noun Du) until the definition came.
 */
export const printedAsNoun = (language: string, printed: string, mayOnlyOpen: boolean): boolean =>
  !capitalisesNouns(language) || (/^\p{Lu}/u.test(printed) && !mayOnlyOpen);

/** The characters OPENS_AFTER ends with. */
const OPENS = new Set([...'.!?…:;„“"«»‚‘([–—-¿¡']);

/** As opensSentence, for the word starting at `at` in `text`, without copying the text before it (a whole book is read so). */
export function opensSentenceAt(text: string, at: number): boolean {
  let i = at - 1;
  while (i >= 0 && /\s/u.test(text[i]!)) i--;
  return i < 0 || OPENS.has(text[i]!);
}

/** The word with its first letter as a capital. */
function capitalisedWord(language: string, word: string): string {
  const [initial = '', ...rest] = [...word];
  return initial.toLocaleUpperCase(primaryLanguage(language)) + rest.join('');
}

/**
 * How a word is looked up by those who only have it as it is saved, in lower case (Practice, the word list, Sort): in
 * German it may be a noun, so both pages are asked. Until 27 Dec 2026 only the lower-case page was, and a reader
 * practising Beutel "bag" was asked for beuteln "to sift", the verb beutel is a form of.
 */
function eitherCasing(language: string, word: string): { casing: Casing; capital: string } | null {
  if (!capitalisesNouns(language)) return null;
  const capital = capitalisedWord(language, word);
  return capital === word ? null : { casing: 'either', capital };
}

/**
 * How a word printed as `printed` is looked up; null for one printed in lower case, or where the word is asked for as
 * it is. German: as above. Other languages with capitals: a word printed with a capital inside a sentence is most
 * often a name, so its capitalised page is asked for first, then the word in lower case when that page has no entry
 * in the language (first-page check, 8 Dec: French Claire was "clear", Russian Том "volume", not the names). At the
 * start of a sentence the capital says nothing, and the word is asked for in lower case only. Every language: one of
 * the open book's names (text/book-names.ts) is asked for by its capitalised page first wherever it stands, also at
 * the start of a sentence; so are a few English names (surelyNames). Every language: a word with more than one capital is asked for as printed first; one all in
 * capitals only after words in lower case (`before`), since in a heading in capitals it may be any word.
 */
export function lookupCasing(
  language: string,
  word: string,
  printed: string | undefined,
  opening: boolean | undefined,
  before = '',
): { casing: Casing; capital: string } | null {
  if (!printed) return printed === undefined ? eitherCasing(language, word) : null;
  const locale = primaryLanguage(language);
  const spelled = ownCapitals(language, word, printed);
  if (spelled && (!allCapitals(spelled) || /\p{Ll}/u.test(before))) return { casing: 'printed', capital: spelled };
  const [first = ''] = [...printed];
  if (first === first.toLocaleLowerCase(locale)) return null;
  const capital = capitalisedWord(language, word);
  if (capital === word) return null;
  // A name the whole book shows to be one is that name wherever it stands, also at a sentence's start (Anna, not "anna" a coin).
  if (isBookName(language, printed)) return { casing: 'capital', capital };
  if (capitalisesNouns(language)) return { casing: opening === false ? 'capital' : 'either', capital };
  if (known(descriptionOf(language)?.words?.surelyNames)?.has(word)) return { casing: 'capital', capital };
  // Both pages are looked up, and ordinaryOrName says which comes first.
  if (opening === false && namesHoldOrdinaryWords(language) && !wellKnownName(language, capital)) return { casing: 'either', capital };
  return opening === false ? { casing: 'capital', capital } : null;
}

/** The cache source a casing's answers are kept under: the lower-case lookup keeps the plain source. */
export function casingSource(source: string, casing: Casing | null): string {
  return casing === null || casing === 'lower' ? source : `${source}#${casing}`;
}

/** Whether an entry gives meanings of its own, not only lines that say what form of another word it is. */
const ownMeanings = (entry: DictionaryEntry) => entry.definitions.some((d) => !d.formOf);

/**
 * The entries of a word's lower-case and capitalised forms put together, for a word at the start of a sentence. The
 * one that comes first gives the word's dictionary form: the lower-case one when it has meanings of its own (bis
 * "until", es "it", bitte "please"), else the capitalised one, a noun or a form of one (Feuer "fire" before feuer, a
 * form of feuern; Vögel, plural of Vogel, before vögel, a form of vögeln): a sentence starts with a noun far more
 * often than with a verb's bare stem. The other entry's meanings and its dictionary form's follow, then its form
 * lines, without repeats, so that the meaning that fits the sentence can still be picked.
 */
export function bothCasings(lower: DictionaryEntry | null, capital: DictionaryEntry | null): DictionaryEntry | null {
  if (!lower || !capital) return lower ?? capital;
  return ownMeanings(lower) ? oneAfterOther(lower, capital) : oneAfterOther(capital, lower);
}

/** The first entry, with the second's meanings and its dictionary form's after its own, then the second's form lines, without repeats. */
function oneAfterOther(first: DictionaryEntry, second: DictionaryEntry): DictionaryEntry {
  const seen = new Set([...first.definitions, ...(first.lemmaDefinitions ?? [])].map((d) => d.text));
  const fresh = (d: Definition) => !seen.has(d.text) && (seen.add(d.text), true);
  // The other casing's lines are from other entries than the first's, whatever their place on its own page.
  const apart = Math.max(-1, ...first.definitions.map((d) => d.group ?? -1)) + 1;
  const regroup = (d: Definition): Definition => (d.group === undefined ? d : { ...d, group: d.group + apart });
  const meanings = [...second.definitions.filter((d) => !d.formOf), ...(second.lemma !== second.word ? (second.lemmaDefinitions ?? []).filter((d) => !d.formOf) : [])];
  const definitions = [...first.definitions, ...[...meanings.filter(fresh), ...second.definitions.filter((d) => d.formOf).filter(fresh)].map(regroup)];
  return { ...first, definitions };
}

/**
 * A dictionary line that only says the capitalised word is a name: a surname, a given name, a place ("A surname.",
 * "A census-designated place in Sacramento County, California", "The City of London, the historic core of London").
 */
const NAME_LINE = /\b(?:surname|given name|nickname|diminutive|place|city|town|village|hamlet|community|county|municipality|parish|borough|township|suburb|neighbou?rhood|district|region|province|commune|locality|island|lake|river|mountain)s?\b/iu;

/** A line that gives the English name of what is meant: "Damascus (the capital city of Syria)", for Italian Damasco. */
const ENGLISH_NAME = /^(?!(?:An?|The|One|Any) )\p{Lu}[^(]*\(/u;

const nameLine = (d: Definition) => d.partOfSpeech.toLowerCase() === 'proper noun' && NAME_LINE.test(d.text) && !ENGLISH_NAME.test(d.text);

/** A line for a given name; not one for a surname that comes from it (Italian Istituto, "a surname transferred from the given name"). */
const isGivenName = (text: string) => /given name/iu.test(text) && !/^a surname\b/iu.test(text);

/** The English words that are most often the ordinary word also with a capital: the Navy, Save the Children (see the file). */
const EVERYDAY_WORDS: ReadonlySet<string> = new Set(listedEveryday.replace(/^#.*$/gmu, '').split(/\s+/u).filter(Boolean));

/** Whether the entry explains the word: with meanings of its own, or those of the word it is a form of (children: child). */
const explains = (entry: DictionaryEntry) => ownMeanings(entry) || (entry.lemmaDefinitions ?? []).length > 0;

/**
 * The entry of a word printed with a capital inside a sentence, in a language whose long names hold ordinary words
 * (capitalsInLongNames: English, and since 27 Dec 2026 Italian, Spanish, Portuguese and Dutch: Chiesa showed "a
 * surname" for a church, Guerra the same for a war). First for English (English words review, 15 Dec 2026), which
 * prints ordinary words with a capital inside names of several words, and their capitalised pages tell only of people
 * and places called so: Court showed "A surname" in "the Supreme Court", Council and Herald the same, President "A
 * surname" before a president's name. On text never used before, the ordinary word was the help needed about three
 * times in four where the capitalised page was only names (UD GUM, 1,100 words).
 *
 * - An everyday English word (Navy, League, Children): the lower-case word first, whatever the capitalised page says, which was
 *   "A female given name" for "the Navy" and "A surname" for "the Premier League" (26 Dec 2026).
 * - The capitalised page has other lines too (May "the fifth month", Lord, God, Damasco "Damascus"), or none of its own: it alone, as before.
 * - Its first line is a given name (Bill, Jean, Nick): a person far more often than the word, so it alone, as before.
 * - Only names, and the lower-case page has definitions of its own: the lower-case word first (court "a tribunal"),
 *   the names after it, so that a surname is still there for a person called Court.
 *
 * One of the open book's names never comes here: it is looked up by its capitalised page alone (see lookupCasing).
 */
export function ordinaryOrName(language: string, lower: DictionaryEntry | null, capital: DictionaryEntry | null): DictionaryEntry | null {
  if (!capital || !lower) return capital ?? lower;
  if (primaryLanguage(language) === 'en' && EVERYDAY_WORDS.has(lower.word) && explains(lower)) return oneAfterOther(lower, capital);
  const own = capital.definitions.filter((d) => !d.formOf);
  const onlyNames = own.length > 0 && own.every(nameLine) && !isGivenName(own[0]!.text);
  return onlyNames && ownMeanings(lower) ? oneAfterOther(lower, capital) : capital;
}

