/**
 * The single-character table (hanzi-table.ts, built by scripts/build-hanzi-table.mjs) read into entries, and loaded
 * once for everything that needs it: the Chinese analyser, and the dictionary lookup, which puts a character's
 * commonest reading first (chinese-reading-order.ts). The table is its own chunk.
 */

/** What the single-character table gives one character: the token fields it sets. */
export interface HanziEntry {
  /** One line per reading, `pinyin + '\t' + gloss`, commonest first. */
  gloss: string;
  /** The pinyin, only when the character has a single reading. */
  reading?: string;
  /** The traditional form, when it differs and is unambiguous. */
  lookup?: string;
}

export type HanziTable = ReadonlyMap<string, HanziEntry>;

/**
 * Read the table's text (hanzi-table.ts): one row per character, tab-separated:
 * the character, its traditional form or '', then pinyin and gloss per reading.
 */
export function parseHanziTable(text: string): HanziTable {
  const table = new Map<string, HanziEntry>();
  for (const row of text.split('\n')) {
    const [key, lookup, ...fields] = row.split('\t');
    if (!key || fields.length < 2) continue;
    const lines: string[] = [];
    for (let i = 0; i + 1 < fields.length; i += 2) lines.push(`${fields[i]}\t${fields[i + 1]}`);
    const entry: HanziEntry = { gloss: lines.join('\n') };
    if (lines.length === 1) entry.reading = fields[0]!;
    if (lookup) entry.lookup = lookup;
    table.set(key, entry);
  }
  return table;
}

/** One of a character's readings in the table: tone-marked pinyin, and the senses it has today. */
export interface TableReading {
  reading: string;
  gloss: string;
}

/** The table's readings of a character with their glosses, commonest first. */
export function tableReadings(entry: HanziEntry): TableReading[] {
  return entry.gloss.split('\n').map((line) => {
    const [reading = '', gloss = ''] = line.split('\t');
    return { reading, gloss };
  });
}

/** The table's readings of a character, tone-marked pinyin, commonest first. */
export function readingsOf(entry: HanziEntry): string[] {
  return tableReadings(entry).map(({ reading }) => reading);
}

let loading: Promise<HanziTable | undefined> | null = null;

/** The table, from its own chunk, loaded once; undefined when it fails to load. */
export function hanziTable(): Promise<HanziTable | undefined> {
  loading ??= import('./hanzi-table').then(
    (module) => parseHanziTable(module.default),
    (error: unknown) => {
      console.warn('Chinese character table did not load; single characters get no entry', error);
      loading = null;
      return undefined;
    },
  );
  return loading;
}
