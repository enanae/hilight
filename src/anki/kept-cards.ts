/**
 * What an export says again, and what it says anew. Anki replaces a card's text when the file's is newer, and with it
 * anything the reader wrote on that card in Anki. So a card whose text is the same as in the last export keeps the
 * date it had then, and Anki leaves it alone.
 */
import type { AnkiCard, AnkiFields } from './package';

/** A card as the words are now, without a date. */
export type FreshCard = Omit<AnkiCard, 'changed'>;

/**
 * The cards of this export, dated: `before` holds the last export's by their guid. The sentence and its book stay those
 * of the first export that had one: HiLight shows where a word was looked up last, which changes as the reader reads,
 * and every such card would be new again. A definition this device no longer has is not taken off a card.
 */
export function datedCards(fresh: readonly FreshCard[], before: ReadonlyMap<string, AnkiCard>, now: number): AnkiCard[] {
  return fresh.map(({ guid, fields }) => {
    const last = before.get(guid);
    if (!last) return { guid, fields, changed: now };
    const kept = keptFields(fields, last.fields);
    return { guid, fields: kept, changed: sameFields(kept, last.fields) ? last.changed : now };
  });
}

function keptFields(fresh: AnkiFields, last: AnkiFields): AnkiFields {
  return {
    ...fresh,
    ...(last.sentence !== '' && { sentence: last.sentence, book: last.book }),
    definition: fresh.definition || last.definition,
    reading: fresh.reading || last.reading,
  };
}

const sameFields = (a: AnkiFields, b: AnkiFields): boolean => (Object.keys(a) as (keyof AnkiFields)[]).every((name) => a[name] === b[name]);
