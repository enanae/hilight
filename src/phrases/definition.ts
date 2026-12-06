/**
 * A saved phrase's definition and where it came from (story PD1): the dictionary's entry for the phrase, a machine
 * translation, or the reader's own. The dictionary's entry or the reader's own comes first; a translation is the
 * definition only when there is neither, and may sit under a dictionary entry. A definition found later never
 * replaces one from the dictionary or one the reader wrote.
 */
import type { PhraseDefinition, SavedPhrase } from './db';

/** The label shown beside a definition, naming where it came from. */
export type DefinitionSource = 'Dictionary' | 'Translation' | 'Yours';

export interface ShownDefinition {
  /** What the reader reads: a dictionary entry headed by its own form ("echar de menos: to miss"). */
  shown: string;
  /** The definition alone, for Practice. */
  text: string;
  source: DefinitionSource;
}

const SOURCE: Record<PhraseDefinition['from'], DefinitionSource> = { dictionary: 'Dictionary', yours: 'Yours' };

/** A definition as shown: a dictionary entry headed by its form. */
export function shownOf(definition: PhraseDefinition): ShownDefinition {
  const shown = definition.head ? `${definition.head}: ${definition.text}` : definition.text;
  return { shown, text: definition.text, source: SOURCE[definition.from] };
}

/** A translation as a definition. */
export const translationShown = (text: string): ShownDefinition => ({ shown: text, text, source: 'Translation' });

/** The phrase's definition, labelled with its source, or null when it has none ("No translation yet"). */
export function definitionOf(row: Pick<SavedPhrase, 'definition' | 'translation'>): ShownDefinition | null {
  if (row.definition) return shownOf(row.definition);
  return row.translation ? translationShown(row.translation) : null;
}

/** Whether a saved phrase has no definition of any kind. */
export const lacksDefinition = (row: Pick<SavedPhrase, 'definition' | 'translation'>): boolean => !row.definition && !row.translation;

/** The translation shown under a dictionary entry, when there is one (PD2). */
export function translationUnder(row: Pick<SavedPhrase, 'definition' | 'translation'>): string | null {
  return row.definition?.from === 'dictionary' && row.translation ? row.translation : null;
}

/** What was found for a phrase while its panel was open, kept with it when it is saved. */
export interface Found {
  translation: string | null;
  definition: PhraseDefinition | null;
}

export const NOTHING_FOUND: Found = { translation: null, definition: null };

/**
 * The row with what was found added where it has nothing: a dictionary entry where there is no definition, a
 * translation where there is none. The reader's own replaces a dictionary entry (they wrote it in its place), never
 * the other way round. Returns the row itself when nothing changes.
 */
export function withFound<T extends Pick<SavedPhrase, 'definition' | 'translation'>>(row: T, found: Found): T {
  let next = row;
  const own = found.definition?.from === 'yours';
  if (found.definition && (!row.definition || (own && row.definition.text !== found.definition.text))) next = { ...next, definition: found.definition };
  if (found.translation && !row.translation) next = { ...next, translation: found.translation };
  return next;
}

/** The reader's own definition (PD4); empty text keeps nothing. */
export function ownDefinition(text: string): PhraseDefinition | null {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean ? { text: clean, from: 'yours' } : null;
}

/** The definition alone, whatever its source, for Practice: the right answer and the wrong choices (PD7). */
export function definitionText(row: Pick<SavedPhrase, 'definition' | 'translation'> | undefined | null): string | null {
  return row ? (definitionOf(row)?.text ?? null) : null;
}
