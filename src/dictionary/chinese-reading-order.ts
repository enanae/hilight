/**
 * A Chinese character's definitions with its commonest reading's first. Wiktionary lists a character's entries by
 * etymology, the oldest first, not by use: 地 gives dì "earth" before de, the particle that makes 慢慢地 "slowly",
 * and 得 dé "to obtain" before de, the particle in 跑得快. A character standing alone in running text is mostly the
 * reading the analyser's single-character table puts first (hanzi-entries.ts, ordered from CC-CEDICT by
 * scripts/build-hanzi-table.mjs), so the entries read that way come first, and the others keep their order.
 */
import type { Definition, DictionaryEntry } from '../types';
import { hanziTable, readingsOf } from '../text/analysers/hanzi-entries';

/** A reading as the two sources are compared: tone-marked pinyin, lower case. */
const plain = (reading: string) => reading.normalize('NFC').toLowerCase();

/** The place of the first of `common` (commonest first) that the line is read as; past the end when none. */
function rank(line: Definition, common: readonly string[]): number {
  const read = (line.readings ?? []).map(plain);
  const at = common.findIndex((reading) => read.includes(reading));
  return at < 0 ? common.length : at;
}

/** The entry's definitions ordered by `common`, the character's readings commonest first; the entry itself when that changes nothing. */
export function inCommonReadingOrder(entry: DictionaryEntry, common: readonly string[]): DictionaryEntry {
  const readings = common.map(plain);
  if (readings.length < 2 || !entry.definitions.some((line) => line.readings)) return entry;
  const ordered = entry.definitions
    .map((line, place) => ({ line, place, rank: rank(line, readings) }))
    .sort((a, b) => a.rank - b.rank || a.place - b.place)
    .map(({ line }) => line);
  return ordered.every((line, i) => line === entry.definitions[i]) ? entry : { ...entry, definitions: ordered };
}

/** A Chinese entry of one character with its commonest reading's definitions first (see above); any other entry as it is. */
export async function chineseInCommonReadingOrder(language: string, entry: DictionaryEntry): Promise<DictionaryEntry> {
  if (language !== 'zh' || [...entry.word].length !== 1) return entry;
  const known = (await hanziTable())?.get(entry.word);
  return known ? inCommonReadingOrder(entry, readingsOf(known)) : entry;
}
