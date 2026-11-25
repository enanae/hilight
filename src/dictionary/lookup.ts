import type { DictionaryEntry, LookupResult } from '../types';
import { deleteDefinitionsFrom, getDefinition, putDefinition } from '../vocab/db';
import { compoundSplits } from './compounds';
import { customUrl, parseCustom } from './custom';
import { fallbackForms } from './fallback-forms';
import { fetchJson } from './fetch-json';
import { type Limit, limiter } from './limit';
import { getDictionarySetting } from './settings';
import { entryFrom, lemmaOf } from './wiktionary';
import { fetchBySearch, fetchWiktionary } from './wiktionary-lookup';

/** The most requests one lookup, or one fetchLemmas call, has open at once. */
const MAX_CONCURRENT = 5;
const MAX_FALLBACKS = 3;
/** The most forms looked up to find a compound's parts. */
const MAX_PART_LOOKUPS = 12;
/** Part lookups open at once. Most of them are misses, each costing two requests, and Wiktionary refuses bursts. */
const PART_CONCURRENT = 2;
/** The cache key for Wiktionary entries. The number goes up when the shape of an entry changes, so entries cached in the old shape are fetched again. */
const WIKTIONARY_SOURCE = 'wiktionary:2';
/** Earlier cache keys for Wiktionary entries; what is stored under them is deleted at the first lookup. */
const OLD_WIKTIONARY_SOURCES = ['wiktionary'];
let oldSourcesDeleted = false;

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

interface Lookup {
  language: string;
  template: string | null;
  source: string;
  limit: Limit;
  fresh: boolean;
}

/** One form's entry, as lookupWord finds it but without fallbacks: from the cache, else looked up, with its lemma's definitions, and cached. Null when not found, undefined when the request failed or was cancelled. */
async function entryOf(form: string, lookup: Lookup, signal: AbortSignal): Promise<DictionaryEntry | null | undefined> {
  const { language, template, source, limit } = lookup;
  const hit = lookup.fresh ? null : await cached(language, form, source);
  if (hit) return hit;
  const result = await formLookup(language, form, template, limit)(signal);
  if (!result.ok) return result.reason === 'not-found' ? null : undefined;
  await addLemmaDefinitions(language, result.entry, limit);
  putDefinition(language, form, source, result.entry).catch(() => {});
  return result.entry;
}

/**
 * The entries of the two parts of a compound without an entry of its own
 * (krigsakademiet: krig, akademi), or null. The splits are tried likeliest
 * first (see compounds.ts) and the first whose two parts both have an entry
 * wins; a part that is itself a compound without an entry (lerretsryggsekk)
 * does not count, so a split needs both. At most 12 forms are looked up, all
 * started at once in the order of the splits, so the limiter runs the likeliest
 * first; the rest are cancelled once a split is found. Each part is cached
 * like a lookup, and the answer is remembered for the session, so asking
 * again costs no request. Undefined when no split was found but a request
 * failed (Wiktionary answers "too many requests" to a burst): worth a retry.
 */
async function compoundParts(word: string, lookup: Lookup): Promise<DictionaryEntry[] | null | undefined> {
  const key = `${lookup.source}\n${lookup.language}\n${word}`;
  const known = compounds.get(key);
  if (known !== undefined && !lookup.fresh) return known;
  const controller = new AbortController();
  let failed = false;
  const started = new Map<string, Promise<DictionaryEntry | null>>();
  const start = (form: string): Promise<DictionaryEntry | null> | null => {
    let entry = started.get(form) ?? null;
    if (!entry && started.size < MAX_PART_LOOKUPS) {
      entry = entryOf(form, lookup, controller.signal).then(
        (found) => {
          if (found === undefined && !controller.signal.aborted) failed = true;
          return found ?? null;
        },
        () => null,
      );
      started.set(form, entry);
    }
    return entry;
  };
  const splits = compoundSplits(lookup.language, word).map(({ first, heads }) => ({ first: start(first), heads: heads.map(start) }));
  let parts: DictionaryEntry[] | null = null;
  try {
    for (const split of splits) {
      const first = await split.first;
      if (!first) continue;
      for (const pending of split.heads) {
        const head = await pending;
        if (head) {
          parts = [first, head];
          break;
        }
      }
      if (parts) break;
    }
    // Wait for the lookups still running, so that a part not found is remembered as a miss.
    if (!parts) await Promise.all(started.values());
  } finally {
    controller.abort();
  }
  if (!parts && failed) return undefined;
  compounds.set(key, parts);
  return parts;
}

/** Compounds looked into in this session: their parts, or null when no split had both. The key is source, language and word. */
const compounds = new Map<string, DictionaryEntry[] | null>();

/**
 * The entry of a word's dictionary form found through Wiktionary's search
 * (маленьком: маленький), marked `via: 'search'`; three requests at most.
 * Tried after the word and its other forms and before compound parts: it is
 * cheaper than the up to 12 part lookups and, when it finds something, gives
 * the whole word rather than two parts.
 */
async function searchLookup(language: string, word: string, limit: Limit, signal: AbortSignal | undefined): Promise<LookupResult> {
  const answer = await fetchBySearch(language, word, { signal, limit });
  if (answer.kind === 'failed') return { ok: false, reason: answer.reason === 'unreadable' ? 'not-found' : answer.reason };
  const entry = answer.kind === 'found' ? entryFrom(answer.sections, answer.word) : null;
  return entry ? { ok: true, entry: { ...entry, via: 'search' } } : { ok: false, reason: 'not-found' };
}

/** Forget the compounds looked into, for tests. */
export function forgetCompounds(): void {
  compounds.clear();
}

/**
 * Look a word up in the language's dictionary. A cached entry from the same
 * source is returned without a request unless `fresh` is set. When the word
 * is not found, up to 3 other forms of it are tried at once (see
 * fallback-forms.ts) and the likeliest form found wins; an entry found that
 * way, or through a "see" pointer, has the form it was found under as its
 * `word` and is cached under the word asked for. For an inflected form found
 * on Wiktionary, the lemma's definitions are fetched too (best effort). A
 * Norwegian, Danish, Swedish or German word not found in any form may be a
 * compound: the not-found result then carries its two parts' entries when
 * both are found (see compoundParts). In the languages of SEARCH_LANGUAGES a
 * word not found in any form is searched for on Wiktionary before that, and
 * the dictionary form found is returned with `via: 'search'` (see
 * searchLookup). At most 5 requests are open at once; `signal` cancels the
 * search.
 */
export async function lookupWord(
  language: string,
  word: string,
  options: { fresh?: boolean; signal?: AbortSignal } = {},
): Promise<LookupResult> {
  if (!oldSourcesDeleted) {
    oldSourcesDeleted = true;
    deleteDefinitionsFrom(OLD_WIKTIONARY_SOURCES).catch(() => {});
  }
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
  if (!result.ok && result.reason === 'not-found' && !template) {
    result = await searchLookup(language, word, limit, options.signal);
  }
  if (!result.ok && result.reason === 'not-found') {
    const parts = await compoundParts(word, { language, template, source, limit: limiter(PART_CONCURRENT), fresh: options.fresh ?? false });
    if (parts === undefined) return { ok: false, reason: 'timeout' };
    return parts ? { ok: false, reason: 'not-found', parts } : result;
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
