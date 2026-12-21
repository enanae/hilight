/**
 * The index of every form in a language's tables (ParadigmTable.lemmasOf), kept as numbers: each form's hash beside
 * the number of its dictionary word, grouped by hash. Made as a map from each form's text to a list of words, the
 * Spanish index made about 290 MB of short-lived strings and lists in the first seconds after every book was opened,
 * which Chrome gives back at once but Safari on iPhone holds for long after (20 Dec 2026: the long Spanish book that
 * closed on Ane's iPhone). Here no form is ever written out: its hash is read from the letters of the table file, and
 * the whole index is two arrays of numbers, about 9 MB for Spanish. A word found by hash is checked against its own
 * forms before it is given, so two forms that share a hash never mix.
 */

/** Hashes are kept to 30 bits, small enough that Chrome keeps each as a plain number, never as an object of its own. */
const SMALL = 0x3fffffff;
const FNV_START = 0x811c9dc5 & SMALL;
const FNV_PRIME = 0x01000193;
/** Hashes are grouped by their lowest bits, about this many forms a group. */
const FORMS_A_GROUP = 8;
/** Forms grouped between two chances to give the page a turn. */
const FORMS_A_STEP = 50_000;

/** Arabic vowel marks, superscript alef and tatweel (as ARABIC_MARKS): left out of a form's key. */
function isArabicMark(code: number): boolean {
  return (code >= 0x064b && code <= 0x0652) || code === 0x0670 || code === 0x0640;
}

const lowerOfLetter = new Map<number, string>();

/**
 * Adds one letter to a hash as the form's key has it (paradigms.ts indexKey): in lower case, without Arabic marks.
 * Letter by letter lower case is the same as the whole form's for every language with a table file (the tests read
 * every form of each to prove it).
 */
export function hashLetter(hash: number, code: number): number {
  if (code < 128) return Math.imul(hash ^ (code >= 65 && code <= 90 ? code + 32 : code), FNV_PRIME) & SMALL;
  if (isArabicMark(code)) return hash;
  let lower = lowerOfLetter.get(code);
  if (lower === undefined) {
    lower = String.fromCharCode(code).toLowerCase();
    lowerOfLetter.set(code, lower);
  }
  for (let i = 0; i < lower.length; i++) {
    const one = lower.charCodeAt(i);
    if (!isArabicMark(one)) hash = Math.imul(hash ^ one, FNV_PRIME) & SMALL;
  }
  return hash;
}

/** Adds the letters of `text` from `start` to `end` to a hash. */
export function hashLetters(hash: number, text: string, start: number, end: number): number {
  for (let i = start; i < end; i++) hash = hashLetter(hash, text.charCodeAt(i));
  return hash;
}

/** A form's hash, as the index keeps it. */
export function hashOfForm(form: string): number {
  return hashLetters(FNV_START, form, 0, form.length);
}

export const HASH_START = FNV_START;

/** The pairs of form hash and word number, gathered in the order of the words, then grouped by hash. */
export class FormHashes {
  private hashes = new Uint32Array(1 << 16);
  private words = new Uint32Array(1 << 16);
  private count = 0;
  /** Where each group starts in the grouped arrays, once grouped. */
  private groups: Uint32Array | null = null;
  private mask = 0;

  add(hash: number, word: number): void {
    if (this.count === this.hashes.length) {
      this.hashes = grown(this.hashes);
      this.words = grown(this.words);
    }
    this.hashes[this.count] = hash;
    this.words[this.count] = word;
    this.count++;
  }

  /** Groups the pairs by hash, keeping each group in the order of the words, stopping every few thousand pairs. */
  *groupSteps(): Generator<void, void, void> {
    let size = 1;
    while (size * FORMS_A_GROUP < this.count) size <<= 1;
    const mask = size - 1;
    const starts = new Uint32Array(size + 1);
    for (let i = 0; i < this.count; i++) {
      starts[(this.hashes[i]! & mask) + 1]!++;
      if (i % FORMS_A_STEP === FORMS_A_STEP - 1) yield;
    }
    for (let g = 0; g < size; g++) starts[g + 1]! += starts[g]!;
    const next = starts.slice(0, size);
    const hashes = new Uint32Array(this.count);
    const words = new Uint32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const at = next[this.hashes[i]! & mask]!++;
      hashes[at] = this.hashes[i]!;
      words[at] = this.words[i]!;
      if (i % FORMS_A_STEP === FORMS_A_STEP - 1) yield;
    }
    this.hashes = hashes;
    this.words = words;
    this.groups = starts;
    this.mask = mask;
  }

  /** The numbers of the words with a form of this hash, each once, in the order of the words. Grouped first. */
  wordsOf(hash: number): number[] {
    const groups = this.groups;
    if (!groups) return [];
    const group = hash & this.mask;
    const found: number[] = [];
    for (let i = groups[group]!; i < groups[group + 1]!; i++) {
      if (this.hashes[i] !== hash) continue;
      const word = this.words[i]!;
      if (found[found.length - 1] !== word) found.push(word);
    }
    return found;
  }
}

function grown(array: Uint32Array): Uint32Array<ArrayBuffer> {
  const bigger = new Uint32Array(array.length * 2);
  bigger.set(array);
  return bigger;
}
