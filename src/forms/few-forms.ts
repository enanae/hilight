/** The forms of a word that say most about it in few words: for a line on the word panel, not for a whole table. */
import type { LaidCard, LaidTable } from './paradigm-layout';

const MOST = 4;
const TENSES = 3;

/** A verb's form for "he" in its first tenses (recolecta, recolectaba, recolectó); of a word without them, its first forms (la casa, las casas). */
export function fewForms([table]: readonly LaidTable[]): string[] {
  const cards = table?.groups[0]?.cards ?? [];
  const tenses = cards.flatMap(({ cells }) => cells.find(({ isHe }) => isHe) ?? []).slice(0, TENSES);
  const cells = tenses.length > 1 ? tenses : (cards[0]?.cells ?? []);
  return [...new Set(cells.map(({ form }) => form))].slice(0, MOST);
}

export const formCards = (tables: readonly LaidTable[]): LaidCard[] => tables.flatMap(({ groups }) => groups.flatMap(({ cards }) => cards));

export const countForms = (tables: readonly LaidTable[]): number => new Set(formCards(tables).flatMap(({ cells }) => cells.map(({ form }) => form))).size;
