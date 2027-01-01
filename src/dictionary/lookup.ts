import type { DictionaryEntry, LookupResult } from '../types';
import { hasMeanings } from './meanings';
import { printSource } from './cached-lookup';
import { cachedEntry, isOwnDictionary, memoryKey, rememberNoEntry, remembers, sourceOf } from './definition-memory';
import { changeForeground } from './lookup-events';
import { englishOwner } from './fallback-forms';
import { presentAfter, vowelledPrint, vowelSource } from './arabic-vowels';
import { bothCasings, casingSource, lookupCasing, ordinaryOrName } from './casing';
import { createSharing } from './shared-lookups';
import { type Limit, limiter } from '../limiter';
import { MAX_CONCURRENT, counted, fromWiktionaryOnly } from './limit';
import { lemmaOf } from './wiktionary';
import { askLater } from './asked-later';
import { deviceSaysOffline, isOnline } from './network';
import { fetchWiktionary } from './wiktionary-lookup';
import { glossEntry, hasWordGlosses } from './word-glosses';
import { ownEntryWithoutPage } from './grammar-senses';
import { loadLayers, loadLayersOfEntry, partsWithUsualSenses, withLayers } from './definition-layers';
import { printedNames } from './printed-names';
import { type Lookup, entryOf } from './entry-of-form';
import { PART_CONCURRENT, compoundParts, isWholeName } from './compound-parts';
import { deleteOldSourcesLater, refreshLater, renewLater, completed, keep } from './kept-definitions';
import { startLemmaEarly, addLemmaDefinitions } from './lemma-definitions';
import { follow } from './form-lookup';
import { type FirstForm, isMissing, findEntry } from './ways-to-find';
import { capitalisesNouns } from '../languages/writing';

/** A look-up that renews a kept entry from Wiktionary, when nobody waits for it. */
const RENEWAL = { fresh: true, renew: true, background: true, signal: undefined, onRequest: undefined } as const;

/** What a cancelled lookup returns: an aborted request counts as offline (see fetchJson). */
const CANCELLED: LookupResult = { ok: false, reason: 'offline' };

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
 * both are found (see compoundParts). In the languages whose search was measured to work a
 * word not found in any form is searched for on Wiktionary before that, and
 * the dictionary form found is returned with `via: 'search'` (see
 * searchLookup). At most 5 requests are open at once. `signal` cancels every
 * request; a cancelled lookup returns offline and caches and remembers
 * nothing it had not finished. `background`: a lookup ahead of need
 * (fetch-ahead.ts), not counted in foregroundLookups. `onRequest` is called
 * for each request the lookup sends. `renew`: only Wiktionary answers, not
 * the downloaded dictionary. `printed`: the word as the page prints
 * it, and `opening`: whether it starts a sentence there; a German word printed
 * with a capital is asked for capitalised first inside a sentence, and both
 * ways at a sentence's start or when `opening` is not given (see casing.ts).
 */
export async function lookupWord(
  language: string,
  word: string,
  options: { fresh?: boolean; renew?: boolean; signal?: AbortSignal | undefined; background?: boolean; onRequest?: (() => void) | undefined; printed?: string; opening?: boolean; before?: string } = {},
): Promise<LookupResult> {
  const counts = options.background !== true;
  if (counts) changeForeground(1);
  try {
    const [result] = await Promise.all([find(language, word, options), loadLayers(language, word)]);
    const shown = result.ok ? [result.entry] : (result.parts ?? []);
    // Not for a look-up made ahead: the reader may never come to the word, and what Wiktionary is asked ahead has a
    // limit of its own (fetch-ahead.ts).
    if (counts && isOnline() && shown.some((entry) => entry.offline)) {
      renewLater([language, word, options.printed, options.opening].join('\n'), () => lookupWord(language, word, { ...options, ...RENEWAL }));
    }
    if (result.ok) {
      await loadLayersOfEntry(language, word, result.entry);
      return { ...result, entry: withLayers(language, word, result.entry, isOwnDictionary(sourceOf(language).source)) };
    }
    // A grammar word the dictionary has no page for still has the app's own definitions (Turkish "mu", the question
    // particle, said "No definition found"; Wiktionary has no Turkish section on its page).
    const own = result.reason === 'not-found' ? ownEntryWithoutPage(language, word) : null;
    if (own) return { ok: true, entry: own };
    if (result.parts) return { ...result, parts: partsWithUsualSenses(language, result.parts) };
    if (result.reason === 'not-found') rememberNoEntry(memoryKey(printSource(language, word, options), language, word));
    return result;
  } finally {
    if (counts) changeForeground(-1);
    deleteOldSourcesLater();
  }
}

async function find(
  language: string,
  word: string,
  options: { fresh?: boolean; renew?: boolean; signal?: AbortSignal | undefined; onRequest?: (() => void) | undefined; printed?: string | undefined; opening?: boolean | undefined; before?: string | undefined },
): Promise<LookupResult> {
  const vowelled = vowelledPrint(language, options.printed);
  if (vowelled) return findAs(language, word, null, { ...options, vowelled, present: presentAfter(language, options.before) });
  const casing = lookupCasing(language, word, options.printed, options.opening, options.before);
  const names = printedNames(language, word, options.printed);
  if (casing?.casing !== 'either') return findAs(language, word, casing && { first: casing.capital, source: casing.casing }, { ...options, names });
  // At the start of a sentence a capitalised German word may be either word, and so may an English word with a
  // capital inside a sentence (see casing.ts): both are looked up.
  const { fresh = false, signal, onRequest } = options;
  const source = casingSource(sourceOf(language).source, 'either');
  const key = memoryKey(source, language, word);
  if (!fresh) {
    const hit = remembers(key) ?? (await cachedEntry(language, word, source));
    if (hit) {
      refreshLater(hit, key, () => lookupWord(language, word, { ...options, ...RENEWAL }));
      return { ok: true, entry: await completed(language, word, source, hit, { onRequest, signal }) };
    }
  }
  const nounCapitals = capitalisesNouns(language);
  const lowerAs = nounCapitals ? null : { first: word, source: 'inside' as const };
  const [lower, capital] = await Promise.all([findAs(language, word, lowerAs, { ...options, names }), capitalised(language, casing.capital, options)]);
  if (signal?.aborted) return CANCELLED;
  const entries = [lower.ok ? lower.entry : null, capital.ok ? capital.entry : null] as const;
  const combined = nounCapitals ? bothCasings(...entries) : ordinaryOrName(language, ...entries);
  if (!combined) return lower.ok || !capital.ok ? lower : capital;
  const offline = (lower.ok && lower.entry.offline) || (capital.ok && capital.entry.offline);
  const entry: DictionaryEntry = offline && !combined.offline ? { ...combined, offline: true } : combined;
  keep(key, language, word, source, entry);
  return { ok: true, entry };
}

/** The entry of the word's capitalised page alone; for an English possessive without one, that of the name before its 's (China's: China, not china "dishes"). */
async function capitalised(language: string, capital: string, options: FindOptions): Promise<LookupResult> {
  const printed = await findAs(language, capital, null, { ...options, exact: true });
  const owner = englishOwner(language, capital);
  return printed.ok || !owner ? printed : findAs(language, owner, null, { ...options, exact: true });
}

type FindOptions = {
  fresh?: boolean;
  renew?: boolean;
  signal?: AbortSignal | undefined;
  onRequest?: (() => void) | undefined;
  exact?: boolean;
  vowelled?: string | null;
  /** A vowelled print right after أَنْ, لَمْ, سَوْفَ…: a verb is in the present (see presentAfter). */
  present?: boolean;
  /** The word as a name, when it is printed with a capital: tried before the word is split into parts (see nameForms). */
  names?: readonly string[];
};

/** How long a lookup nobody waits for any more keeps going, for a caller about to ask for the same word (see shared-lookups.ts). */
const SHARE_GRACE_MS = 500;
const sharing = createSharing<LookupResult>(CANCELLED, SHARE_GRACE_MS);

/**
 * The lookup of one form of the word, shared with every other caller asking for the same form while it runs (see
 * shared-lookups.ts): a tap on a word that is being looked up ahead joins that lookup. A fresh lookup (Try again) is
 * never shared.
 */
function findAs(language: string, word: string, first: FirstForm | null, options: FindOptions): Promise<LookupResult> {
  if (options.fresh) return findAsAlone(language, word, first, options);
  const { exact = false, vowelled = null, names = [], present = false } = options;
  const key = [sourceOf(language).source, language, word, first?.first ?? '', first?.source ?? '', exact ? 'exact' : '', vowelled ?? '', names.join(' / '), present ? 'present' : ''].join('\n');
  return sharing.share(key, options.signal, (signal) => findAsAlone(language, word, first, { ...options, signal }));
}

/** Lookups running now that callers share, for tests. */
export const sharedLookupsRunning = (): number => sharing.running();

/** Whether the word is looked up for a print with a capital that no other rule explains. */
const printedAsName = (first: FirstForm | null) => first?.source === 'capital' || first?.source === 'inside';

/**
 * The lookup of one form of the word, on its own. `first`: a form asked for before the word itself (a German word printed with a
 * capital inside a sentence, Haar for haar), whose answers are cached apart (see casing.ts). `exact`: the form only,
 * as given, without other forms, search or compound parts, and not remembered under another key.
 */
async function findAsAlone(
  language: string,
  word: string,
  first: FirstForm | null,
  { fresh = false, renew = false, signal, onRequest, exact = false, vowelled = null, names = [], present = false }: FindOptions,
): Promise<LookupResult> {
  const { source: plainSource, template } = sourceOf(language);
  const source = vowelSource(casingSource(plainSource, first?.source ?? null), vowelled, present);
  const key = memoryKey(source, language, word);

  if (!fresh) {
    const hit = remembers(key) ?? (await cachedEntry(language, word, source));
    if (hit) {
      refreshLater(hit, key, () => findAs(language, word, first, { ...RENEWAL, exact, vowelled, names, present }));
      return { ok: true, entry: await completed(language, word, source, hit, { onRequest, signal }) };
    }
  }

  const answering = (limit: Limit) => (renew ? fromWiktionaryOnly(limit) : limit);
  const limit = answering(counted(limiter(MAX_CONCURRENT), onRequest));
  // A vowelled print goes by its page's lines first; after أَنْ or لَمْ its dictionary form is asked for at once too,
  // for when the page lists only the past written the same (أَقْرَأَ "he made someone read": قَرَأَ "to read").
  const early = exact || (vowelled && !present) ? new Map() : startLemmaEarly(language, word, limit, signal, present);
  const result = await findEntry({ language, word, first, vowelled, present, names, exact, template }, { limit, signal, early });
  if (isMissing(result, signal) && !exact && !(printedAsName(first) && isWholeName(language, word))) {
    const parts = await compoundParts(word, { language, template, source: plainSource, limit: answering(limiter(PART_CONCURRENT)), fresh }, signal);
    if (signal?.aborted) return CANCELLED;
    if (parts === undefined) return { ok: false, reason: 'timeout' };
    return parts ? { ok: false, reason: 'not-found', parts } : result;
  }
  if (signal?.aborted) return CANCELLED;
  if (!result.ok) return result;
  const missed = await addLemmaDefinitions(language, result.entry, limit, signal, early);
  if (signal?.aborted) return CANCELLED;
  // Without its dictionary form's definitions the entry is not kept, so that the next look fetches them: kept, a form
  // such as acordarse ("verb form of acordar") said "No definition found" for good (Ane, 10 Dec 2026). With nothing
  // to show at all, the look failed as the fetch did.
  if (missed) return hasMeanings(result.entry) ? result : { ok: false, reason: missed };
  keep(key, language, word, source, result.entry);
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
  const limit = fromWiktionaryOnly(limiter(MAX_CONCURRENT));
  await forEachLimited(
    words,
    MAX_CONCURRENT,
    async (word) => {
      const answer = await fetchWiktionary(language, word, { signal: options.signal, limit });
      // A starter book's own answer given offline is not stored as Wiktionary's: the word is asked for again later.
      if (answer.kind !== 'failed' && answer.offline) return;
      if (answer.kind === 'found') lemmas.set(word, answer.word === word ? lemmaOf(answer.sections, word, language) : word);
      else if (answer.kind === 'missing') lemmas.set(word, null);
    },
    options.signal,
  );
  return lemmas;
}

/** When the dictionary last answered a lookupExact (found or not), in ms; 0 when never. */
let dictionaryAnswered = 0;

/**
 * Whether the dictionary answered in the last few minutes: the device is online even where the browser says it is not
 * (Safari in the iPhone simulator reports navigator.onLine false with a working network).
 */
export const dictionaryAnsweredLately = (now = Date.now()): boolean => dictionaryAnswered > 0 && now - dictionaryAnswered < 5 * 60_000;

/**
 * The first of `forms` that has an entry of its own, looked up as given, one after another: no other forms, no
 * search and no compound parts, so that a phrase finds only its own entry (story PD2). Cached like a lookup.
 * Not found when none has one; offline or timeout when none was found and a request failed.
 */
export async function lookupExact(language: string, forms: readonly string[], options: { signal?: AbortSignal } = {}): Promise<LookupResult> {
  const { source, template } = sourceOf(language);
  const lookup: Lookup = { language, template, source, limit: limiter(2), fresh: false };
  const { controller, release } = follow(options.signal);
  let failed = false;
  try {
    for (const form of [...new Set(forms)]) {
      const known = remembers(memoryKey(source, language, form));
      const entry = known ?? (await entryOf(form, lookup, controller.signal));
      if (controller.signal.aborted) return CANCELLED;
      // Only Wiktionary's answer says the device is online: not the downloaded dictionary's (DictionaryEntry.offline),
      // nor a word it lacks, which is its answer only while Wiktionary is known to be out of reach (isOnline).
      if (entry === null ? isOnline() : entry !== undefined && !entry.offline) dictionaryAnswered = Date.now();
      if (entry?.offline && isOnline()) {
        const renewal: Lookup = { ...lookup, limit: fromWiktionaryOnly(limiter(2)), fresh: true };
        askLater(`exact\n${language}\n${form}`, async () => (await entryOf(form, renewal, new AbortController().signal)) !== undefined);
      }
      if (entry) return { ok: true, entry };
      if (entry === undefined) failed = true;
    }
    // The app's own definitions, of the forms themselves: a particle verb such as "slippe inn" that Wiktionary lacks
    // (see app/particle-verbs.ts; Ane, 17 Dec 2026).
    if (!template && hasWordGlosses(language)) {
      for (const form of forms) {
        const own = await glossEntry(language, form);
        if (own) return { ok: true, entry: own };
      }
    }
  } finally {
    release();
  }
  return { ok: false, reason: failed ? (deviceSaysOffline() ? 'offline' : 'timeout') : 'not-found' };
}
