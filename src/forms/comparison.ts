/**
 * Whether a printed word is the comparative or the superlative of its dictionary form: bigger, größere, najważniejszego.
 * The word panel's row then says "more" or "most" (28 Dec 2026: pressing "bigger" showed only "big" in eight languages).
 *
 * The form tables hold one form of each, and a language's description (languages/reading) says which endings that form
 * takes in its turn, and how an adverb is compared.
 */
import { readingDescriptionOf } from '../languages/reading/all';
import { known, type ComparedForm, type Comparison } from '../languages/shape';
import { normalizeWord } from '../text/tokenizer';
import type { Definition } from '../types';
import type { Paradigm, ParadigmTable } from './paradigms';

type Degree = 'comparative' | 'superlative';

const MEANING: Record<Degree, string> = { comparative: 'more (comparative)', superlative: 'most (superlative)' };

/** The cells of an adjective's table that hold each degree. */
const CELLS: Record<Degree, readonly string[]> = { comparative: ['comp'], superlative: ['sup', 'sup.def'] };

/** The words between a German comparative-looking word and its noun, up to the noun: "ein schöner, alter Baum". */
const BEFORE_ITS_NOUN = /^(?:,?\s+\p{Ll}+er)*\s+\p{Lu}/u;

/** The definition shown beside the word, with its word class. */
export type ShownSense = Pick<Definition, 'text' | 'partOfSpeech'>;

/** Finnish hotellin is "of the hotel", spelled as a superlative is. */
const NEVER_COMPARED = /^(?:proper noun|noun|name|verb)\b/iu;
/** English words that open the definition of a comparative or a superlative: "larger, greater", "best", "more often". */
const COMPARED_ENGLISH = /^(?:the )?(?:more|most|less|least|worse|worst|further|furthest|farther|farthest|\p{L}{2,}(?:er|est))\b/iu;
/** Plain words that end the same way. */
const PLAIN_ENGLISH = /^(?:bitter|clever|eager|former|honest|modest|never|other|over|proper|sober|slender|super|tender|under|upper)\b/iu;

/**
 * What comparing adds to `lemma` in `printed`, for the word panel's row; null where the word is not compared.
 * `after`: the text right after the word, which tells German "schöner als" from "ein schöner Tag". `shown`: the
 * definition shown, which may say it already: "larger" with "more" beside it would read as "more larger".
 */
export function comparisonMeaning(paradigms: ParadigmTable, language: string, lemma: string, printed: string, after: string, shown: ShownSense | null): string | null {
  const comparison = known(readingDescriptionOf(language)?.wordPage?.comparison);
  if (!comparison || comparison.little.has(lemma.toLowerCase())) return null;
  if (shown && (NEVER_COMPARED.test(shown.partOfSpeech) || (COMPARED_ENGLISH.test(shown.text) && !PLAIN_ENGLISH.test(shown.text)))) return null;
  const word = normalizeWord(printed, language);
  const tables = paradigms.of(lemma);
  const inTable = degreeInTables(tables, comparison, word, language);
  const plain = isPlainForm(tables, word, language);
  if (inTable) return inTable === 'comparative' && comparison.sameBeforeNoun && plain && BEFORE_ITS_NOUN.test(after) ? null : MEANING[inTable];
  const degree = plain ? null : (comparison.irregular?.[word] ?? degreeBySpelling(tables, comparison, lemma, word) ?? degreeOfStem(tables, comparison, lemma, word));
  return degree && MEANING[degree];
}

function degreeInTables(tables: readonly Paradigm[], comparison: Comparison, word: string, language: string): Degree | null {
  const adjectives = tables.filter((table) => table.kind === 'adj');
  for (const degree of ['comparative', 'superlative'] as const) {
    const forms = adjectives.flatMap((table) => CELLS[degree].flatMap((cell) => spellingsOf(table, cell))).map((form) => normalizeWord(form, language));
    if (forms.some((form) => form === word || takesEnding(form, word, comparison[degree] ?? []))) return degree;
  }
  return null;
}

/** A cell's forms, the most used one first; none where the table has no such cell. */
function spellingsOf(table: Paradigm, cell: string): readonly string[] {
  const form = table.cells.get(cell);
  return form ? [form, ...(table.others?.get(cell) ?? [])] : [];
}

/** Whether `word` is `form` with one of its other endings: größte of größten. */
function takesEnding(form: string, word: string, compared: readonly ComparedForm[]): boolean {
  return compared.some(({ takenOff, endings }) => {
    const stem = form.slice(0, form.length - takenOff);
    return word.startsWith(stem) && endings.has(word.slice(stem.length));
  });
}

function degreeBySpelling(tables: readonly Paradigm[], { bySpelling }: Comparison, lemma: string, word: string): Degree | null {
  if (!bySpelling) return null;
  if (!bySpelling.adverbs.test(lemma) && !(bySpelling.adjectivesToo && tables.some((table) => table.kind === 'adj'))) return null;
  if (bySpelling.superlative?.test(word)) return 'superlative';
  return bySpelling.comparative.test(word) ? 'comparative' : null;
}

/** The degree of a word whose table has none (Finnish), from the stem that its genitive shows; a verb has no degree. */
function degreeOfStem(tables: readonly Paradigm[], { ofStem }: Comparison, lemma: string, word: string): Degree | null {
  if (!ofStem || tables.some((table) => table.kind === 'verb')) return null;
  const genitive = tables.map((table) => table.cells.get('gen.sg')).find((form) => form !== undefined);
  return ofStem(genitive?.replace(/n$/u, '') ?? lemma.replace(/nen$/u, 'se'), word);
}

/** Whether the word is also a form of the plain word: schöner in "ein schöner Tag". */
function isPlainForm(tables: readonly Paradigm[], word: string, language: string): boolean {
  const compared = [...CELLS.comparative, ...CELLS.superlative];
  return tables.some((table) => [...table.cells].some(([cell, form]) => !compared.includes(cell) && normalizeWord(form, language) === word));
}
