/**
 * The labelled form tables of Other forms (story VT15): per dictionary word, its forms in the cells of the table
 * learners know from grammar books (built by tools/build-paradigms.py from Wiktionary's own tables). A language's
 * file is fetched only when Other forms is first opened, and kept for the session; the browser's cache keeps it
 * after that, as it keeps the rest of the site.
 */
import { gunzipText } from './download';

export type ParadigmKind = 'verb' | 'noun' | 'adj';

/** A noun's gender, for its article ("el / los"): masculine, feminine, or either ("el / la estudiante"). */
export type NounGender = 'm' | 'f' | 'mf';

/** One word's table: each cell's form, by the cell's name ("ind.pres.1s", "pl"); a cell with no form is absent. */
export interface Paradigm {
  word: string;
  kind: ParadigmKind;
  cells: ReadonlyMap<string, string>;
  /** A noun's gender, where the file gives it. */
  gender?: NounGender;
}

/** The languages with a table file (public/forms/paradigms.<language>.txt.gz). */
export const PARADIGM_LANGUAGES: ReadonlySet<string> = new Set(['es', 'ko']);

export interface ParadigmTable {
  /** The tables of a dictionary word, one per kind it has (casa is a noun and a verb). */
  of(word: string): Paradigm[];
}

/** Read a table file (the format is described in tools/build-paradigms.py). Lines are decoded when asked for. */
export function parseParadigms(text: string): ParadigmTable {
  const cellsOf = new Map<string, string[]>();
  const lines = new Map<string, string[]>();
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
  }
  return {
    of(word) {
      return (lines.get(word) ?? []).flatMap((line) => {
        const [, kind, forms, gender] = line.split('\t');
        const names = kind ? cellsOf.get(kind) : undefined;
        if (!names || !forms || !isKind(kind)) return [];
        const cells = new Map<string, string>();
        forms.split(' ').forEach((code, i) => {
          const form = decode(code, word);
          const name = names[i];
          if (form !== null && name) cells.set(name, form);
        });
        return [{ word, kind, cells, ...(isGender(gender) && { gender }) }];
      });
    },
  };
}

function isGender(gender: string | undefined): gender is NounGender {
  return gender === 'm' || gender === 'f' || gender === 'mf';
}

function isKind(kind: string | undefined): kind is ParadigmKind {
  return kind === 'verb' || kind === 'noun' || kind === 'adj';
}

/** "-" none, "=" the word itself, else the number of the word's letters kept and the rest ("3go" from tener). */
function decode(code: string, word: string): string | null {
  if (code === '-' || code === '') return null;
  if (code === '=') return word;
  const match = /^(\d+)(.*)$/su.exec(code);
  if (!match) return null;
  return word.slice(0, Number(match[1])) + match[2];
}

const loads = new Map<string, Promise<ParadigmTable | null>>();

/** The language's tables, fetched once; null when it has none or the file could not be fetched (tried again next time). */
export function loadParadigms(language: string, fetcher: typeof fetch = (url) => fetch(url)): Promise<ParadigmTable | null> {
  if (!PARADIGM_LANGUAGES.has(language)) return Promise.resolve(null);
  let pending = loads.get(language);
  if (!pending) {
    const base = typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/';
    pending = fetcher(`${base}forms/paradigms.${language}.txt.gz`)
      .then(async (response) => (response.ok ? parseParadigms(await gunzipText(new Uint8Array(await response.arrayBuffer()))) : null))
      .catch(() => null)
      .then((table) => {
        if (!table) loads.delete(language);
        return table;
      });
    loads.set(language, pending);
  }
  return pending;
}
