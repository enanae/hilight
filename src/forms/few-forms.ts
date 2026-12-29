/** The forms of a word that say most about it in few words: for a line on the word panel, not for a whole table. */
import type { LaidCard, LaidTable } from './paradigm-layout';

/** A card with this many forms has one for each person. */
const PERSONS = 4;
/** he, she or it: the third person, the form most often met in a story. */
const THIRD = 2;
const TENSES = 3;

/** A verb's third person in its first tenses (recolecta, recolectaba, recolectó); of a word with fewer forms, all of them (la casa, las casas). */
export function fewForms([table]: readonly LaidTable[]): string[] {
  const cards = table?.groups[0]?.cards ?? [];
  const tenses = cards.filter(({ cells }) => cells.length >= PERSONS).slice(0, TENSES);
  const forms = tenses.length > 1 ? tenses.map(({ cells }) => cells[THIRD]!.form) : (cards[0]?.cells ?? []).map(({ form }) => form);
  return [...new Set(forms)].slice(0, PERSONS);
}

export const formCards = (tables: readonly LaidTable[]): LaidCard[] => tables.flatMap(({ groups }) => groups.flatMap(({ cards }) => cards));

export const countForms = (tables: readonly LaidTable[]): number => new Set(formCards(tables).flatMap(({ cells }) => cells.map(({ form }) => form))).size;
