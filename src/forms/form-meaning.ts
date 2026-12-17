/**
 * What a verb's form adds to its dictionary form, in a few plain English words, for the word panel's row under the line
 * (word panel family round, 17 Dec 2026): "vivía" is "was doing, used to do (imperfect)", as Japanese 寝ている says
 * "〜ている is doing" (japanese-endings.ts). Study 2C: first for 12 of 17 simulated readers; today's panel, which named
 * only "vivir", was last for 10. The meaning comes first and the grammar book's name last, in brackets.
 *
 * Keyed by the title of the form table's card that holds the form (paradigm-layout.ts), which is English in every
 * language. The present says nothing a reader must work out, so it has no row; nor has a card this list leaves out.
 */
import type { FoundCard } from '../app/components/word-panel/FormCard';

const BY_CARD: Record<string, string> = {
  preterite: 'did, once and finished',
  imperfect: 'was doing, used to do',
  future: 'will do',
  conditional: 'would do',
  'present subjunctive': 'does, after a wish, a doubt or an order',
  'imperfect subjunctive': 'did, after a wish or an “if”',
  imperative: 'an order: do it!',
  'simple past': 'did',
  'subjunctive ii': 'would do; were, after an “if”',
};

/** Forms with a name of their own, by that name (the gerund, the past participle). */
const BY_PLACE: Record<string, string> = {
  gerund: 'doing',
  'past participle': 'done',
};

/** The row's words for the form `found` holds: "was doing, used to do (imperfect)"; null where it adds nothing to say. */
export function formMeaning(found: FoundCard): string | null {
  const place = found.place.toLowerCase();
  if (BY_PLACE[place]) return `${BY_PLACE[place]} (${place})`;
  const title = found.card.title.toLowerCase();
  const meaning = BY_CARD[title];
  // As grammars write them: "imperfect", "subjunctive II".
  const named = title.replace(/\b(i+)\b/g, (numeral) => numeral.toUpperCase());
  return meaning ? `${meaning} (${named})` : null;
}
