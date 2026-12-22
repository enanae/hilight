/**
 * A word list kept with the app as one text file per language (usual senses, grammar words, expressions, patterns):
 * which languages have one, and reading each once, when it is first needed.
 *
 * A file that could not be read (offline before it was ever stored) is not an empty list: `now` stays null, and the
 * next `load` tries again. Every list follows this one rule. Written out list by list, some remembered the failure as
 * "this language has none", so expressions and grammar help stayed away until the app was started again.
 */
import { primaryLanguage } from './word-key';

/** What `import.meta.glob('./folder/*.txt', { query: '?raw', import: 'default' })` gives: a loader for each file. */
export type TextFiles = Readonly<Record<string, () => Promise<unknown>>>;

export interface WordLists<T> {
  /** Whether the language has a file. */
  has(language: string): boolean;
  /** What the language's file says, once read; null before, and for a language without one. */
  now(language: string): T | null;
  /** Reads the language's file once. Null for a language without one, or when it cannot be read. Never rejects. */
  load(language: string): Promise<T | null>;
  /** As `now`, starting the first load. */
  ask(language: string): T | null;
  /** Whether nothing is missing: the file is read, or the language has none. */
  settled(language: string): boolean;
  /** Whether the language's file could not be read when last tried. */
  failed(language: string): boolean;
  /** Use this for the language from now on, for tests and tools that read the file themselves; null forgets it. */
  set(language: string, value: T | null): void;
  /** Hear of each file read, or first found out of reach (watched-word-lists.ts, for screens). */
  subscribe(listener: () => void): void;
}

/** The language a file is for by its name's end: "da" for da.txt and expressions-da.txt, none for glosses-da-own.txt. */
const LANGUAGE_OF_FILE = /(?:^|-)([a-z]{2})\.txt$/u;

/**
 * The languages of `files`, each file's text read with `parse`. `several` names the files of a language that has more
 * than one, without ".txt", in the order they are read.
 *
 * Marked as doing nothing by itself, so that a language pack's worker, which needs only the splitting rules beside a
 * list, is built without the lists: they made it 200 KB larger.
 */
/* @__NO_SIDE_EFFECTS__ */
export function wordLists<T>(files: TextFiles, parse: (text: string, language: string) => T, several: Readonly<Record<string, readonly string[]>> = {}): WordLists<T> {
  const byName = new Map(Object.entries(files).map(([path, read]) => [path.slice(path.lastIndexOf('/') + 1), read]));
  const namesOf = new Map<string, readonly string[]>();
  for (const name of byName.keys()) {
    const language = LANGUAGE_OF_FILE.exec(name)?.[1];
    if (language) namesOf.set(language, [name]);
  }
  for (const [language, names] of Object.entries(several)) namesOf.set(language, names.map((name) => `${name}.txt`));

  const read = new Map<string, T>();
  const loading = new Map<string, Promise<T | null>>();
  const failed = new Set<string>();
  const listeners: (() => void)[] = [];
  const tell = () => listeners.forEach((listener) => listener());

  const readFiles = async (language: string, names: readonly string[]): Promise<T | null> => {
    try {
      const texts = await Promise.all(names.map((name) => byName.get(name)!()));
      const value = parse(texts.join('\n'), language);
      read.set(language, value);
      failed.delete(language);
      tell();
      return value;
    } catch {
      if (!failed.has(language)) {
        failed.add(language);
        tell();
      }
      return null;
    } finally {
      loading.delete(language);
    }
  };

  const list: WordLists<T> = {
    has: (language) => namesOf.has(primaryLanguage(language)),
    now: (language) => read.get(primaryLanguage(language)) ?? null,
    load(language) {
      const code = primaryLanguage(language);
      const names = namesOf.get(code);
      const known = read.get(code);
      if (known !== undefined || !names) return Promise.resolve(known ?? null);
      let pending = loading.get(code);
      if (!pending) loading.set(code, (pending = readFiles(code, names)));
      return pending;
    },
    ask(language) {
      const known = list.now(language);
      // Not again after a failure: asked for each word of a page, it would be tried for each. `load` tries again.
      if (known === null && !list.failed(language)) void list.load(language);
      return known;
    },
    settled: (language) => !list.has(language) || list.now(language) !== null,
    failed: (language) => failed.has(primaryLanguage(language)),
    set(language, value) {
      if (value === null) read.delete(primaryLanguage(language));
      else read.set(primaryLanguage(language), value);
    },
    subscribe: (listener) => void listeners.push(listener),
  };
  return list;
}
