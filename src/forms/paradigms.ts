/**
 * The labelled form tables of Other forms (story VT15): per dictionary word, its forms in the cells of the table
 * learners know from grammar books (built by tools/build-paradigms.py from Wiktionary's own tables). A language's
 * file is fetched only when Other forms is first opened, and kept for the session; the browser's cache keeps it
 * after that, as it keeps the rest of the site.
 */
import { gunzipText } from './download';
import { withLastVerbs } from './last-verb';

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
  /** A noun's gender, where the file gives it. */
  gender?: NounGender;
}

/** The languages with a table file (public/forms/paradigms.<language>.txt.gz), by primary language subtag. */
export const PARADIGM_LANGUAGES: ReadonlySet<string> = new Set(['es', 'ko', 'fr', 'it', 'pt', 'de', 'nl', 'sv', 'da', 'nb', 'en', 'ru', 'pl', 'fi', 'hi', 'ja', 'tr']);

/** The table file a language tag reads (pt-BR reads pt's), or null when it has none. */
export function paradigmLanguage(language: string): string | null {
  const base = language.toLowerCase().split(/[-_]/)[0] ?? '';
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
}

/** Read a table file (the format is described in tools/build-paradigms.py). Lines are decoded when asked for. */
export function parseParadigms(text: string): ParadigmTable {
  const cellsOf = new Map<string, string[]>();
  const lines = new Map<string, string[]>();
  // Words the file spells with a capital, by their lower case (German Haus).
  const capitalised = new Map<string, string>();
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith('#')) continue;
    if (line.startsWith('@')) {
      const [kind, ...cells] = line.slice(1).split(' ');
      if (kind) cellsOf.set(kind, cells);
      continue;
    }
    const tab = line.indexOf('\t');
    if (tab <= 0) continue;
    const word = line.slice(0, tab);
    const list = lines.get(word);
    if (list) list.push(line);
    else lines.set(word, [line]);
    const lower = word.toLowerCase();
    if (lower !== word && !capitalised.has(lower)) capitalised.set(lower, word);
  }
  const linesOf = (word: string) => lines.get(word) ?? lines.get(capitalised.get(word) ?? '') ?? [];
  let lemmas: Map<string, string[]> | null = null;
  const table: ParadigmTable = {
    of(word) {
      return linesOf(word).flatMap((line) => {
        const [spelled = word, kind, forms, gender] = line.split('\t');
        const names = kind ? cellsOf.get(kind) : undefined;
        if (!names || !forms || !isKind(kind)) return [];
        const cells = new Map<string, string>();
        forms.split(' ').forEach((code, i) => {
          const form = decode(code, spelled);
          const name = names[i];
          if (form !== null && name) cells.set(name, form);
        });
        return [{ word: spelled, kind, cells, ...(isGender(gender) && { gender }) }];
      });
    },
    lemmasOf(form) {
      lemmas ??= indexForms(lines.keys(), table);
      return lemmas.get(form.toLowerCase()) ?? [];
    },
  };
  return table;
}

/** Every form of every word, in lower case, to the dictionary words that have it. */
function indexForms(words: Iterable<string>, table: ParadigmTable): Map<string, string[]> {
  const index = new Map<string, string[]>();
  for (const word of words) {
    for (const paradigm of table.of(word)) {
      for (const form of new Set(paradigm.cells.values())) {
        const key = form.toLowerCase();
        const list = index.get(key);
        if (!list) index.set(key, [word]);
        else if (!list.includes(word)) list.push(word);
      }
    }
  }
  return index;
}

function isGender(gender: string | undefined): gender is NounGender {
  return gender !== undefined && GENDERS.has(gender);
}

function isKind(kind: string | undefined): kind is ParadigmKind {
  return kind === 'verb' || kind === 'noun' || kind === 'adj' || kind === 'pron' || kind === 'art';
}

/** "-" none, "=" the word itself, else the number of the word's letters kept and the rest ("3go" from tener). */
function decode(code: string, word: string): string | null {
  if (code === '-' || code === '') return null;
  if (code === '=') return word;
  const match = /^(\d+)(.*)$/su.exec(code);
  if (!match) return null;
  return word.slice(0, Number(match[1])) + match[2];
}

/** A language's table file as the app reads it: Korean and Japanese verbs the file has no row for take their last verb's forms. */
export function languageParadigms(language: string, text: string): ParadigmTable {
  return withLastVerbs(language, parseParadigms(text));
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
      .then(async (response) => (response.ok ? languageParadigms(language, await gunzipText(new Uint8Array(await response.arrayBuffer()))) : null))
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
