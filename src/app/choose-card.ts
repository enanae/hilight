/**
 * What a Choose card needs (stories CH2 to CH4): the card's sentence, the word as printed there (the answer), and
 * two other words in the same form. Null when the card can't be fair: no sentence, no form for the answer, or fewer
 * than two fair options; the card then skips Choose for this showing and goes to Produce.
 */
import { cachedEntry, peekDefinition, sourceOf } from '../dictionary/definition-memory';
import { loadParadigms, type ParadigmKind, type ParadigmTable } from '../forms/paradigms';
import { shortMeaning } from '../practice/choices';
import { FORM_TABLE_CHOOSE, formOptions, GENDERLESS, unchangingOptions, type ChooseSources, type FormTables } from '../practice/choose';
import { tokenize, wordKey } from '../text/tokenizer';
import type { DictionaryEntry } from '../types';
import { levelForms } from '../vocab/level-forms';
import { standsFor } from '../vocab/stands-for';
import type { FindSentence } from './components/practice/card-parts';

export interface ChooseCard {
  sentence: string;
  /** The word as printed in the sentence: the right option. */
  answer: string;
  /** The two other options. */
  others: string[];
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
  const base = language.toLowerCase().split('-')[0] ?? '';
  const [book, entries] = await Promise.all([needs.bookWords(language), savedEntries(language, needs.own)]);
  const entryOf = (w: string) => entries.get(w) ?? peekDefinition(language, w);
  const sources: ChooseSources = {
    own: needs.own,
    book,
    definitionOf: (w) => {
      const entry = entryOf(w);
      return entry && shortMeaning(entry);
    },
  };
  let others: string[] | null;
  if (FORM_TABLE_CHOOSE.has(base)) {
    const [tables] = await Promise.all([loadParadigms(base), levelForms.load(language)]);
    if (!tables) return null;
    const tablesOf: FormTables = { of: (w) => tables.of(w), formOf: (printed) => dictionaryForm(language, printed, tables), gendered: !GENDERLESS.has(base) };
    others = formOptions(answer, word, tablesOf, sources, word, kindOf(needs.entry));
  } else {
    others = unchangingOptions(answer, language, sources, word, (w) => entryOf(w)?.definitions[0]?.partOfSpeech || null);
  }
  return others && !needs.signal.aborted ? { sentence, answer, others } : null;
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

/** The word class of an entry's first line, as the form tables name it. */
function kindOf(entry: DictionaryEntry | null): ParadigmKind | undefined {
  const label = entry?.definitions[0]?.partOfSpeech.toLowerCase() ?? '';
  if (label.includes('verb') && !label.includes('adverb')) return 'verb';
  if (label.includes('noun')) return 'noun';
  if (label.includes('adjective')) return 'adj';
  return undefined;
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
