import type { DictionaryEntry, LookupResult } from '../types';
import { getDefinition, putDefinition } from '../vocab/db';
import { customUrl, parseCustom } from './custom';
import { getDictionarySetting } from './settings';
import { lemmaFrom, parseWiktionary, wiktionaryUrl } from './wiktionary';

const TIMEOUT_MS = 8000;
const MAX_CONCURRENT = 5;

type Fetched =
  | { kind: 'data'; data: unknown }
  | { kind: 'status'; status: number }
  | { kind: 'invalid' }
  | { kind: 'offline' };

/**
 * The JSON answer for a URL. The whole answer must arrive within the timeout;
 * a timeout, a failed connection and an abort all count as offline.
 */
async function fetchJson(url: string, signal?: AbortSignal): Promise<Fetched> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return { kind: 'status', status: res.status };
    return { kind: 'data', data: await res.json() };
  } catch (err) {
    return err instanceof SyntaxError ? { kind: 'invalid' } : { kind: 'offline' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

async function cached(language: string, word: string, source: string): Promise<DictionaryEntry | null> {
  try {
    return await getDefinition(language, word, source);
  } catch {
    return null;
  }
}

/** Definitions of an inflected form's lemma; best effort, so a failure leaves the entry as it is. */
async function addLemmaDefinitions(language: string, entry: DictionaryEntry): Promise<void> {
  if (!entry.lemma || entry.lemma === entry.word) return;
  const fetched = await fetchJson(wiktionaryUrl(entry.lemma));
  if (fetched.kind !== 'data') return;
  const lemmaEntry = parseWiktionary(fetched.data, language, entry.lemma);
  if (lemmaEntry) entry.lemmaDefinitions = lemmaEntry.definitions;
}

/** Look a word up in the language's dictionary. A cached entry from the same source is returned without a request unless `fresh` is set. For an inflected form found on Wiktionary, the lemma's definitions are fetched too (best effort). */
export async function lookupWord(
  language: string,
  word: string,
  options: { fresh?: boolean } = {},
): Promise<LookupResult> {
  const custom = getDictionarySetting(language);
  const source = custom ? `custom:${custom.customUrl}` : 'wiktionary';

  if (!options.fresh) {
    const hit = await cached(language, word, source);
    if (hit) return { ok: true, entry: hit };
  }

  const fetched = await fetchJson(custom ? customUrl(custom.customUrl, language, word) : wiktionaryUrl(word));
  if (fetched.kind === 'offline') return { ok: false, reason: 'offline' };
  if (fetched.kind !== 'data') return { ok: false, reason: 'not-found' };

  const entry = custom ? parseCustom(fetched.data, word) : parseWiktionary(fetched.data, language, word);
  if (!entry) return { ok: false, reason: 'not-found' };
  if (!custom) await addLemmaDefinitions(language, entry);
  putDefinition(language, word, source, entry).catch(() => {});
  return { ok: true, entry };
}

/** Run `task` over the items with at most `limit` running at once; stops starting new ones when the signal aborts. */
async function forEachLimited<T>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (!signal?.aborted && next < items.length) {
      const item = items[next++] as T;
      await task(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/** Dictionary forms of words, from Wiktionary, at most 5 requests at a time. A word whose request failed is left out of the result so it is tried again later; null means Wiktionary has no entry. Stops early when the signal aborts, returning what it has. */
export async function fetchLemmas(
  language: string,
  words: string[],
  options: { signal?: AbortSignal } = {},
): Promise<Map<string, string | null>> {
  const lemmas = new Map<string, string | null>();
  await forEachLimited(
    words,
    MAX_CONCURRENT,
    async (word) => {
      const fetched = await fetchJson(wiktionaryUrl(word), options.signal);
      if (fetched.kind === 'data') lemmas.set(word, lemmaFrom(fetched.data, language, word));
      else if (fetched.kind === 'status' && fetched.status === 404) lemmas.set(word, null);
    },
    options.signal,
  );
  return lemmas;
}
