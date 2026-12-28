/**
 * What a Choose card needs (stories CH2 to CH4): the card's sentence, the word as printed there (the answer), and
 * two other words in the same form. Null when the card can't be fair: no sentence, no form for the answer, or fewer
 * than two fair options; the card then skips Choose for this showing and goes to Produce.
 */
import { cachedEntry, peekDefinition, sourceOf } from '../dictionary/definition-memory';
import { loadParadigms, type ParadigmTable } from '../forms/paradigms';
import { shortMeaning } from '../practice/choices';
import { firstListed, type WordBehind } from '../practice/wrong-answer';
import { choosesFromTables, formOptions, infinitivesAreNouns, kindOfClass, nounsHaveGender, unchangingOptions, type Candidate, type ChooseSources, type FormTables } from '../practice/choose';
import { grammarWords } from '../phrases/grammar-words';
import { tokenize, wordKey } from '../text/tokenizer';
import type { DictionaryEntry } from '../types';
import { levelForms } from '../vocab/level-forms';
import { shownForm } from '../vocab/shown-forms';
import { standsFor } from '../vocab/stands-for';
import type { FindSentence } from './components/practice/card-parts';
import { primaryLanguage } from '../text/word-key';

export interface ChooseCard {
  sentence: string;
  /** The word as printed in the sentence: the right option. */
  answer: string;
  /** The two other options, each with its dictionary form and definition. */
  others: WordBehind[];
}

export interface ChooseNeeds {
  /** The reader's saved words in the language. */
  own: readonly string[];
  /** The open book's words. */
  bookWords(language: string): Promise<readonly string[]>;
  findSentence: FindSentence;
  /** The card word's own dictionary entry, when looked up: its word class picks between tables. */
  entry: DictionaryEntry | null;
  signal: AbortSignal;
}

/** How many of the reader's saved words have their definitions read from this device for one card. */
const DEFINITIONS_READ = 120;

export async function findChooseCard(word: string, language: string, needs: ChooseNeeds): Promise<ChooseCard | null> {
  const sentence = await needs.findSentence(word, language, needs.signal);
  if (!sentence || needs.signal.aborted) return null;
  const token = tokenize(sentence, language).find((t) => t.isWord && standsFor(wordKey(t, language), word, language));
  if (!token) return null;
  const answer = token.text;
  const base = primaryLanguage(language);
  const [book, entries] = await Promise.all([needs.bookWords(language), savedEntries(language, needs.own)]);
  const entryOf = (w: string) => entries.get(w) ?? peekDefinition(language, w);
  // Never a grammar word beside a word that isn't one (Ane, 10 Dec: "a" beside piel and cocina). A book word's class
  // is often not known on this device, and then its tables speak for it: "a" has a noun's table, for the letter's name.
  const grammar = grammarWords(language);
  const fair = grammar(answer, word) ? () => true : (w: string) => !grammar(w);
  const sources: ChooseSources = {
    own: needs.own.filter(fair),
    book: book.filter(fair),
    definitionOf: (w) => {
      const entry = entryOf(w);
      return entry && shortMeaning(entry, language);
    },
    classOf: (w) => classOfEntry(entryOf(w)),
    // The card's own word by the entry it is asked with (its sentence's sense first), any other by its kept entry.
    sensesOf: (w) => sensesOf(w === answer || w === word ? (needs.entry ?? entryOf(w)) : entryOf(w)),
  };
  // The answer's word class, from its own entry: a word with no table of its kind (a numeral, an adverb) is offered
  // beside words of its class that don't change, never beside another kind's forms (Ane, 10 Dec: diez, andar, poder).
  const answerKind = kindOfClass(classOfEntry(needs.entry));
  let others: Candidate[] | null;
  if (choosesFromTables(base)) {
    const [tables] = await Promise.all([loadParadigms(base), levelForms.load(language)]);
    if (!tables) return null;
    const tablesOf: FormTables = { of: (w) => tables.of(w), formOf: (printed) => dictionaryForm(language, printed, tables), gendered: nounsHaveGender(base), infinitiveNouns: infinitivesAreNouns(base) };
    others =
      answerKind === 'other'
        ? unchangingOptions(answer, language, sources, word, (w) => (w === answer ? classOfEntry(needs.entry) : classOfEntry(entryOf(w))))
        : formOptions(answer, word, tablesOf, sources, word, answerKind ?? undefined);
  } else {
    others = unchangingOptions(answer, language, sources, word, (w) => classOfEntry(entryOf(w)));
  }
  const behind = others && (await Promise.all(others.map((other) => wordBehind(language, other))));
  return behind && !needs.signal.aborted ? { sentence, answer, others: behind } : null;
}

/** An option with what stands behind it: its dictionary form where that is another word, and the definition kept on this device. */
async function wordBehind(language: string, { word, lemma, definition }: Candidate): Promise<WordBehind> {
  const entry = definition === null ? await cachedEntry(language, lemma, sourceOf(language).source).catch(() => null) : null;
  const known = definition ?? (entry && shortMeaning(entry, language));
  return {
    word,
    ...(word.toLowerCase() !== lemma.toLowerCase() && { formOf: shownForm(language, lemma) }),
    definition: known && firstListed(known),
  };
}

/**
 * The dictionary form a printed word's level follows; where this device knows none (a language whose levels have no
 * table of forms to follow, as French), the one word whose form table holds it, when only one does ("parlait": parler).
 */
function dictionaryForm(language: string, printed: string, tables: ParadigmTable): string {
  const followed = levelForms.formOf(language, printed);
  if (followed !== printed) return followed;
  const lemmas = tables.lemmasOf(printed);
  return lemmas.length === 1 ? lemmas[0]! : printed;
}

/** An entry's senses, its dictionary form's after its own, "plural of" lines left out; none without an entry. */
function sensesOf(entry: DictionaryEntry | null | undefined): string[] {
  return entry ? [...entry.definitions, ...(entry.lemmaDefinitions ?? [])].filter((d) => !d.formOf).map((d) => d.text) : [];
}

/** The word class of an entry's first line ("Numeral"), or null. */
function classOfEntry(entry: DictionaryEntry | null | undefined): string | null {
  return entry?.definitions[0]?.partOfSpeech.trim() || null;
}

/** The entries of saved words kept on this device, read once per language for a while: definitions and word classes. */
const kept = new Map<string, { words: number; entries: Promise<Map<string, DictionaryEntry>> }>();

function savedEntries(language: string, own: readonly string[]): Promise<Map<string, DictionaryEntry>> {
  const known = kept.get(language);
  if (known && known.words === own.length) return known.entries;
  const { source } = sourceOf(language);
  const entries = Promise.all(
    own.slice(0, DEFINITIONS_READ).map(async (w) => [w, peekDefinition(language, w) ?? (await cachedEntry(language, w, source).catch(() => null))] as const),
  ).then((pairs) => new Map(pairs.filter((pair): pair is readonly [string, DictionaryEntry] => pair[1] !== null)));
  kept.set(language, { words: own.length, entries });
  return entries;
}
