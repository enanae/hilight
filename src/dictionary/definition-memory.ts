/**
 * What this session knows about definitions without waiting: entries read
 * from the cache (IndexedDB) or looked up, kept in memory so that a popup can
 * show a cached entry in its first frame; and how many lookups the reader
 * asked for are running, so that fetch-ahead.ts gives way to them. Apart from
 * lookup.ts so that the components and fetch-ahead can use it while tests
 * replace lookupWord.
 */
import { lettersLast } from './letter-names';
import { onlyPointsToWords } from './meanings';
import type { Definition, DictionaryEntry } from '../types';
import { getDefinitionFrom } from '../vocab/db';
import { getDictionarySetting } from './settings';
import { layersSettled, loadLayers, loadLayersOfEntry, withLayers } from './definition-layers';
import { loadReworded, withRewordedTexts } from './reworded-definitions';
import { withUsualLemma } from './usual-lemma';
import { withLemmaDefinitionsOfItsKind } from './wiktionary';

/**
 * The cache key for Wiktionary entries. The number goes up when the shape of an entry changes, and when a change to how
 * a page is read changes what a kept entry would say, so that entries kept before are looked up again: a reader's
 * device keeps every word it looked up, and without a new key a fix never reaches the words it already has (Arabic
 * starter check, 18 Dec 2026: the key had stayed the same through a week of fixes to how pages are read).
 */
export const WIKTIONARY_SOURCE = 'wiktionary:13';

/**
 * Earlier Wiktionary cache keys whose entries are still shown at once, with the fixes cachedEntry makes on reading,
 * while a fresh copy is looked up in the background (lookup.ts). Without them, raising WIKTIONARY_SOURCE made every
 * word the reader had looked up wait on the network again (PR 750, 10 Dec 2026: Ane found lookups very slow). Keys
 * older than these are deleted (lookup.ts OLD_WIKTIONARY_SOURCES). When WIKTIONARY_SOURCE goes up, the key it had
 * joins this list rather than the deleted ones.
 */
export const EARLIER_WIKTIONARY_SOURCES = ['wiktionary:6', 'wiktionary:7', 'wiktionary:8', 'wiktionary:9', 'wiktionary:10', 'wiktionary:11', 'wiktionary:12'];

/** Entries read from an earlier key (EARLIER_WIKTIONARY_SOURCES): shown, and looked up again in the background. */
const earlierShape = new WeakSet<DictionaryEntry>();

/** Whether an entry was read from an earlier cache key, so that a fresh copy should be looked up. */
export function isEarlierShape(entry: DictionaryEntry): boolean {
  return earlierShape.has(entry);
}

/** The same source under the earlier Wiktionary keys: "wiktionary:9#capital" gives "wiktionary:8#capital", … */
function earlierSources(source: string): string[] {
  if (source !== WIKTIONARY_SOURCE && !source.startsWith(`${WIKTIONARY_SOURCE}#`)) return [];
  const rest = source.slice(WIKTIONARY_SOURCE.length);
  return EARLIER_WIKTIONARY_SOURCES.map((earlier) => earlier + rest);
}

/** The stored entry under the source's key, else under an earlier Wiktionary key (marked isEarlierShape). */
async function storedEntry(language: string, word: string, source: string): Promise<{ entry: DictionaryEntry; earlier: boolean } | null> {
  // One read for the current key and the earlier ones: a word with no entry was read twice.
  const found = await getDefinitionFrom(language, word, [source, ...earlierSources(source)]);
  return found && { entry: found.entry, earlier: found.source !== source };
}

/** Where a language's definitions come from: the cache's source key, and the custom address when there is one. */
export function sourceOf(language: string): { source: string; template: string | null } {
  const custom = getDictionarySetting(language);
  return { source: custom ? `${OWN_DICTIONARY}${custom.customUrl}` : WIKTIONARY_SOURCE, template: custom?.customUrl ?? null };
}

const OWN_DICTIONARY = 'custom:';

/** Whether a source key is of a dictionary the reader set up instead of Wiktionary. */
export const isOwnDictionary = (source: string): boolean => source.startsWith(OWN_DICTIONARY);

/**
 * Whether an entry was cached with a word of an "only used in" phrase as its dictionary form: before 10 Dec 2026,
 * escabullía ("only used in me escabullía, … of escabullirse") was saved as a form of the pronoun me. Such an entry
 * is looked up again rather than shown.
 */
function namesPhraseAsLemma(entry: DictionaryEntry): boolean {
  return entry.definitions.some((d) => d.formOf && d.lemma && /^only used in /u.test(d.text) && !d.text.includes(` of ${d.lemma}`));
}

/** The entry with letter names after its other senses (letter-names.ts). */
function withLettersLast(entry: DictionaryEntry): DictionaryEntry {
  return { ...entry, definitions: lettersLast(entry.definitions), ...(entry.lemmaDefinitions && { lemmaDefinitions: lettersLast(entry.lemmaDefinitions) }) };
}

/** The entry without lines that only send the reader to its words (meanings.ts), which entries kept before 10 Dec have. */
function withoutPointersToWords(entry: DictionaryEntry): DictionaryEntry {
  const kept = (list: Definition[]) => list.filter((d) => !onlyPointsToWords(d.text));
  return { ...entry, definitions: kept(entry.definitions), ...(entry.lemmaDefinitions && { lemmaDefinitions: kept(entry.lemmaDefinitions) }) };
}

/** The cached entry of a word from IndexedDB, or null; a storage failure counts as not cached. */
export async function cachedEntry(language: string, word: string, source: string): Promise<DictionaryEntry | null> {
  try {
    const [stored, reworded] = await Promise.all([storedEntry(language, word, source), loadReworded(language)]);
    if (!stored || namesPhraseAsLemma(stored.entry)) return null;
    // Entries cached before their dictionary form's definitions were narrowed to the form's kind are narrowed here, and
    // letter names go last and lines that only point to the words go, in entries kept before they did; the dictionary
    // form the table of forms takes the word for is its lemma (usual-lemma.ts: rocas, kept as a form of roco). HiLight's
    // own definitions among them get the texts they have today.
    const kept = reworded ? withRewordedTexts(language, stored.entry, reworded) : stored.entry;
    const read = withUsualLemma(language, withoutPointersToWords(withLettersLast(withLemmaDefinitionsOfItsKind(kept))));
    if (stored.earlier) earlierShape.add(read);
    return read;
  } catch {
    return null;
  }
}

/** How many entries the memory keeps; the one used longest ago goes first. */
const REMEMBERED_MAX = 1000;

interface Remembered {
  /** The dictionary's answer, as given. */
  given: DictionaryEntry;
  /** As lookupWord gives it, with what HiLight puts on top (definition-layers.ts). */
  entry: DictionaryEntry;
  /** Whether everything the layers need was read when `entry` was made. */
  whole: boolean;
}

const remembered = new Map<string, Remembered>();

export const memoryKey = (source: string, language: string, word: string) => `${source}\n${language}\n${word}`;

/**
 * The entry as lookupWord gives it. An entry remembered before the language's own senses were read is made again once
 * they are: a lookup's answer could come in before its own file, and the panel of the same word a moment later then
 * showed the dictionary's line, not the app's own ("sie": she or they, 2 in 12 under load, 16 Dec 2026).
 */
function madeWhole(key: string, kept: Remembered): Remembered {
  if (kept.whole) return kept;
  const [source, language, word] = key.split('\n');
  if (source === undefined || language === undefined || word === undefined) return kept;
  const whole = layersSettled(language, word, kept.given);
  if (!whole && kept.entry !== kept.given) return kept;
  const made = { given: kept.given, entry: withLayers(language, word, kept.given, isOwnDictionary(source)), whole };
  remembered.set(key, made);
  return made;
}

export function remembers(key: string): DictionaryEntry | null {
  const kept = remembered.get(key);
  return kept ? madeWhole(key, kept).entry : null;
}

/** Who hears of every entry read or looked up: the language, the word it was asked for, the entry. */
const entryListeners = new Set<(language: string, word: string, entry: DictionaryEntry) => void>();

export function remember(key: string, given: DictionaryEntry): void {
  const [, language, word] = key.split('\n');
  remembered.delete(key);
  const { entry } = madeWhole(key, { given, entry: given, whole: false });
  if (remembered.size > REMEMBERED_MAX) remembered.delete(remembered.keys().next().value!);
  if (language !== undefined && word !== undefined) for (const listener of [...entryListeners]) listener(language, word, entry);
}

/**
 * Hear of every entry this session reads from the cache or looks up, with the
 * word it was asked for (the saved phrases learn dictionary forms from it,
 * src/phrases/forms.ts). Returns a function that stops listening.
 */
export function onRemembered(listener: (language: string, word: string, entry: DictionaryEntry) => void): () => void {
  entryListeners.add(listener);
  return () => {
    entryListeners.delete(listener);
  };
}

/**
 * The cached entry of a word if this session has already read or stored it,
 * without waiting: what lookupWord would return from its cache. Null when
 * the session has not seen it (it may still be in IndexedDB).
 */
export function peekDefinition(language: string, word: string): DictionaryEntry | null {
  return remembers(memoryKey(sourceOf(language).source, language, word));
}

/** Whether the word's entry is cached; a cached entry is also put in memory, so that peekDefinition finds it. */
export async function isDefinitionCached(language: string, word: string, source = sourceOf(language).source): Promise<boolean> {
  const key = memoryKey(source, language, word);
  if (remembered.has(key)) return true;
  const hit = await cachedEntry(language, word, source);
  if (!hit) return false;
  await Promise.all([loadLayers(language, word), loadLayersOfEntry(language, word, hit)]);
  remember(key, hit);
  return true;
}

/**
 * The word's definitions as a reader sees them, from this device alone: what peekDefinition gives, else the cached
 * entry with HiLight's layers on top. The cached entry on its own (cachedEntry) lacks them: Vocabulary's list showed
 * "wool" for German wollen, whose page said "want (to)" (three visits of a simulated reader, 25 Dec 2026).
 */
export async function keptDefinition(language: string, word: string): Promise<DictionaryEntry | null> {
  // Before the layers are read, an entry this session remembers lacks them too.
  await loadLayers(language, word);
  const seen = peekDefinition(language, word);
  if (seen) return seen;
  const { source } = sourceOf(language);
  const kept = await cachedEntry(language, word, source);
  if (!kept) return null;
  await loadLayersOfEntry(language, word, kept);
  return withLayers(language, word, kept, isOwnDictionary(source));
}

/** Forget the memory of definitions, for tests. */
export function forgetRemembered(): void {
  remembered.clear();
}

/** Lookups running that the reader asked for (not fetch-ahead's), and who wants to hear when that number changes. */
let foreground = 0;
const foregroundListeners = new Set<(running: number) => void>();

export function changeForeground(by: 1 | -1): void {
  foreground += by;
  for (const listener of [...foregroundListeners]) listener(foreground);
}

/** How many lookups the reader asked for are running (popup, vocabulary detail, practice card). */
export function foregroundLookups(): number {
  return foreground;
}

/** Hear when a lookup the reader asked for starts or ends. */
export function onForegroundLookups(listener: (running: number) => void): () => void {
  foregroundListeners.add(listener);
  return () => {
    foregroundListeners.delete(listener);
  };
}
