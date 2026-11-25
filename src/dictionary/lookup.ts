import type { DictionaryEntry, LookupResult } from '../types';
import { getDefinition, putDefinition } from '../vocab/db';
import { customUrl, parseCustom } from './custom';
import { fallbackForms } from './fallback-forms';
import { fetchJson } from './fetch-json';
import { type Limit, limiter } from './limit';
import { getDictionarySetting } from './settings';
import { entryFrom, lemmaOf } from './wiktionary';
import { fetchWiktionary } from './wiktionary-lookup';

/** The most requests one lookup, or one fetchLemmas call, has open at once. */
const MAX_CONCURRENT = 5;
const MAX_FALLBACKS = 3;
/** The cache key for Wiktionary entries. The number goes up when the shape of an entry changes, so entries cached in the old shape are fetched again. */
const WIKTIONARY_SOURCE = 'wiktionary:2';

async function cached(language: string, word: string, source: string): Promise<DictionaryEntry | null> {
  try {
    return await getDefinition(language, word, source);
  } catch {
    return null;
  }
}

/** Definitions of an inflected form's lemma; best effort, so a failure leaves the entry as it is. */
async function addLemmaDefinitions(language: string, entry: DictionaryEntry, limit: Limit): Promise<void> {
  if (!entry.lemma || entry.lemma === entry.word) return;
  const answer = await fetchWiktionary(language, entry.lemma, { limit });
  if (answer.kind !== 'found') return;
  const lemmaEntry = entryFrom(answer.sections, entry.lemma);
  if (lemmaEntry) entry.lemmaDefinitions = lemmaEntry.definitions;
}

type FormLookup = (signal: AbortSignal) => Promise<LookupResult>;

/** One form looked up in a custom dictionary or on Wiktionary, without cache, fallbacks and lemma definitions. */
function formLookup(language: string, word: string, template: string | null, limit: Limit): FormLookup {
  return async (signal) => {
    if (template) {
      const fetched = await limit(() => fetchJson(customUrl(template, language, word), signal));
      if (fetched.kind === 'offline' || fetched.kind === 'timeout') return { ok: false, reason: fetched.kind };
      const entry = fetched.kind === 'data' ? parseCustom(fetched.data, word) : null;
      return entry ? { ok: true, entry } : { ok: false, reason: 'not-found' };
    }
    const answer = await fetchWiktionary(language, word, { signal, limit });
    if (answer.kind === 'failed' && answer.reason !== 'unreadable') return { ok: false, reason: answer.reason };
    const entry = answer.kind === 'found' ? entryFrom(answer.sections, answer.word) : null;
    return entry ? { ok: true, entry } : { ok: false, reason: 'not-found' };
  };
}

/**
 * Start every lookup at once and return the result of the first one, in the
 * given order, that is not a not-found; the lookups after it are cancelled.
 */
async function firstSettled(lookups: FormLookup[]): Promise<LookupResult> {
  const controller = new AbortController();
  const pending = lookups.map((lookup) => lookup(controller.signal));
  let result: LookupResult = { ok: false, reason: 'not-found' };
  for (const next of pending) {
    result = await next;
    if (result.ok || result.reason !== 'not-found') break;
  }
  controller.abort();
  return result;
}

/**
 * Look a word up in the language's dictionary. A cached entry from the same
 * source is returned without a request unless `fresh` is set. When the word
 * is not found, up to 3 other forms of it are tried at once (see
 * fallback-forms.ts) and the likeliest form found wins; an entry found that
 * way, or through a "see" pointer, has the form it was found under as its
 * `word` and is cached under the word asked for. For an inflected form found
 * on Wiktionary, the lemma's definitions are fetched too (best effort). At
 * most 5 requests are open at once.
 */
export async function lookupWord(
  language: string,
  word: string,
  options: { fresh?: boolean } = {},
): Promise<LookupResult> {
  const custom = getDictionarySetting(language);
  const source = custom ? `custom:${custom.customUrl}` : WIKTIONARY_SOURCE;

  if (!options.fresh) {
    const hit = await cached(language, word, source);
    if (hit) return { ok: true, entry: hit };
  }

  const template = custom?.customUrl ?? null;
  const limit = limiter(MAX_CONCURRENT);
  let result = await firstSettled([formLookup(language, word, template, limit)]);
  if (!result.ok && result.reason === 'not-found') {
    const forms = fallbackForms(language, word).slice(0, MAX_FALLBACKS);
    result = await firstSettled(forms.map((form) => formLookup(language, form, template, limit)));
  }
  if (!result.ok) return result;
  await addLemmaDefinitions(language, result.entry, limit);
  putDefinition(language, word, source, result.entry).catch(() => {});
  return result;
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

/** Dictionary forms of words, from Wiktionary, at most 5 words and 5 requests at a time. A word whose requests failed (offline, timed out, error status, unreadable answer) is left out of the result so it is tried again later; null means Wiktionary has no entry. A word that points to another spelling ("see 電話") is its own dictionary form. Stops early when the signal aborts, returning what it has. */
export async function fetchLemmas(
  language: string,
  words: string[],
  options: { signal?: AbortSignal } = {},
): Promise<Map<string, string | null>> {
  const lemmas = new Map<string, string | null>();
  const limit = limiter(MAX_CONCURRENT);
  await forEachLimited(
    words,
    MAX_CONCURRENT,
    async (word) => {
      const answer = await fetchWiktionary(language, word, { signal: options.signal, limit });
      if (answer.kind === 'found') lemmas.set(word, answer.word === word ? lemmaOf(answer.sections, word) : word);
      else if (answer.kind === 'missing') lemmas.set(word, null);
    },
    options.signal,
  );
  return lemmas;
}
