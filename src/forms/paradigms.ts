/**
 * The labelled form tables of Other forms (story VT15): per dictionary word, its forms in the cells of the table
 * learners know from grammar books (built by tools/build-paradigms.py from Wiktionary's own tables). A language's
 * file is fetched only when Other forms is first opened, and kept for the session; the browser's cache keeps it
 * after that, as it keeps the rest of the site.
 */
import { gunzipText } from './download';
import { withCompoundHeads } from './compound-heads';
import { withLastVerbs } from './last-verb';
import { slicePauses } from '../reader/slices';
import { ARABIC_MARKS } from '../text/arabic-marks';
import { FormHashes, HASH_START, hashLetters, hashOfForm } from './form-hashes';
import { primaryLanguage } from '../text/word-key';

/** Lines read between two chances to give the page a turn (parseParadigmsInSlices). */
const LINES_A_STEP = 500;
/** Words indexed between two chances to give the page a turn (the index of every form, lemmasOf). */
const WORDS_A_STEP = 100;

/** A personal pronoun's table ('pron', 9 Dec): its subject, object and possessive forms, or its cases; an article's ('art'). */
export type ParadigmKind = 'verb' | 'noun' | 'adj' | 'pron' | 'art';

/**
 * A noun's gender, for its article ("el / los") and so that a Choose option never has another one: masculine,
 * feminine, neuter, common (Swedish, Danish and Dutch en/de words), or either of two ("el / la estudiante").
 */
export type NounGender = 'm' | 'f' | 'n' | 'c' | 'mf' | 'mn';

const GENDERS: ReadonlySet<string> = new Set<NounGender>(['m', 'f', 'n', 'c', 'mf', 'mn']);

/** One word's table: each cell's form, by the cell's name ("ind.pres.1s", "pl"); a cell with no form is absent. */
export interface Paradigm {
  word: string;
  kind: ParadigmKind;
  cells: ReadonlyMap<string, string>;
  /**
   * A cell's other spellings, where the language allows several (Bokmål senga and sengen, dro and drog): the cell's
   * form in `cells` is the most used one. Absent when no cell has another.
   */
  others?: ReadonlyMap<string, readonly string[]>;
  /** A noun's gender, where the file gives it. */
  gender?: NounGender;
}

/** The languages with a table file (public/forms/paradigms.<language>.txt.gz), by primary language subtag. */
export const PARADIGM_LANGUAGES: ReadonlySet<string> = new Set(['es', 'ko', 'fr', 'it', 'pt', 'de', 'nl', 'sv', 'da', 'nb', 'en', 'ru', 'uk', 'pl', 'fi', 'hi', 'ja', 'tr', 'ar']);

/** The table file a language tag reads (pt-BR reads pt's), or null when it has none. */
export function paradigmLanguage(language: string): string | null {
  const base = primaryLanguage(language);
  return PARADIGM_LANGUAGES.has(base) ? base : null;
}

export interface ParadigmTable {
  /**
   * The tables of a dictionary word, one per kind it has (casa is a noun and a verb). A word asked for in lower case
   * finds one the file spells with a capital (German haus finds Haus), as word keys are lower case.
   */
  of(word: string): Paradigm[];
  /** The dictionary words whose tables hold `form` in some cell, in lower case or as spelled (index built on first use). */
  lemmasOf(form: string): string[];
  /**
   * Words that end in a noun but are no compound of it (kanskje, alltid), where the file lists them: the file's
   * compounds are then found from their last noun (compound-heads.ts).
   */
  unsplit?: ReadonlySet<string>;
}

/** Read a table file (the format is described in tools/build-paradigms.py). Lines are decoded when asked for. */
export function parseParadigms(text: string): ParadigmTable {
  const steps = readParadigms(text);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value.table;
  }
}

/**
 * As parseParadigms, giving the browser a turn every few milliseconds, with the index of every form (lemmasOf) made
 * too, so that no word panel has to make it while the reader waits: made on first use, the Spanish one held a phone
 * for 3 s at the first Next word after opening, and Ane's iPhone for longer (13 Dec).
 */
export async function parseParadigmsInSlices(text: string): Promise<ParadigmTable> {
  const steps = readParadigms(text);
  const pause = slicePauses();
  let read: Read | null = null;
  for (;;) {
    const step = steps.next();
    if (step.done) {
      read = step.value;
      break;
    }
    await pause();
  }
  for (const index = read.indexSteps(); !index.next().done; ) await pause();
  return read.table;
}

interface Read {
  table: ParadigmTable;
  /** Makes the index of every form, stopping every few words; lemmasOf makes it in one go if asked first. */
  indexSteps(): Generator<void, void, void>;
}

/** The reading, stopping every LINES_A_STEP lines so that a caller can give the page a turn. */
function* readParadigms(text: string): Generator<void, Read, void> {
  const cellsOf = new Map<string, string[]>();
  const lines = new Map<string, string[]>();
  // Words the file spells with a capital, by their lower case (German Haus).
  const capitalised = new Map<string, string>();
  let unsplit: Set<string> | null = null;
  let count = 0;
  for (let start = 0; start < text.length; ) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = text.length;
    const line = text.slice(start, end);
    start = end + 1;
    if (++count % LINES_A_STEP === 0) yield;
    if (line.startsWith('!unsplit ')) {
      unsplit ??= new Set();
      for (const word of line.slice('!unsplit '.length).split(' ')) if (word) unsplit.add(word);
      continue;
    }
    if (line === '' || line.startsWith('#')) continue;
    if (line.startsWith('@')) {
      const [kind, ...cells] = line.slice(1).split(' ');
      if (kind) cellsOf.set(kind, cells);
      continue;
    }
    const tab = line.indexOf('\t');
    if (tab <= 0) continue;
    // An Arabic verb spelled like another word has its own line under its vowelled headword (مَكَّنَ "to enable" beside
    // مكن, which is مَكُنَ "to be strong"): both are the one word مكن, as on its dictionary page, with a table each.
    const spelled = line.slice(0, tab);
    const word = isArabic(spelled) ? spelled.replace(ARABIC_MARKS, '') : spelled;
    const list = lines.get(word);
    if (list) list.push(line);
    else lines.set(word, [line]);
    const lower = word.toLowerCase();
    if (lower !== word && !capitalised.has(lower)) capitalised.set(lower, word);
  }
  const linesOf = (word: string) => lines.get(word) ?? lines.get(capitalised.get(word) ?? '') ?? [];
  let index: FormHashes | null = null;
  let indexed = false;
  /** Every form of every word, as a hash of its key, to the number of its dictionary word (form-hashes.ts). */
  function* indexSteps(): Generator<void, void, void> {
    if (index) return;
    const made = new FormHashes();
    index = made;
    let id = 0;
    for (const wordLines of lines.values()) {
      if (id % WORDS_A_STEP === WORDS_A_STEP - 1) yield;
      for (const line of wordLines) hashFormsOfLine(line, id, made);
      id++;
    }
    yield* made.groupSteps();
    indexed = true;
  }
  /** Adds the hash of each form a table line has to the index, as `of` reads the line. */
  function hashFormsOfLine(line: string, id: number, into: FormHashes): void {
    const kindStart = line.indexOf('\t') + 1;
    const formsStart = line.indexOf('\t', kindStart) + 1;
    if (formsStart === 0) return;
    const kind = line.slice(kindStart, formsStart - 1);
    const names = cellsOf.get(kind);
    if (!names || !isKind(kind)) return;
    let formsEnd = line.indexOf('\t', formsStart);
    if (formsEnd < 0) formsEnd = line.length;
    if (formsEnd === formsStart) return;
    const spelledEnd = kindStart - 1;
    for (let cell = 0, start = formsStart; start <= formsEnd; cell++) {
      let end = line.indexOf(' ', start);
      if (end < 0 || end > formsEnd) end = formsEnd;
      if (names[cell]) hashCell(line, spelledEnd, start, end, id, into);
      start = end + 1;
    }
  }
  const words = () => [...lines.keys()];
  let wordList: string[] | null = null;
  const table: ParadigmTable = {
    of(word) {
      return linesOf(word).flatMap((line) => {
        const [spelled = word, kind, forms, gender] = line.split('\t');
        const names = kind ? cellsOf.get(kind) : undefined;
        if (!names || !forms || !isKind(kind)) return [];
        const cells = new Map<string, string>();
        const others = new Map<string, string[]>();
        forms.split(' ').forEach((code, i) => {
          const name = names[i];
          const [form = null, ...rest] = code.split('/').map((one) => decode(one, spelled));
          if (form === null || !name) return;
          cells.set(name, form);
          const more = rest.filter((other): other is string => other !== null);
          if (more.length > 0) others.set(name, more);
        });
        return [{ word: spelled, kind, cells, ...(others.size > 0 && { others }), ...(isGender(gender) && { gender }) }];
      });
    },
    lemmasOf(form) {
      if (!indexed) for (const steps = indexSteps(); !steps.next().done; );
      const key = indexKey(form);
      wordList ??= words();
      const list = wordList;
      return index!
        .wordsOf(hashOfForm(key))
        .map((id) => list[id]!)
        .filter((word) => (lines.get(word) ?? []).some((line) => hasForm(line, word, key)));
    },
    ...(unsplit && { unsplit }),
  };
  return { table, indexSteps };
}

/**
 * A word's tables without those of other Arabic words spelled like it (مَكَّنَ "to enable" beside مكن's own مَكُنَ "to be
 * strong"), whose lines carry their vowelled headword: for a screen that shows the word as saved, by its letters only,
 * and so cannot tell which of them the reader met. The word panel, which has the print's vowels, keeps them all.
 */
export function ownTables(paradigms: readonly Paradigm[]): Paradigm[] {
  const own = paradigms.filter((paradigm) => paradigm.word.replace(ARABIC_MARKS, '') === paradigm.word);
  return own.length > 0 ? own : [...paradigms];
}

/** Every spelling in a table's cells, the other spellings included. */
export function everyForm(paradigm: Paradigm): Set<string> {
  const forms = new Set(paradigm.cells.values());
  for (const more of paradigm.others?.values() ?? []) for (const form of more) forms.add(form);
  return forms;
}

/** A cell's spellings, the most used first; empty when the cell has no form. */
export function spellingsOf(paradigm: Paradigm, cell: string): string[] {
  const form = paradigm.cells.get(cell);
  return form === undefined ? [] : [form, ...(paradigm.others?.get(cell) ?? [])];
}

/**
 * The table as a reader who met `met` (or a form met more often) should see it: a cell whose other spelling was met shows
 * that spelling instead of the most used one (a book that prints sengen shows sengen, not senga).
 */
export function asMet(paradigm: Paradigm, met: (form: string) => boolean): Paradigm {
  if (!paradigm.others) return paradigm;
  let cells: Map<string, string> | null = null;
  for (const [cell, more] of paradigm.others) {
    const form = paradigm.cells.get(cell);
    if (form === undefined || met(form)) continue;
    const other = more.find(met);
    if (other === undefined) continue;
    cells ??= new Map(paradigm.cells);
    cells.set(cell, other);
  }
  return cells ? { ...paradigm, cells } : paradigm;
}

/**
 * How a form is found: in lower case, and without Arabic vowel marks. Arabic tables keep the marks, so that they show how
 * each form is said (كَتَبْتُ), while books mostly print the letters alone (كتبت) and the app keys words without them.
 */
function indexKey(form: string): string {
  return form.toLowerCase().replace(ARABIC_MARKS, '');
}

/** Whether a line's word is Arabic, by its first letter: the other languages' lines are read without a look for marks. */
function isArabic(word: string): boolean {
  const code = word.charCodeAt(0);
  return code >= 0x0600 && code <= 0x06ff;
}

function isGender(gender: string | undefined): gender is NounGender {
  return gender !== undefined && GENDERS.has(gender);
}

function isKind(kind: string | undefined): kind is ParadigmKind {
  return kind === 'verb' || kind === 'noun' || kind === 'adj' || kind === 'pron' || kind === 'art';
}

/** Adds the hash of each spelling of one cell ("4a/4en") to the index; none when its first spelling has no form, as in `of`. */
function hashCell(line: string, spelledEnd: number, start: number, end: number, id: number, into: FormHashes): void {
  for (let from = start, first = true; from <= end; first = false) {
    let to = line.indexOf('/', from);
    if (to < 0 || to > end) to = end;
    const hash = hashOfCode(line, spelledEnd, from, to);
    if (hash === null && first) return;
    if (hash !== null) into.add(hash, id);
    from = to + 1;
  }
}

/** The hash of the form one spelling's code makes (as decode does), read from the line itself; null when it makes none. */
function hashOfCode(line: string, spelledEnd: number, from: number, to: number): number | null {
  if (to === from) return null;
  const first = line.charCodeAt(from);
  if (first === EQUALS && to === from + 1) return hashLetters(HASH_START, line, 0, spelledEnd);
  let digits = from;
  let kept = 0;
  for (let code = first; code >= ZERO && code <= NINE && digits < to; code = line.charCodeAt(++digits)) kept = kept * 10 + code - ZERO;
  if (digits === from) return null;
  return hashLetters(hashLetters(HASH_START, line, 0, Math.min(kept, spelledEnd)), line, digits, to);
}

/** Whether one of a word's table lines has a form with this key (a check of a word found by the form's hash). */
function hasForm(line: string, word: string, key: string): boolean {
  const [spelled = word, , forms = ''] = line.split('\t');
  return forms.split(' ').some((code) => {
    const spellings = code.split('/').map((one) => decode(one, spelled));
    return spellings[0] !== null && spellings.some((form) => form !== null && indexKey(form) === key);
  });
}

const EQUALS = 61;
const ZERO = 48;
const NINE = 57;

/** One spelling's code ("4a/4en" is two: senga and sengen). "-" none, "=" the word itself, else the number of the word's letters kept and the rest ("3go" from tener). */
function decode(code: string, word: string): string | null {
  if (code === '-' || code === '') return null;
  if (code === '=') return word;
  const match = /^(\d+)(.*)$/su.exec(code);
  if (!match) return null;
  return word.slice(0, Number(match[1])) + match[2];
}

/**
 * A language's table file as the app reads it: Korean and Japanese verbs the file has no row for take their last verb's
 * forms; Norwegian compound nouns take their last noun's, and a genitive is its noun's form.
 */
export function languageParadigms(language: string, text: string): ParadigmTable {
  return withCompoundHeads(language, withLastVerbs(language, parseParadigms(text)));
}

/** As languageParadigms, read in slices: for the app, which reads a file while the reader reads. */
async function languageParadigmsInSlices(language: string, text: string): Promise<ParadigmTable> {
  return withCompoundHeads(language, withLastVerbs(language, await parseParadigmsInSlices(text)));
}

const loads = new Map<string, Promise<ParadigmTable | null>>();
const loaded = new Map<string, ParadigmTable>();

/** The language's tables if they have been fetched already, else null: for a line drawn at once, that cannot wait. */
export function loadedParadigms(tag: string): ParadigmTable | null {
  const language = paradigmLanguage(tag);
  return language ? (loaded.get(language) ?? null) : null;
}

/** The language's tables, fetched once; null when it has none or the file could not be fetched (tried again next time). */
export function loadParadigms(tag: string, fetcher: typeof fetch = (url) => fetch(url)): Promise<ParadigmTable | null> {
  const language = paradigmLanguage(tag);
  if (!language) return Promise.resolve(null);
  let pending = loads.get(language);
  if (!pending) {
    const base = typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/';
    pending = fetcher(`${base}forms/paradigms.${language}.txt.gz`)
      .then(async (response) => (response.ok ? languageParadigmsInSlices(language, await gunzipText(new Uint8Array(await response.arrayBuffer()))) : null))
      .catch(() => null)
      .then((table) => {
        if (!table) loads.delete(language);
        else loaded.set(language, table);
        return table;
      });
    loads.set(language, pending);
  }
  return pending;
}
