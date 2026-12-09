/**
 * A Chinese character's definitions in the order of its use today. Wiktionary lists a character's entries by
 * etymology, the oldest first, and within an entry the oldest sense first: 地 gives dì "earth" before de, the particle
 * that makes 慢慢地 "slowly"; 得 dé "to obtain" before the de of 跑得快; 會 "union; group" before "can"; 能 "a kind of
 * bear" before "can". The app's single-character table (hanzi-entries.ts, from CC-CEDICT, ordered by
 * scripts/build-hanzi-table.mjs) has each reading commonest first, each with the senses it is used in now. So:
 * 1. the entries read the table's commonest way come first, the others keeping their order;
 * 2. of them, the first sense that says the gloss's first sense comes first; else its second, and so on. A gloss
 *    sense only in brackets ("(completed action marker)") names none, and the order stays.
 */
import type { Definition, DictionaryEntry } from '../types';
import { meaningNaming } from '../app/sense-fit';
import { hanziTable, tableReadings, type TableReading } from '../text/analysers/hanzi-entries';

/** A reading as the two sources are compared: tone-marked pinyin, lower case. */
const plain = (reading: string) => reading.normalize('NFC').toLowerCase();

/** The place of the first of `common` (commonest first) that the line is read as; past the end when none. */
function rank(line: Definition, common: readonly string[]): number {
  const read = (line.readings ?? []).map(plain);
  const at = common.findIndex((reading) => read.includes(reading));
  return at < 0 ? common.length : at;
}

/** The entry's definitions in the order of `common`, the character's readings commonest first (see above); the entry itself when that changes nothing. */
export function inCommonReadingOrder(entry: DictionaryEntry, common: readonly TableReading[]): DictionaryEntry {
  const readings = common.map(({ reading }) => plain(reading));
  const read = entry.definitions.some((line) => line.readings);
  const ordered = entry.definitions
    .map((line, place) => ({ line, place, rank: read ? rank(line, readings) : 0 }))
    .sort((a, b) => a.rank - b.rank || a.place - b.place);
  // Of the commonest reading's senses (all of them when the page gave no readings), the one its gloss names.
  const commonest = ordered.filter(({ line, rank }) => rank === 0 && !line.formOf).map(({ line }) => line);
  const named = firstNamed(commonest.map((line) => line.text), common[0]?.gloss ?? '');
  const lines = ordered.map(({ line }) => line);
  const first = named > 0 ? commonest[named]! : null;
  const definitions = first ? [first, ...lines.filter((line) => line !== first)] : lines;
  return definitions.every((line, i) => line === entry.definitions[i]) ? entry : { ...entry, definitions };
}

/** The index of the first meaning that says the gloss's first sense, else its second, and so on; -1 when none does. */
function firstNamed(meanings: readonly string[], gloss: string): number {
  for (const sense of gloss.split(';')) {
    const at = meaningNaming(meanings, sense);
    if (at >= 0) return at;
  }
  return -1;
}

/** A Chinese entry of one character in the order of its use today (see above); any other entry as it is. */
export async function chineseInCommonReadingOrder(language: string, entry: DictionaryEntry): Promise<DictionaryEntry> {
  if (language !== 'zh' || [...entry.word].length !== 1) return entry;
  const known = (await hanziTable())?.get(entry.word);
  return known ? inCommonReadingOrder(entry, tableReadings(known)) : entry;
}
