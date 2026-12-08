/**
 * Fetching a word's history for its page in Vocabulary (story WH3): the language's section of the word's Wiktionary
 * page, read by wiktionary-history.ts. Asked for only when the page is opened, one word at a time. A history seen once
 * is kept on this device, so it shows again without a connection; a word with none is kept too, so it costs no second
 * request.
 */
import type { Fetched } from './fetch-json';
import { WIKTIONARY_LANGUAGE_NAMES } from './wiktionary';
import { fetchWiktionaryJson } from './wiktionary-client';
import { historiesFromSectionHtml, type HistoryGroup } from './wiktionary-history';
import { languageSectionIndex, pageSectionsUrl, sectionTextUrl } from './wiktionary-page';

export type HistoryAnswer =
  | { kind: 'found'; groups: HistoryGroup[] }
  /** The page or the language's section has no history (or no page at all). */
  | { kind: 'none' }
  /** Not reachable now: offline, slow or busy. Nothing is shown, and the next opening asks again. */
  | { kind: 'failed' };

/**
 * Version 2 reads a history told as dates of first record as steps (Korean native words, 8 Dec 2026); histories kept
 * under the first key were read without them, so they are dropped and fetched again. Version 3 leaves out Middle Korean
 * pitch dots, which showed as an empty box (8 Dec 2026).
 */
const STORAGE_KEY = 'hilight-word-histories-3';
const OLD_KEYS = ['hilight-word-histories', 'hilight-word-histories-2'];
/** Histories kept on the device, newest last. About 300 bytes each, so about 150 KB at most. */
const KEEP = 500;

type Kept = Record<string, HistoryGroup[]>;

const keyOf = (language: string, word: string) => `${language}\n${word}`;

function readKept(): Kept {
  try {
    for (const old of OLD_KEYS) localStorage.removeItem(old);
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Kept) : {};
  } catch {
    return {};
  }
}

function keep(key: string, groups: HistoryGroup[]): void {
  try {
    const kept = readKept();
    delete kept[key];
    kept[key] = groups;
    const keys = Object.keys(kept);
    for (const old of keys.slice(0, Math.max(0, keys.length - KEEP))) delete kept[old];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
  } catch {
    // A full or blocked storage only means the history is asked for again next time.
  }
}

/** A history kept on this device, or undefined when it was never fetched. An empty list: the word has none. */
export function keptHistory(language: string, word: string): HistoryGroup[] | undefined {
  return readKept()[keyOf(language, word)];
}

const failed = (fetched: Fetched): HistoryAnswer => (fetched.kind === 'status' && fetched.status === 404 ? { kind: 'none' } : { kind: 'failed' });

/** The word's histories in the language, from the device when it has them, else from Wiktionary. */
export async function fetchWordHistory(language: string, word: string, signal?: AbortSignal): Promise<HistoryAnswer> {
  const key = keyOf(language, word);
  const known = keptHistory(language, word);
  if (known) return known.length > 0 ? { kind: 'found', groups: known } : { kind: 'none' };
  const code = language.split('-')[0] ?? language;
  const name = WIKTIONARY_LANGUAGE_NAMES[language] ?? WIKTIONARY_LANGUAGE_NAMES[code];
  if (!name) return { kind: 'none' };

  const sections = await fetchWiktionaryJson(pageSectionsUrl(word), signal);
  if (sections.kind !== 'data') return failed(sections);
  const index = languageSectionIndex(sections.data, name);
  if (index === null) {
    keep(key, []);
    return { kind: 'none' };
  }
  const text = await fetchWiktionaryJson(sectionTextUrl(word, index), signal);
  if (text.kind !== 'data') return failed(text);
  const groups = historiesFromSectionHtml(text.data, code);
  keep(key, groups);
  return groups.length > 0 ? { kind: 'found', groups } : { kind: 'none' };
}
