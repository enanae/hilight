/**
 * What an export says again, and what it says anew. Anki replaces a card's text, and its tags, when the file's date is
 * later than the one in Anki, which is the file's own until the reader changes the card there. So the dates in the file
 * are twenty years back: later than those of the exports before, but never than a change the reader made in Anki. What
 * they wrote there always stays.
 */
import type { AnkiCard, AnkiFields } from './package';

/** A card as the words are now, without a date. */
export type FreshCard = Omit<AnkiCard, 'changed'>;

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
const inFile = (time: number): number => time - 20 * YEAR_MS;

/**
 * The date of a card this device exports for the first time, before that of any change: where another device made the
 * card, or this one before its data was deleted, Anki keeps the card it has, which may say more.
 */
export const FIRST_EXPORT = Date.UTC(2001, 0, 1);

/** A card as this device last knew it to be in Anki. */
export interface LastCard extends AnkiCard {
  /**
   * For a card imported from Anki, whose text may be from another device or written by the reader in Anki: what
   * HiLight itself had for the word at the export after that, null until then. Only what differs from it is news.
   */
  seen?: AnkiFields | null;
}

/**
 * The cards of this export, dated: `before` holds the last export's by their guid. The sentence and its book stay those
 * of the first export that had one: HiLight shows where a word was looked up last, which changes as the reader reads,
 * and every such card would be new again. A definition this device no longer has is not taken off a card.
 */
export function datedCards(fresh: readonly FreshCard[], before: ReadonlyMap<string, LastCard>, now: number): LastCard[] {
  return fresh.map(({ fields, ...card }) => {
    const last = before.get(card.guid);
    if (!last) return { ...card, fields, changed: FIRST_EXPORT };
    const seen = last.seen === undefined ? undefined : seenNow(last.seen ?? fields, fields);
    const kept = keptFields(seen ? newsOnly(fields, last.fields, seen) : fields, last.fields);
    return { ...card, fields: kept, changed: sameFields(kept, last.fields) ? last.changed : inFile(now), ...(seen && { seen: fields }) };
  });
}

const FIELDS = ['word', 'reading', 'definition', 'sentence', 'note', 'book'] as const satisfies readonly (keyof AnkiFields)[];
const byField = (text: (name: keyof AnkiFields) => string): AnkiFields => Object.fromEntries(FIELDS.map((name) => [name, text(name)])) as unknown as AnkiFields;

/** What HiLight had before, where a text it had not found yet does not count as another one now that it has. */
const seenNow = (seen: AnkiFields, fresh: AnkiFields): AnkiFields => byField((name) => seen[name] || fresh[name]);

/** The card as it is in Anki, with the texts that changed in HiLight since they were seen. */
const newsOnly = (fresh: AnkiFields, last: AnkiFields, seen: AnkiFields): AnkiFields => byField((name) => (fresh[name] === seen[name] && last[name] !== '' ? last[name] : fresh[name]));

function keptFields(fresh: AnkiFields, last: AnkiFields): AnkiFields {
  return {
    ...fresh,
    ...(last.sentence !== '' && { sentence: last.sentence, book: last.book }),
    definition: fresh.definition || last.definition,
    reading: fresh.reading || last.reading,
  };
}

const sameFields = (a: AnkiFields, b: AnkiFields): boolean => FIELDS.every((name) => a[name] === b[name]);
