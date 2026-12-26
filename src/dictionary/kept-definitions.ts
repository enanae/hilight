/**
 * Definitions kept from one look-up for the next: when a kept entry may be shown, what is fetched to complete or renew
 * it, and how a new one is kept. The store itself, and the memory in front of it, are in definition-memory.ts.
 */
import type { DictionaryEntry } from '../types';
import { deleteDefinitionsFrom, putDefinition } from '../vocab/db';
import { isEarlierShape, memoryKey, remember } from './definition-memory';
import { limiter } from '../limiter';
import { MAX_CONCURRENT, counted } from './limit';
import { isOnline } from './network';
import { whenIdle } from '../browser-turns';
import { lacksLemmaDefinitions, addLemmaDefinitions } from './lemma-definitions';

/**
 * Cache keys for Wiktionary entries too old to show; what is stored under them is deleted at the first lookup. The
 * keys after them are still shown while a fresh copy is fetched (EARLIER_WIKTIONARY_SOURCES, definition-memory.ts).
 */
const OLD_WIKTIONARY_SOURCES = ['wiktionary', 'wiktionary:2', 'wiktionary:3', 'wiktionary:4', 'wiktionary:5'];

let oldSourcesDeleted = false;

/** How long the deletion of old cache rows waits for the browser to be idle. */
const CLEANUP_WAIT_MS = 5000;

/** Delete the rows cached under old keys, once, when the browser is idle after a lookup, so that it never delays a popup. */
export function deleteOldSourcesLater(): void {
  if (oldSourcesDeleted) return;
  oldSourcesDeleted = true;
  void whenIdle(CLEANUP_WAIT_MS, CLEANUP_WAIT_MS).then(() => deleteDefinitionsFrom(OLD_WIKTIONARY_SOURCES)).catch(() => {});
}

/** Words waiting for a fresh copy of an entry read from an earlier cache key, one fetched at a time. */
const refreshing = new Map<string, () => Promise<unknown>>();

let refreshRunning = false;

/**
 * Look the word up again in the background when its entry was read from an earlier cache key (isEarlierShape): the
 * reader sees the kept entry at once, and the next look finds the fresh one. One at a time, when the browser is idle,
 * so that it never competes with a lookup the reader is waiting for.
 */
export function refreshLater(hit: DictionaryEntry, key: string, refresh: () => Promise<unknown>): void {
  if (!isEarlierShape(hit) || refreshing.has(key)) return;
  refreshing.set(key, refresh);
  if (!refreshRunning) void refreshNext();
}

async function refreshNext(): Promise<void> {
  refreshRunning = true;
  while (refreshing.size > 0) {
    await whenIdle(CLEANUP_WAIT_MS, 200);
    const [key, refresh] = refreshing.entries().next().value!;
    await refresh().catch(() => {});
    refreshing.delete(key);
  }
  refreshRunning = false;
}

/**
 * A stored entry, with its dictionary form's definitions fetched now if their request failed when it was stored (see
 * lacksLemmaDefinitions), and kept in memory. When they still cannot be fetched (offline, or the dictionary is busy), the
 * entry as stored, not kept in memory, so that the next look tries again.
 */
export async function completed(
  language: string,
  word: string,
  source: string,
  hit: DictionaryEntry,
  { onRequest, signal }: { onRequest?: (() => void) | undefined; signal?: AbortSignal | undefined },
): Promise<DictionaryEntry> {
  const key = memoryKey(source, language, word);
  if (!lacksLemmaDefinitions(hit)) {
    remember(key, hit);
    return hit;
  }
  const entry = { ...hit };
  const missed = await addLemmaDefinitions(language, entry, counted(limiter(MAX_CONCURRENT), onRequest), signal);
  if (missed || signal?.aborted) return hit;
  keep(key, language, word, source, entry);
  return entry;
}

/** An entry looked up, kept in memory and stored for the next look. */
export function keep(key: string, language: string, word: string, source: string, entry: DictionaryEntry): void {
  remember(key, entry);
  putDefinition(language, word, source, entry).catch(() => {});
}

/**
 * A kept entry, unless it has anything from the downloaded dictionary (DictionaryEntry.offline) and Wiktionary may be
 * reachable: then the word is looked up again, and Wiktionary's answer replaces it. Used as it was, the downloaded
 * answer stood in for Wiktionary's for good once online again, without the page's readings and headwords
 * (17 Dec 2026). When Wiktionary still cannot answer, the lookup reads the downloaded dictionary again.
 */
export function current(entry: DictionaryEntry | null): DictionaryEntry | null {
  return entry?.offline && isOnline() ? null : entry;
}
