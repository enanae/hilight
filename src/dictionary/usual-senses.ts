/**
 * Which of a word's senses is its usual one, where the dictionary lists another first (round 10 of the root-cause
 * check, 15 Dec 2026). Wiktionary lists a word's senses by their history, so the oldest or rarest often comes first:
 * German aufhören "to listen up" before "to stop", Danish tøj "fabric" before "clothes", Arabic تحقيق "fulfillment"
 * before "investigation".
 *
 * Each language's file (usual-senses/<lang>.txt) comes from English Wiktionary's translation tables
 * (tools/build-usual-senses.py): it names a sense only where the first sense is listed under no English word that
 * translates the word, and a later one under two or more ("stop", "quit" and "cease" all list aufhören). That sense
 * then comes first, before the dictionary's others; the sentence's translation still chooses among all of them
 * (sense-fit.ts). Kept with the app, so offline too; each file is loaded once, when its language's first word is
 * looked up.
 *
 * File lines: `word<TAB>English words of the usual sense`; `#` starts a comment.
 */
import type { Definition, DictionaryEntry } from '../types';
import { primary } from '../forms/table';

/** The languages with a file, by code, each loaded only when one of its words is first looked up. */
const LANGUAGES: Readonly<Record<string, () => Promise<string>>> = {
  ar: async () => (await import('./usual-senses/ar.txt?raw')).default,
  da: async () => (await import('./usual-senses/da.txt?raw')).default,
  de: async () => (await import('./usual-senses/de.txt?raw')).default,
  // English from WordNet's counts and Wiktionary's labels instead (tools/build-english-usual-senses.py, 18 Dec 2026).
  en: async () => (await import('./usual-senses/en.txt?raw')).default,
  es: async () => (await import('./usual-senses/es.txt?raw')).default,
  fi: async () => (await import('./usual-senses/fi.txt?raw')).default,
  fr: async () => (await import('./usual-senses/fr.txt?raw')).default,
  hi: async () => (await import('./usual-senses/hi.txt?raw')).default,
  it: async () => (await import('./usual-senses/it.txt?raw')).default,
  ja: async () => (await import('./usual-senses/ja.txt?raw')).default,
  nb: async () => (await import('./usual-senses/nb.txt?raw')).default,
  nl: async () => (await import('./usual-senses/nl.txt?raw')).default,
  pl: async () => (await import('./usual-senses/pl.txt?raw')).default,
  pt: async () => (await import('./usual-senses/pt.txt?raw')).default,
  ru: async () => (await import('./usual-senses/ru.txt?raw')).default,
  sv: async () => (await import('./usual-senses/sv.txt?raw')).default,
  th: async () => (await import('./usual-senses/th.txt?raw')).default,
  tr: async () => (await import('./usual-senses/tr.txt?raw')).default,
  vi: async () => (await import('./usual-senses/vi.txt?raw')).default,
  // Words, then single characters (zh-characters.txt, the meaning each character's family shares: 河 "river", not
  // Wiktionary's first "Yellow River"); a word's own line wins.
  zh: async () => {
    const [characters, words] = await Promise.all([import('./usual-senses/zh-characters.txt?raw'), import('./usual-senses/zh.txt?raw')]);
    return `${characters.default}\n${words.default}`;
  },
};

/** A file's words, each to the English words of its usual sense. */
export function parseUsualSenses(text: string): ReadonlyMap<string, string[]> {
  const found = new Map<string, string[]>();
  for (const line of text.split('\n')) {
    if (line.startsWith('#')) continue;
    const [word, said] = line.split('\t').map((part) => part.trim());
    if (word && said) found.set(word, englishWords(said));
  }
  return found;
}

const loaded = new Map<string, ReadonlyMap<string, string[]>>();
const loading = new Map<string, Promise<void>>();

/** Reads the language's file once; resolves at once when it is read, or the language has none, or it cannot be read. */
export function loadUsualSenses(language: string): Promise<void> {
  const code = primary(language);
  const load = LANGUAGES[code];
  if (!load || loaded.has(code)) return Promise.resolve();
  let pending = loading.get(code);
  if (!pending) {
    pending = load().then(
      (text) => void loaded.set(code, parseUsualSenses(text)),
      () => void loading.delete(code),
    );
    loading.set(code, pending);
  }
  return pending;
}

/** Whether the language's file is read, or it has none: until then an entry made with it lacks its senses. */
export function usualSensesSettled(language: string): boolean {
  const code = primary(language);
  return !LANGUAGES[code] || loaded.has(code);
}

/** For tests: the language's usual senses from a text, as if its file were read. */
export function useUsualSenses(language: string, text: string): void {
  loaded.set(primary(language), parseUsualSenses(text));
}

/**
 * The entry with the usual sense of the word, and of its dictionary form, first among the dictionary's senses (after
 * HiLight's own short definitions of a grammar word); the entry itself where the file names none, or the sense is
 * not there. Never stored: the cache keeps the dictionary's answer, so a better file reaches every word.
 */
export function withUsualSenses(language: string, word: string, entry: DictionaryEntry): DictionaryEntry {
  const senses = loaded.get(primary(language));
  if (!senses) return entry;
  const usual = (key: string | undefined) => (key === undefined ? undefined : (senses.get(key) ?? senses.get(key.toLocaleLowerCase(language))));
  const definitions = usualFirst(entry.definitions, usual(entry.word) ?? usual(word));
  const lemma = entry.lemma !== undefined && entry.lemma !== entry.word ? usual(entry.lemma) : undefined;
  const lemmaDefinitions = entry.lemmaDefinitions && usualFirst(entry.lemmaDefinitions, lemma);
  if (definitions === entry.definitions && lemmaDefinitions === entry.lemmaDefinitions) return entry;
  return { ...entry, definitions, ...(lemmaDefinitions && { lemmaDefinitions }) };
}

/** The definitions with the first one that says all of `said` moved before the dictionary's other senses; the same list when none does or it is first already. */
function usualFirst(definitions: Definition[], said: readonly string[] | undefined): Definition[] {
  if (!said || said.length === 0) return definitions;
  const own = definitions.filter((d) => d.ownSense);
  const rest = definitions.filter((d) => !d.ownSense);
  const meanings = rest.filter((d) => !d.formOf);
  // A definition that starts with the words comes before one that only holds them: 河 "river" is "river, especially a
  // smaller river", not "Yellow River, Huang He", the first sense, which says "river" too (Ane, 17 Dec 2026).
  const usual = meanings.find((d) => startsWith(d.text, said)) ?? meanings.find((d) => says(d.text, said));
  if (!usual || usual === meanings[0]) return definitions;
  // In the place of the dictionary's first sense, so that a line naming the word a form of another stays where it was.
  const others = rest.filter((d) => d !== usual);
  const at = others.indexOf(meanings[0]!);
  return [...own, ...others.slice(0, at), usual, ...others.slice(at)];
}

/** Whether a definition holds every one of the words, its bracketed notes left out. */
function says(text: string, said: readonly string[]): boolean {
  const words = new Set(englishWords(text.replace(/\([^)]*\)/g, ' ')));
  return said.every((word) => words.has(word));
}

/** Whether a definition's head, up to its first comma, semicolon or bracket, is the words and nothing more. */
function startsWith(text: string, said: readonly string[]): boolean {
  const head = englishWords(text.split(/[,;(]/u)[0] ?? '').filter((word) => !ARTICLES.has(word));
  const words = said.filter((word) => !ARTICLES.has(word));
  return head.length === words.length && head.every((word, at) => word === words[at]);
}

/** Words a definition's head may start with that name no sense: "to stop", "a river". */
const ARTICLES = new Set(['to', 'a', 'an', 'the']);

function englishWords(text: string): string[] {
  return text.toLowerCase().match(/[a-z][a-z'-]*/g) ?? [];
}
