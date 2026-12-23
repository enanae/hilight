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
import { wordLists } from '../text/word-lists';
import { primaryLanguage } from '../text/word-key';
import { arabicClassBySpelling, classFirst, isMadeFrom, isOfClass, type ArabicClass } from './arabic-word-class';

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

/**
 * Each language's usual senses. English is from WordNet's counts and Wiktionary's labels
 * (tools/build-english-usual-senses.py, 18 Dec 2026). Chinese reads its single characters first (the meaning each
 * character's family shares: 河 "river", not Wiktionary's first "Yellow River"), then its words: a word's own line wins.
 */
const files = wordLists(import.meta.glob('./usual-senses/*.txt', { query: '?raw', import: 'default' }), parseUsualSenses, { zh: ['zh-characters', 'zh'] });

/** Reads the language's file once. */
export const loadUsualSenses = files.load;

/** Whether the language's file is read, or it has none: until then an entry made with it lacks its senses. */
export const usualSensesSettled = files.settled;

/** For tests: the language's senses from a text, as if its file were read. */
export const useUsualSenses = (language: string, text: string): void => files.set(language, parseUsualSenses(text));

/**
 * The entry with the usual sense of the word, and of its dictionary form, first among the dictionary's senses (after
 * HiLight's own short definitions of a grammar word); the entry itself where the file names none, or the sense is
 * not there. Never stored: the cache keeps the dictionary's answer, so a better file reaches every word.
 */
export function withUsualSenses(language: string, word: string, entry: DictionaryEntry): DictionaryEntry {
  const senses = files.now(language);
  if (!senses) return entry;
  const usual = (key: string | undefined) => (key === undefined ? undefined : (senses.get(key) ?? senses.get(key.toLocaleLowerCase(language))));
  // Arabic spells several words alike, so there the spelling says which one is meant: by its own line in the file, which
  // comes before its dictionary word's (القدم is "foot", قدم "to present"), and by its shape (arabic-word-class.ts).
  const arabic = primaryLanguage(language) === 'ar';
  const printed = arabic ? usual(word) : undefined;
  const kindBy = (dictionaryForm: string) => (arabic ? arabicClassBySpelling(word, dictionaryForm) : null);
  const definitions = usualFirst(entry.definitions, printed ?? usual(entry.word) ?? usual(word), kindBy(entry.word));
  const lemma = entry.lemma !== undefined && entry.lemma !== entry.word ? entry.lemma : undefined;
  const lemmaDefinitions = entry.lemmaDefinitions && usualFirst(entry.lemmaDefinitions, lemma === undefined ? undefined : (printed ?? usual(lemma)), lemma && !entry.definitions.some(isMadeFrom) ? kindBy(lemma) : null);
  if (definitions === entry.definitions && lemmaDefinitions === entry.lemmaDefinitions) return entry;
  return { ...entry, definitions, ...(lemmaDefinitions && { lemmaDefinitions }) };
}

/**
 * The definitions with the first one that says all of `said` moved before the dictionary's other senses, those of the
 * kind of word `kind` before the rest (arabic-word-class.ts); the same list when there is nothing to move.
 */
function usualFirst(given: Definition[], said: readonly string[] | undefined, kind: ArabicClass | null): Definition[] {
  const definitions = classFirst(given, kind);
  if (!said || said.length === 0) return definitions;
  const own = definitions.filter((d) => d.ownSense);
  const rest = definitions.filter((d) => !d.ownSense);
  const all = rest.filter((d) => !d.formOf);
  const meanings = all.some((d) => isOfClass(d, kind)) ? all.filter((d) => isOfClass(d, kind)) : all;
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
