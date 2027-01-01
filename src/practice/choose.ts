/**
 * The two other words of a Choose card (stories CH3 and CH4): words in the language being learned, in the same form
 * as the answer, so that only the meaning tells them apart.
 *
 * - In a language with form tables (Spanish, French, German, Russian and others: see choosesFromTables), the answer's form is found in its dictionary form's table: the cells
 *   whose form is the word as printed ("hablaba": first and third person singular imperfect). Another word fits when
 *   its own table has one form for all of those cells, so that the form is right whichever reading is meant. The
 *   reader's own saved words come first; then words of the same book that are that form exactly as printed there.
 *   Nouns must have the answer's gender, so that "la ___" gives nothing away (in a language whose nouns
 *   have none, English and Finnish, any noun will do).
 * - In a language whose words don't change form (Chinese, Vietnamese, Thai, and Indonesian but for the small words written onto them), options only need the answer's word
 *   class, and in Chinese its number of characters.
 *
 * Never a made-up form, never a look-alike of the answer or of each other, never two with the same definition.
 *
 * Pure: the tables, the words and their definitions are passed in.
 */
import { spellingsOf, type Paradigm, type ParadigmKind } from '../forms/paradigms';
import { classKey, namesNoWord, sharesMeaning } from './word-class';
import { readingDescriptionOf } from '../languages/reading/all';

const practiceOf = (language: string) => readingDescriptionOf(language)?.practice;

/** Whether the language's Choose options come from form tables. */
export const choosesFromTables = (language: string): boolean => practiceOf(language)?.chooseForm === 'yes';

/** Whether the language's words don't change form: options need only the same word class. */
const wordsNeverChange = (language: string): boolean => practiceOf(language)?.wordsNeverChange === 'yes';

/** Whether infinitives also have noun tables (es "el andar", fr "le pouvoir", it "il dovere", pt "o poder"). */
export const infinitivesAreNouns = (language: string): boolean => practiceOf(language)?.infinitiveAsNoun === 'yes';

/** Whether nouns have a gender that the sentence can give away; without one, any noun can stand in for another. */
export const nounsHaveGender = (language: string): boolean => practiceOf(language)?.nounsHaveGender === 'yes';

/** Whether Choose is on a word's path in `language` (story CH4); other languages skip it until they get form tables. */
export function choosesIn(language: string): boolean {
  return choosesFromTables(language) || wordsNeverChange(language);
}

/**
 * The candidates that start as `answer` does first, where a word's start changes the word before it: "le ___" rules
 * out "âne" and "appel" without a thought for what they mean.
 */
function alikeStartsFirst(language: string, answer: string, candidates: readonly Candidate[]): Candidate[] {
  const starts = practiceOf(language)?.startsThatChangeWordBefore;
  if (!Array.isArray(starts)) return [...candidates];
  const startOf = (word: string) => starts.findIndex((start: RegExp) => start.test(word));
  const alike = ({ word }: Candidate) => startOf(word) === startOf(answer);
  return [...candidates.filter(alike), ...candidates.filter((c) => !alike(c))];
}

/** What is known of the words that can be options. */
export interface ChooseSources {
  /** The reader's own saved words, as saved (dictionary forms where levels follow them). */
  own: readonly string[];
  /** The words of the book, as printed there (lower case, as word keys are). */
  book: readonly string[];
  /** A word's definition, when it is known on this device; null when not. */
  definitionOf(word: string): string | null;
  /** A dictionary word's main word class as its dictionary entry names it first ("Verb", "Numeral"); null when not known. */
  classOf?(word: string): string | null;
  /**
   * A word's senses when known, the one its card shows first: German "am" is "at the, on the" first, but also "on; in;
   * at", so it fits a gap asked as "in, into" (break test, 18 Dec 2026).
   */
  sensesOf?(word: string): readonly string[];
}

/**
 * The kind of form table a word class fills: 'other' for a class with no table of its own (a numeral, an adverb, a
 * name), null for none given. A Spanish numeral or infinitive also has a noun's table ("un diez", "el andar"), so a
 * table alone does not tell what kind of word it is (Ane, 10 Dec: "diez" was offered beside "andar" and "poder").
 */
export function kindOfClass(label: string | null | undefined): ParadigmKind | 'other' | null {
  const key = classKey(label);
  if (key === null) return null;
  return key === 'verb' ? 'verb' : key === 'noun' ? 'noun' : key === 'adjective' ? 'adj' : 'other';
}

/** For a language with form tables: a word's tables, and the dictionary form a printed word's level follows. */
export interface FormTables {
  of(word: string): readonly Paradigm[];
  formOf(printed: string): string;
  /** The language they are of: how a word's start changes the word before it. */
  language: string;
  /** Whether the language's nouns have a gender that the sentence can give away (not English or Finnish). */
  gendered: boolean;
  /** Whether an infinitive is also listed as a noun ("el andar", "le pouvoir"): a verb's noun table is then not a noun. */
  infinitiveNouns?: boolean;
}

/** The answer's form: its word class, the cells it fills, and a noun's gender. */
interface AnswerForm {
  kind: ParadigmKind;
  cells: readonly string[];
  gender: Paradigm['gender'];
}

/**
 * The two other words for `answer` (the word as printed in the card's sentence) of the dictionary word `word`, in a
 * language with form tables; null when fewer than two fair ones are found (the card then skips Choose). `kind`: the
 * answer's word class, when the dictionary entry says, to pick between tables (casa is a noun and a verb). `seed`
 * varies which of the reader's words are taken from one word to the next.
 */
export function formOptions(answer: string, word: string, tables: FormTables, sources: ChooseSources, seed: string, kind?: ParadigmKind): Candidate[] | null {
  // The answer's own kind: its dictionary entry's, else (when its entry is not known) what its tables say.
  if (kind === undefined) {
    const own = kindsOfWord(word, tables, sources);
    if (own.size === 1 && own.has('other')) return null;
    if (own.size === 1) kind = [...own][0] as ParadigmKind;
  }
  const printed = answer.toLowerCase();
  const lemmas = unique([word, tables.formOf(printed)]);
  const form = lemmas.map((lemma) => answerForm(printed, tables.of(lemma), kind)).find((found) => found !== null);
  if (!form) return null;
  // Only words of the answer's own kind: never a verb's or a numeral's noun table standing in for a noun.
  const sameKind = (lemma: string) => kindsOfWord(lemma, tables, sources).has(form.kind);
  const own = inSeedOrder(sources.own, seed).flatMap((saved): Candidate[] => {
    // A saved word is its dictionary form where levels follow those, else the word as printed (French "parlait").
    const lemma = tables.formOf(saved);
    const option = lemmas.includes(lemma) || !sameKind(lemma) ? null : formIn(tables.of(lemma), form, tables.gendered);
    return option ? [candidate(option, lemma, sources)] : [];
  });
  const book = inSeedOrder(sources.book, seed).flatMap((option): Candidate[] => {
    const lemma = tables.formOf(option);
    return !lemmas.includes(lemma) && sameKind(lemma) && formIn(tables.of(lemma), form, tables.gendered) === option ? [candidate(option, lemma, sources)] : [];
  });
  const others = pickFair(printed, askedMeanings(word, sources), alikeStartsFirst(tables.language, printed, [...own, ...book]));
  return others && others.map((option) => ({ ...option, word: matchCase(option.word, answer) }));
}

/**
 * The two other words for `answer` in a language whose words don't change form: the reader's saved words, then the
 * book's, of the same word class (`classOf`), and in Chinese of the same length; null when fewer than two.
 */
export function unchangingOptions(answer: string, language: string, sources: ChooseSources, seed: string, classOf: (word: string) => string | null): Candidate[] | null {
  const wanted = classKey(classOf(answer));
  if (!wanted) return null;
  const chinese = language.toLowerCase().startsWith('zh');
  const length = [...answer].length;
  const fits = (candidate: string) => candidate !== answer && classKey(classOf(candidate)) === wanted && (!chinese || [...candidate].length === length);
  const candidates = unique([...inSeedOrder(sources.own, seed), ...inSeedOrder(sources.book, seed)])
    .filter(fits)
    .map((w) => candidate(w, w, sources));
  return pickFair(answer, askedMeanings(answer, sources), candidates);
}

/**
 * The kinds of word a dictionary word can be: its dictionary entry's main class where known; else the kinds its
 * tables have, where, in a language whose infinitives double as nouns, a verb's table wins (andar: "el andar").
 */
function kindsOfWord(lemma: string, tables: FormTables, sources: ChooseSources): ReadonlySet<ParadigmKind | 'other'> {
  const named = kindOfClass(sources.classOf?.(lemma));
  if (named !== null) return new Set([named]);
  const kinds = new Set<ParadigmKind | 'other'>(tables.of(lemma).map((p) => p.kind).filter((kind) => kind !== 'pron' && kind !== 'art'));
  return tables.infinitiveNouns && kinds.has('verb') ? new Set(['verb']) : kinds;
}

/** A word that could be an option, and its definition when known. */
export interface Candidate {
  word: string;
  /** Its dictionary form, which the definition belongs to. */
  lemma: string;
  definition: string | null;
  /** All the word's senses, when known: a word one of whose other senses is the meaning asked fits the gap too. */
  senses?: readonly string[];
}

/** The form `printed` takes in `paradigms`: the first table whose cells hold it, of the wanted kind when one is given. */
function answerForm(printed: string, paradigms: readonly Paradigm[], kind?: ParadigmKind): AnswerForm | null {
  const holding = paradigms
    // A pronoun's or an article's forms are not a Choose step: "han, honom, hans" are told apart by grammar, not meaning.
    .filter((p) => p.kind !== 'pron' && p.kind !== 'art')
    .map((p) => ({ p, cells: [...p.cells.keys()].filter((cell) => spellingsOf(p, cell).some((form) => form.toLowerCase() === printed)) }))
    .filter(({ cells }) => cells.length > 0);
  const chosen = holding.find(({ p }) => p.kind === kind) ?? (holding.length === 1 ? holding[0] : undefined);
  return chosen ? { kind: chosen.p.kind, cells: chosen.cells, gender: chosen.p.gender } : null;
}

/** The one form a word's table has in every cell of `form`, of its kind and gender; null when it has none or several. */
function formIn(paradigms: readonly Paradigm[], form: AnswerForm, gendered: boolean): string | null {
  for (const p of paradigms) {
    if (p.kind !== form.kind || (form.kind === 'noun' && gendered && (form.gender === undefined || p.gender !== form.gender))) continue;
    const forms = unique(form.cells.map((cell) => p.cells.get(cell) ?? ''));
    if (forms.length === 1 && forms[0] !== '') return forms[0]!.toLowerCase();
  }
  return null;
}

/** The option `word` for the dictionary word `lemma`: its definition and senses as known. */
function candidate(word: string, lemma: string, sources: ChooseSources): Candidate {
  const senses = sources.sensesOf?.(lemma);
  return { word, lemma, definition: sources.definitionOf(lemma), ...(senses && { senses }) };
}

/** What the card asks for: the answer's short definition, and the whole sense the card shows. */
function askedMeanings(word: string, sources: ChooseSources): string[] {
  return [sources.definitionOf(word), sources.sensesOf?.(word)[0]].filter((meaning): meaning is string => !!meaning);
}

/**
 * The first two of `candidates` that are fair beside `answer` and each other: not the same word, not a look-alike,
 * not meaning nearly the same as another's known definition, none of whose senses is the meaning asked
 * (`answerDefinition`), and not a letter's name. Null when fewer than two.
 */
export function pickFair(answer: string, answerDefinition: string | readonly string[] | null, candidates: readonly Candidate[]): Candidate[] | null {
  const picked: Candidate[] = [];
  const asked = (typeof answerDefinition === 'string' ? [answerDefinition] : (answerDefinition ?? [])).map((meaning) => meaning.toLowerCase());
  const definitions = new Set<string>(asked);
  for (const option of candidates) {
    const { word, definition, senses = [] } = option;
    if ([answer, ...picked.map((other) => other.word)].some((other) => other.toLowerCase() === word.toLowerCase() || lookAlike(other, word))) continue;
    if (senses.some((sense) => asked.some((meaning) => sharesMeaning(meaning, sense.toLowerCase())))) continue;
    const key = definition?.toLowerCase();
    // Never two words that mean nearly the same, and never a letter's name (the same rule as Recognise's, word-class.ts).
    if (key && ([...definitions].some((known) => sharesMeaning(known, key)) || namesNoWord(key))) continue;
    if (key) definitions.add(key);
    picked.push(option);
    if (picked.length === 2) return picked;
  }
  return null;
}

/**
 * Two words a reader could mistake at a glance: one letter apart (casa, cosa; 知道, 知识), or two apart in long words
 * (hablaba, hallaba). Two different one-letter words (吃, 看) are not alike.
 */
export function lookAlike(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  const distance = editDistance(x, y);
  const shorter = Math.min([...x].length, [...y].length);
  return (distance <= 1 && shorter >= 2) || (distance <= 2 && shorter >= 6);
}

function editDistance(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  let row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1));
    row = next;
  }
  return row[y.length]!;
}

/** `option` with the answer's capital, when the answer starts the sentence ("Hablaba" → "Vivía"). */
function matchCase(option: string, answer: string): string {
  const first = answer.charAt(0);
  return first !== first.toLowerCase() ? option.charAt(0).toUpperCase() + option.slice(1) : option;
}

/** `words` in an order that is the same each time for `seed` and differs between seeds. */
function inSeedOrder(words: readonly string[], seed: string): string[] {
  return [...words].sort((a, b) => hash(seed + a) - hash(seed + b));
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}
