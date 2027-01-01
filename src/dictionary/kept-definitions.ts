/**
 * Definitions kept from one look-up for the next: when a kept entry may be shown, what is fetched to complete or renew
 * it, and how a new one is kept. The store itself, and the memory in front of it, are in definition-memory.ts.
 */
import type { DictionaryEntry, LookupResult } from '../types';
import { askLater } from './asked-later';
import { deleteDefinitionsFrom, putDefinition } from '../vocab/db';
import { isEarlierShape, memoryKey, remember } from './definition-memory';
import { limiter } from '../limiter';
import { MAX_CONCURRENT, counted } from './limit';
import { OLD_WIKTIONARY_SOURCES } from '../stored-versions';
import { whenIdle } from '../browser-turns';
import { lacksLemmaDefinitions, addLemmaDefinitions } from './lemma-definitions';

let oldSourcesDeleted = false;

/** How long the deletion of old cache rows waits for the browser to be idle. */
const CLEANUP_WAIT_MS = 5000;

/** Delete the rows cached under old keys, once, when the browser is idle after a lookup, so that it never delays a popup. */
export function deleteOldSourcesLater(): void {
  if (oldSourcesDeleted) return;
  oldSourcesDeleted = true;
  void whenIdle(CLEANUP_WAIT_MS, CLEANUP_WAIT_MS).then(() => deleteDefinitionsFrom(OLD_WIKTIONARY_SOURCES)).catch(() => {});
}

/**
 * Look the word up again later (asked-later.ts) when its entry was read from an earlier cache key (isEarlierShape): the
 * reader sees the kept entry at once, and the next look finds the fresh one.
 */
export function refreshLater(hit: DictionaryEntry, key: string, refresh: () => Promise<LookupResult>): void {
  if (isEarlierShape(hit)) renewLater(key, refresh);
}

/** Look a word up again later, with an answer to show in the meantime. */
export function renewLater(key: string, renew: () => Promise<LookupResult>): void {
  askLater(key, async () => {
    const result = await renew();
    return result.ok || result.reason === 'not-found';
  });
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
