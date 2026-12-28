/**
 * A table of word forms (built outside the app, see public/forms/NOTICE.txt):
 * for each printed form, the dictionary forms it can belong to, in the table's
 * order. The file is kept as the one string it arrives as; the index is two
 * typed arrays, so a table of a million forms costs the text plus a few
 * megabytes, not a million strings.
 *
 * The file ("#hilight-forms 1 lemma-edits"): a header line, then one line per
 * dictionary form, sorted: the form, then its other forms as edits separated
 * by spaces. An edit is one base-36 digit k (the number of letters shared
 * with the dictionary form, at most 35) and the rest of the form, with "|r"
 * after it when the form has several dictionary forms (r: this one's place in
 * the form's list). A line with no edits is a word that has no other form.
 *
 * Index:
 * - `lines`: where each line starts, for finding a dictionary form by halving
 *   (the lines are sorted by code point, which for these scripts is the order
 *   of UTF-16 code units JavaScript compares);
 * - `slots`: an open-addressed hash table of the edits, keyed by the form the
 *   edit spells; a slot holds the edit's offset in the text plus one.
 *
 * Lookups compare characters in place and make strings only for an answer.
 */
import { wordKeyOf } from '../text/word-key';
import { browserYield } from '../browser-turns';


const HEADER = '#hilight-forms 1 lemma-edits';
const SPACE = 32;
const NEWLINE = 10;
const BAR = 124;

/** The table that decides whose level a word shows. */
export const followedByLevels = (table: FormTable): FormTable => table.forLevels ?? table;

export interface FormTable {
  /**
   * The dictionary forms the table gives for a form, in its order; [] when it
   * lists the word as a dictionary form with no other dictionary form; null
   * when the word is not in the table. `key` is normalised as the table was
   * built (see tableKey).
   */
  candidates(key: string): string[] | null;
  /** How many forms the table lists for a dictionary form (0 when it lists none). */
  family(lemma: string): number;
  /** Forms that list this dictionary form among theirs (not the form itself). */
  formsOf(lemma: string): string[];
  /** Pairs of a form and a dictionary form, and dictionary forms (lines). */
  readonly size: { pairs: number; lemmas: number };
  /**
   * The table that levels follow, where it is another one: "girls" has the level of "boy" in Spanish, and the definition
   * "girl" (word-pairs.ts). Everything else asks this table. Read it with followedByLevels.
   */
  readonly forLevels?: FormTable;
  /** The table as it was before each spelling's usual word was moved to the front (usual.ts); absent where none was. */
  readonly withoutUsual?: FormTable;
  /** The word a spelling usually is, as counted in real text (usual.ts); undefined where none was counted. */
  usualWord?(key: string): string | undefined;
  /** Whether the list of words that share a level (word-pairs.ts) says which word this one follows; only in the table that levels follow. */
  isPaired?(key: string): boolean;
  /** Set on a table that finds the words it does not list as version 2.5.0 did, for the levels given there (usual-lists.ts). */
  readonly asIn2_5?: true;
}

/** Digit value of a base-36 character, or -1. */
function digit(code: number): number {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 97 && code <= 122) return code - 87;
  return -1;
}

/** FNV-1a over UTF-16 code units, continued from `hash`. */
function mix(hash: number, code: number): number {
  return Math.imul(hash ^ code, 16777619) >>> 0;
}
const FNV_START = 2166136261;

function hashOf(word: string): number {
  let h = FNV_START;
  for (let i = 0; i < word.length; i++) h = mix(h, word.charCodeAt(i));
  return h;
}

/**
 * A table's index, apart from its text: what indexing a file gives, and what a worker hands back to the page
 * (index-aside.ts): two typed arrays travel without a copy, so the page gets a table without indexing it.
 */
export interface TableIndex {
  lines: Uint32Array;
  slots: Uint32Array;
  /** Edits in the file: pairs of a form and a dictionary form. */
  pairs: number;
  /** Lines: dictionary forms. */
  lemmas: number;
}

/** Index a table file at once; throws on a file that is not one. Indexing the 8 MB Spanish table takes about 0.1 s on a laptop, over 1 s on a phone. */
export function indexFormTable(text: string): TableIndex {
  const steps = indexTable(text);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** Read a table file at once; throws on a file that is not one. */
export function parseFormTable(text: string): FormTable {
  return tableFromIndex(text, indexFormTable(text));
}

/** Read a table file in slices of about `sliceMs`, giving the page a turn between them, so that reading never holds the page for long. */
export async function parseFormTableInSlices(text: string, sliceMs = 8): Promise<FormTable> {
  const steps = indexTable(text);
  let started = performance.now();
  for (;;) {
    const step = steps.next();
    if (step.done) return tableFromIndex(text, step.value);
    if (performance.now() - started >= sliceMs) {
      await browserYield();
      started = performance.now();
    }
  }
}

/** The indexing, stopping at every few thousand lines (and every 256 K characters of the first pass) so a caller can give the page a turn. */
function* indexTable(text: string): Generator<void, TableIndex, void> {
  if (!text.startsWith(HEADER)) throw new Error('Not a forms table');
  const end = text.length;

  // Count lines and edits first, so the arrays are allocated once.
  let lineCount = 0;
  let spaceCount = 0;
  let firstLine = text.indexOf('\n') + 1;
  if (firstLine === 0) firstLine = end;
  for (let i = firstLine; i < end; i++) {
    const c = text.charCodeAt(i);
    if (c === NEWLINE) lineCount++;
    else if (c === SPACE) spaceCount++;
    if ((i & 0x3ffff) === 0) yield;
  }
  if (end > firstLine && text.charCodeAt(end - 1) !== NEWLINE) lineCount++;

  const lines = new Uint32Array(lineCount + 1);
  // At least half again as many slots as edits (filled at most two thirds, about half for Spanish).
  let size = 1;
  while (size < spaceCount * 1.5) size <<= 1;
  const slots = new Uint32Array(Math.max(size, 2));
  const mask = slots.length - 1;

  let line = 0;
  let pos = firstLine;
  while (pos < end) {
    if ((line & 1023) === 1023) yield;
    let lineEnd = text.indexOf('\n', pos);
    if (lineEnd < 0) lineEnd = end;
    lines[line++] = pos;
    let at = text.indexOf(' ', pos);
    const lemmaEnd = at < 0 || at > lineEnd ? lineEnd : at;
    while (at >= 0 && at < lineEnd) {
      const edit = at + 1;
      const k = digit(text.charCodeAt(edit));
      let h = FNV_START;
      for (let i = 0; i < k && pos + i < lemmaEnd; i++) h = mix(h, text.charCodeAt(pos + i));
      let i = edit + 1;
      for (; i < lineEnd; i++) {
        const c = text.charCodeAt(i);
        if (c === SPACE || c === BAR) break;
        h = mix(h, c);
      }
      let slot = h & mask;
      while (slots[slot] !== 0) slot = (slot + 1) & mask;
      slots[slot] = edit + 1;
      at = text.indexOf(' ', edit);
    }
    pos = lineEnd + 1;
  }
  // One past the last line's newline (or past the end when the file has none), so that line n ends at lines[n + 1] - 1.
  lines[line] = pos;
  return { lines, slots, pairs: spaceCount, lemmas: line };
}

/** The table a file and its index make (the index from indexFormTable, here or in a worker). */
export function tableFromIndex(text: string, { lines, slots, pairs, lemmas: lineTotal }: TableIndex): FormTable {
  const mask = slots.length - 1;

  /** The line holding text offset `offset`. */
  function lineAt(offset: number): number {
    let low = 0;
    let high = lineTotal - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (lines[middle]! <= offset) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  /** The end of the dictionary form at the start of line `n`. */
  function lemmaEndOf(n: number): number {
    const start = lines[n]!;
    const stop = lines[n + 1]! - 1;
    for (let i = start; i < stop; i++) if (text.charCodeAt(i) === SPACE) return i;
    return stop;
  }

  /** Compare `word` with line n's dictionary form: <0, 0, >0. */
  function compareLemma(word: string, n: number): number {
    const start = lines[n]!;
    const stop = lemmaEndOf(n);
    const length = stop - start;
    const shared = Math.min(word.length, length);
    for (let i = 0; i < shared; i++) {
      const d = word.charCodeAt(i) - text.charCodeAt(start + i);
      if (d !== 0) return d;
    }
    return word.length - length;
  }

  /** The line whose dictionary form is `word`, or -1. */
  function findLemma(word: string): number {
    let low = 0;
    let high = lineTotal - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      const d = compareLemma(word, middle);
      if (d === 0) return middle;
      if (d < 0) high = middle - 1;
      else low = middle + 1;
    }
    return -1;
  }

  /** Whether the edit at `edit` spells `word`, with line n's dictionary form; its rank (0 when none) or -1. */
  function editRank(word: string, edit: number, n: number): number {
    const k = digit(text.charCodeAt(edit));
    if (k < 0 || word.length < k) return -1;
    const start = lines[n]!;
    for (let i = 0; i < k; i++) if (word.charCodeAt(i) !== text.charCodeAt(start + i)) return -1;
    let i = edit + 1;
    let w = k;
    const stop = lines[n + 1]! - 1;
    for (; i < stop; i++) {
      const c = text.charCodeAt(i);
      if (c === SPACE || c === BAR) break;
      if (w >= word.length || word.charCodeAt(w) !== c) return -1;
      w++;
    }
    if (w !== word.length) return -1;
    if (i < stop && text.charCodeAt(i) === BAR) {
      let rank = 0;
      for (i++; i < stop; i++) {
        const c = text.charCodeAt(i);
        if (c < 48 || c > 57) break;
        rank = rank * 10 + c - 48;
      }
      return rank;
    }
    return 0;
  }

  const lemmaOf = (n: number) => text.slice(lines[n]!, lemmaEndOf(n));

  return {
    size: { pairs, lemmas: lineTotal },

    candidates(key) {
      const found: { rank: number; lemma: string }[] = [];
      let slot = hashOf(key) & mask;
      while (slots[slot] !== 0) {
        const edit = slots[slot]! - 1;
        const n = lineAt(edit);
        const rank = editRank(key, edit, n);
        if (rank >= 0) found.push({ rank, lemma: lemmaOf(n) });
        slot = (slot + 1) & mask;
      }
      if (found.length > 0) {
        found.sort((a, b) => a.rank - b.rank || (a.lemma < b.lemma ? -1 : a.lemma > b.lemma ? 1 : 0));
        return found.map((f) => f.lemma);
      }
      return findLemma(key) >= 0 ? [] : null;
    },

    family(lemma) {
      const n = findLemma(lemma);
      if (n < 0) return 0;
      let count = 0;
      const stop = lines[n + 1]! - 1;
      for (let i = lines[n]!; i < stop; i++) if (text.charCodeAt(i) === SPACE) count++;
      return count;
    },

    formsOf(lemma) {
      const n = findLemma(lemma);
      if (n < 0) return [];
      const stop = lines[n + 1]! - 1;
      const result: string[] = [];
      for (const part of text.slice(lemmaEndOf(n) + 1, stop).split(' ')) {
        if (!part) continue;
        const k = digit(part.charCodeAt(0));
        const bar = part.indexOf('|');
        const form = lemma.slice(0, k) + part.slice(1, bar < 0 ? undefined : bar);
        if (form !== lemma) result.push(form);
      }
      return result;
    },
  };
}

/**
 * Tables read together, in order (Norwegian: Norsk ordbank, then the
 * Wiktionary supplement): a form's dictionary forms are the first table's,
 * then the others' not already given; a family is counted over all tables.
 */
export function joinTables(tables: FormTable[]): FormTable {
  if (tables.length === 1) return tables[0]!;
  return {
    size: tables.reduce((sum, t) => ({ pairs: sum.pairs + t.size.pairs, lemmas: sum.lemmas + t.size.lemmas }), { pairs: 0, lemmas: 0 }),
    candidates(key) {
      let result: string[] | null = null;
      // A table that only lists the spelling as a dictionary form of its own, with nothing to say about what else
      // it is, does not put it before the readings another table gives in order: the Nynorsk table (read first)
      // has "var", "gjorde", "sto" as rare words of their own, and Bokmål's "var" (være), "gjorde" (gjøre) and
      // "sto" (stå) were read as those (story N7). A table that names the spelling itself among others keeps its place.
      let ownOnly = false;
      for (const table of tables) {
        const found = table.candidates(key);
        if (found === null) continue;
        if (result === null) result = [];
        if (found.length === 0) {
          ownOnly = true;
          continue;
        }
        // Listed as a dictionary form in one table and as a form of others in another: it is both.
        for (const lemma of found) if (!result.includes(lemma)) result.push(lemma);
      }
      if (result && ownOnly && !result.includes(key)) result.push(key);
      if (result && result.length === 1 && result[0] === key) return [];
      return result;
    },
    family: (lemma) => tables.reduce((sum, table) => sum + table.family(lemma), 0),
    formsOf: (lemma) => [...new Set(tables.flatMap((table) => table.formsOf(lemma)))],
  };
}

/** A word as the tables were built: its key (src/text/word-key.ts; Arabic without vowel marks and tatweel). */
export function tableKey(language: string, word: string): string {
  return wordKeyOf(word, language);
}

