/**
 * The reader's own word lists (targeted Practice, story TP1): named lists per language, each holding words (by the
 * key their level is stored under, vocabulary.levelWord) and phrases (by their practice item, warm-up.ts phraseItem).
 * A word can be on several lists. Lists change no level and no practice record: a word is practised on one schedule
 * whichever list or level it comes from.
 *
 * A list holds words of any level, Unknown ones too, and Practice asks every word on the list the reader chooses (rounds
 * of 27 Dec 2026). Kept in localStorage and carried by the backup.
 *
 *   hilight-word-lists: { "<language>": [{ "id": "l1y2...", "name": "Market words", "items": ["mercado", ...], "at": <ms> }] }
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { spellingKeyOf } from '../text/word-key';

export const WORD_LISTS_KEY = 'hilight-word-lists';
/** A list's name is cut to this many characters. */
export const LIST_NAME_MAX = 60;
/** At most this many lists per language, and items per list: far more than a reader makes by hand. */
const MAX_LISTS = 200;
const MAX_ITEMS = 5000;

export interface WordList {
  id: string;
  name: string;
  /** Word keys and phrase items, in the order they were added. */
  items: string[];
  /** When the list was made (ms since 1970). */
  at: number;
}

type Stored = Record<string, WordList[]>;

/** Bumped on each change, for what shows the lists. */
export const listsVersion = signal(0);

function isWordList(value: unknown): value is WordList {
  const list = value as Partial<WordList> | null;
  return (
    typeof list === 'object' &&
    list !== null &&
    typeof list.id === 'string' &&
    list.id !== '' &&
    typeof list.name === 'string' &&
    list.name.trim() !== '' &&
    Array.isArray(list.items) &&
    typeof list.at === 'number'
  );
}

/** One list as stored or as a backup holds it, its name trimmed and its items each once. */
function cleanList(list: WordList): WordList {
  const items = [...new Set(list.items.filter((item): item is string => typeof item === 'string' && item !== ''))].slice(0, MAX_ITEMS);
  return { id: list.id, name: list.name.trim().slice(0, LIST_NAME_MAX), items, at: list.at };
}

/** Every language's lists as stored or as a backup holds them, dropping anything malformed and languages left with none. */
export function cleanWordLists(value: unknown): Stored | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const result: Stored = Object.create(null) as Stored;
  for (const [language, lists] of Object.entries(value)) {
    if (!Array.isArray(lists)) continue;
    const byId = new Map<string, WordList>();
    for (const list of lists.filter(isWordList)) byId.set(list.id, cleanList(list));
    const kept = [...byId.values()].slice(0, MAX_LISTS);
    if (kept.length > 0) result[language] = kept;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function stored(): Stored {
  try {
    return cleanWordLists(JSON.parse(readStored(WORD_LISTS_KEY) ?? '{}')) ?? {};
  } catch {
    return {};
  }
}

function save(all: Stored): void {
  writeStored(WORD_LISTS_KEY, JSON.stringify(all));
  listsVersion.value++;
}

/** Change one language's lists. */
function change(language: string, edit: (lists: WordList[]) => WordList[]): void {
  const all = stored();
  const lists = edit(all[language] ?? []);
  if (lists.length > 0) all[language] = lists;
  else delete all[language];
  save(all);
}

/** A language's lists, in the order they were made. */
export function wordLists(language: string): WordList[] {
  return stored()[language] ?? [];
}

/** One list, by id. */
export function wordList(language: string, id: string): WordList | undefined {
  return wordLists(language).find((list) => list.id === id);
}

/** A new id, not used by any list of the language. */
function newId(language: string, now: number): string {
  const taken = new Set(wordLists(language).map((list) => list.id));
  let id = `l${now.toString(36)}`;
  for (let n = 1; taken.has(id); n++) id = `l${now.toString(36)}-${n}`;
  return id;
}

/** Make a list, with `items` on it already; returns it, or null when the name is empty. */
export function createList(language: string, name: string, items: readonly string[] = [], now = Date.now()): WordList | null {
  const trimmed = name.trim().slice(0, LIST_NAME_MAX);
  if (trimmed === '') return null;
  const list: WordList = { id: newId(language, now), name: trimmed, items: [...new Set(items)], at: now };
  change(language, (lists) => [...lists, list].slice(-MAX_LISTS));
  return list;
}

/** Give a list another name; an empty name changes nothing. */
export function renameList(language: string, id: string, name: string): void {
  const trimmed = name.trim().slice(0, LIST_NAME_MAX);
  if (trimmed === '') return;
  change(language, (lists) => lists.map((list) => (list.id === id ? { ...list, name: trimmed } : list)));
}

/** Delete a list. Its words keep their levels and practice records. */
export function deleteList(language: string, id: string): void {
  change(language, (lists) => lists.filter((list) => list.id !== id));
}

/** Put an item on a list (`on`), or take it off. */
export function setOnList(language: string, id: string, item: string, on: boolean): void {
  change(language, (lists) =>
    lists.map((list) => {
      if (list.id !== id) return list;
      const others = list.items.filter((one) => one !== item);
      return { ...list, items: on ? [...others, item].slice(-MAX_ITEMS) : others };
    }),
  );
}

/** An item under the spelling words are saved in (word-key.ts). A phrase's item is a line of its own, then its words with spaces between them (warm-up.ts, phraseItem). */
function keyedItem(language: string, item: string): string {
  const words = item.lastIndexOf('\n') + 1;
  return item.slice(0, words) + item.slice(words).split(' ').map((word) => spellingKeyOf(word, language)).join(' ');
}

/** Each word on the language's lists under the spelling it is saved in, once per list. Returns the undo. */
export function keyWordsOnLists(language: string): () => void {
  const before = wordLists(language);
  const after = before.map((list) => ({ ...list, items: [...new Set(list.items.map((item) => keyedItem(language, item)))] }));
  if (after.every((list, i) => list.items.join('\t') === before[i]!.items.join('\t'))) return () => {};
  change(language, () => after);
  const joined = new Map(before.map((list, i) => [list.id, { before: list.items, after: after[i]!.items.join('\t') }]));
  // A list the reader changed since stays as it is.
  return () =>
    change(language, (lists) =>
      lists.map((list) => {
        const then = joined.get(list.id);
        return then && list.items.join('\t') === then.after ? { ...list, items: then.before } : list;
      }),
    );
}

/** Everything on the language's lists, each item once. */
export function itemsOnLists(language: string): string[] {
  return [...new Set(wordLists(language).flatMap((list) => list.items))];
}

/** The ids of the lists an item is on. */
export function listsOf(language: string, item: string): Set<string> {
  return new Set(wordLists(language).filter((list) => list.items.includes(item)).map((list) => list.id));
}

/** What the button for lists says of an item: the list's name, "2 lists" for several, or null when it is on none. */
export function namesOfLists(language: string, item: string): string | null {
  const on = wordLists(language).filter((list) => list.items.includes(item));
  if (on.length === 0) return null;
  return on.length === 1 ? on[0]!.name : `${on.length} lists`;
}

/**
 * Merge a backup's lists into this device's: a list on both keeps this device's name and holds the items of both; a
 * list only in the backup is added. An older backup's words come under the spelling they are saved in.
 */
export function mergeWordLists(value: Stored): void {
  const all = stored();
  for (const [language, lists] of Object.entries(value)) {
    const here = new Map((all[language] ?? []).map((list) => [list.id, list]));
    for (const list of lists) {
      const mine = here.get(list.id);
      const items = [...new Set([...(mine?.items ?? []), ...list.items.map((item) => keyedItem(language, item))])].slice(0, MAX_ITEMS);
      here.set(list.id, { ...(mine ?? list), items });
    }
    all[language] = [...here.values()].slice(0, MAX_LISTS);
  }
  save(all);
}
