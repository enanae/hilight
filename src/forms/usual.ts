/**
 * The word a spelling usually is, where the table of forms lists it both as a dictionary form of its own and as a form
 * of another word (Spanish "van": the noun van, and a form of ir). Counted in real text (tools/build-usual-forms.ts)
 * and kept per language in src/forms/usual/<lang>.txt, one "spelling word" pair a line. The table puts that word
 * first among the spelling's dictionary forms (withUsualFirst), so the spelling's level follows it, like that of any
 * other form, and the word panel offers its meanings first. The reader's own correction under Fix still wins.
 */
import type { FormTable } from './table';

/** The languages with a file of usual words, each loaded only when its table is (a few kilobytes). */
const FILES: Readonly<Record<string, () => Promise<string>>> = {
  es: async () => (await import('./usual/es.txt?raw')).default,
  fr: async () => (await import('./usual/fr.txt?raw')).default,
  de: async () => (await import('./usual/de.txt?raw')).default,
  it: async () => (await import('./usual/it.txt?raw')).default,
  nb: async () => (await import('./usual/nb.txt?raw')).default,
  pt: async () => (await import('./usual/pt.txt?raw')).default,
  ru: async () => (await import('./usual/ru.txt?raw')).default,
  tr: async () => (await import('./usual/tr.txt?raw')).default,
  sv: async () => (await import('./usual/sv.txt?raw')).default,
  da: async () => (await import('./usual/da.txt?raw')).default,
  nl: async () => (await import('./usual/nl.txt?raw')).default,
  pl: async () => (await import('./usual/pl.txt?raw')).default,
  fi: async () => (await import('./usual/fi.txt?raw')).default,
};

/** The pairs of a file: spelling to the word it usually is. */
export function parseUsualForms(text: string): ReadonlyMap<string, string> {
  const pairs = new Map<string, string>();
  for (const line of text.split('\n')) {
    const [spelling, word] = line.trim().split(' ');
    if (spelling && word) pairs.set(spelling, word);
  }
  return pairs;
}

/** The language's usual words (primary subtag), or none. Never rejects. */
export async function loadUsualForms(language: string): Promise<ReadonlyMap<string, string>> {
  const load = FILES[language];
  if (!load) return new Map();
  try {
    return parseUsualForms(await load());
  } catch {
    return new Map();
  }
}

/**
 * The table with each spelling's usual word moved to the front of its dictionary forms, where the table lists it. A
 * spelling whose usual word is itself comes first even where the table lists it only as other words' forms: Spanish
 * "eso", which the table has only in the rows of esto, ése and aquél (Wiktionary prints the whole set of "this",
 * "that" and "that over there" with each of them), is the word "that" of its own.
 */
export function withUsualFirst(table: FormTable, usual: ReadonlyMap<string, string>): FormTable {
  if (usual.size === 0) return table;
  return {
    size: table.size,
    family: (lemma) => table.family(lemma),
    formsOf: (lemma) => table.formsOf(lemma),
    candidates(key) {
      const found = table.candidates(key);
      const word = usual.get(key);
      if (!found || word === undefined || found[0] === word) return found;
      if (!found.includes(word) && word !== key) return found;
      return [word, ...found.filter((form) => form !== word)];
    },
  };
}
