import type { DictionaryEntry, LookupResult } from '../types';
import { hasMeanings } from './meanings';
import { cachedEntry, changeForeground, isOwnDictionary, memoryKey, remembers, sourceOf } from './definition-memory';
import { nameForms } from './compounds';
import { hasNameCases } from './name-cases';
import { arabicAfterFuture, arabicWithMy, englishOwner, fallbackForms, fallbackLimit } from './fallback-forms';
import { presentAfter, sectionsForPrint, vowelledPrint, vowelSource } from './arabic-vowels';
import { bothCasings, type Casing, casingSource, lookupCasing, ordinaryOrName } from './casing';
import { createSharing } from './shared-lookups';
import { limiter, MAX_CONCURRENT, counted } from './limit';
import { lemmaOf } from './wiktionary';
import { usualWordWithoutVowels } from './usual-lemma';
import { nuktaSpelling } from './hindi-nukta';
import { otherHindiSpellings } from './hindi-spelling';
import { isOnline } from './network';
import { fetchWiktionary } from './wiktionary-lookup';
import { straightApostrophes } from '../text/apostrophes';
import { glossEntry, hasWordGlosses } from './word-glosses';
import { ownEntryWithoutPage } from './grammar-senses';
import { loadLayers, loadLayersOfEntry, partsWithUsualSenses, withLayers } from './definition-layers';
import { primaryLanguage } from '../text/word-key';
import { searchLookup, joinedLookup, ownDictionaryWord, ownGlosses } from './other-ways';
import { printedNames } from './printed-names';
import { type Lookup, entryOf } from './entry-of-form';
import { PART_CONCURRENT, compoundParts } from './compound-parts';
import { deleteOldSourcesLater, refreshLater, completed, keep, current } from './kept-definitions';
import { startLemmaEarly, tableFormLookup, addLemmaDefinitions } from './lemma-definitions';
import { arabicLemmaByVowels } from './arabic-lemma';
import { follow, type PageReads, formLookup, onlyVerbForms, joinedReading, vowelledFormLookup, firstSettled } from './form-lookup';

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
 * both are found (see compoundParts). In the languages of SEARCH_LANGUAGES a
 * word not found in any form is searched for on Wiktionary before that, and
 * the dictionary form found is returned with `via: 'search'` (see
 * searchLookup). At most 5 requests are open at once. `signal` cancels every
 * request; a cancelled lookup returns offline and caches and remembers
 * nothing it had not finished. `background`: a lookup ahead of need
 * (fetch-ahead.ts), not counted in foregroundLookups. `onRequest` is called
 * for each request the lookup sends. `printed`: the word as the page prints
 * it, and `opening`: whether it starts a sentence there; a German word printed
 * with a capital is asked for capitalised first inside a sentence, and both
 * ways at a sentence's start or when `opening` is not given (see casing.ts).
 */
export async function lookupWord(
  language: string,
  word: string,
  options: { fresh?: boolean; signal?: AbortSignal; background?: boolean; onRequest?: () => void; printed?: string; opening?: boolean; before?: string } = {},
): Promise<LookupResult> {
  const counts = options.background !== true;
  if (counts) changeForeground(1);
  try {
    const [result] = await Promise.all([find(language, word, options), loadLayers(language, word)]);
    if (result.ok) {
      await loadLayersOfEntry(language, word, result.entry);
      return { ...result, entry: withLayers(language, word, result.entry, isOwnDictionary(sourceOf(language).source)) };
    }
    // A grammar word the dictionary has no page for still has the app's own definitions (Turkish "mu", the question
    // particle, said "No definition found"; Wiktionary has no Turkish section on its page).
    const own = result.reason === 'not-found' ? ownEntryWithoutPage(language, word) : null;
    if (own) return { ok: true, entry: own };
    return result.parts ? { ...result, parts: partsWithUsualSenses(language, result.parts) } : result;
  } finally {
    if (counts) changeForeground(-1);
    deleteOldSourcesLater();
  }
}

async function find(
  language: string,
  word: string,
  options: { fresh?: boolean; signal?: AbortSignal | undefined; onRequest?: (() => void) | undefined; printed?: string | undefined; opening?: boolean | undefined; before?: string | undefined },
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
    const hit = current(remembers(key) ?? (await cachedEntry(language, word, source)));
    if (hit) {
      refreshLater(hit, key, () => lookupWord(language, word, { ...options, signal: undefined, onRequest: undefined, fresh: true, background: true }));
      return { ok: true, entry: await completed(language, word, source, hit, { onRequest, signal }) };
    }
  }
  const german = primaryLanguage(language) === 'de';
  const lowerAs = german ? null : { first: word, source: 'inside' as const };
  const [lower, capital] = await Promise.all([findAs(language, word, lowerAs, { ...options, names }), capitalised(language, casing.capital, options)]);
  if (signal?.aborted) return CANCELLED;
  const combine = german ? bothCasings : ordinaryOrName;
  const combined = combine(lower.ok ? lower.entry : null, capital.ok ? capital.entry : null);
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
function findAs(language: string, word: string, first: { first: string; source: Casing } | null, options: FindOptions): Promise<LookupResult> {
  if (options.fresh) return findAsAlone(language, word, first, options);
  const { exact = false, vowelled = null, names = [], present = false } = options;
  const key = [sourceOf(language).source, language, word, first?.first ?? '', first?.source ?? '', exact ? 'exact' : '', vowelled ?? '', names.join(' / '), present ? 'present' : ''].join('\n');
  return sharing.share(key, options.signal, (signal) => findAsAlone(language, word, first, { ...options, signal }));
}

/** Lookups running now that callers share, for tests. */
export const sharedLookupsRunning = (): number => sharing.running();

/**
 * The lookup of one form of the word, on its own. `first`: a form asked for before the word itself (a German word printed with a
 * capital inside a sentence, Haar for haar), whose answers are cached apart (see casing.ts). `exact`: the form only,
 * as given, without other forms, search or compound parts, and not remembered under another key.
 */
async function findAsAlone(
  language: string,
  word: string,
  first: { first: string; source: Casing } | null,
  { fresh = false, signal, onRequest, exact = false, vowelled = null, names = [], present = false }: FindOptions,
): Promise<LookupResult> {
  const { source: plainSource, template } = sourceOf(language);
  const source = vowelSource(casingSource(plainSource, first?.source ?? null), vowelled, present);
  const key = memoryKey(source, language, word);

  if (!fresh) {
    const hit = current(remembers(key) ?? (await cachedEntry(language, word, source)));
    if (hit) {
      refreshLater(hit, key, () => findAs(language, word, first, { fresh: true, exact, vowelled, names, present }));
      return { ok: true, entry: await completed(language, word, source, hit, { onRequest, signal }) };
    }
  }

  const limit = counted(limiter(MAX_CONCURRENT), onRequest);
  // A vowelled print goes by its page's lines first; after أَنْ or لَمْ its dictionary form is asked for at once too,
  // for when the page lists only the past written the same (أَقْرَأَ "he made someone read": قَرَأَ "to read").
  const early = exact || (vowelled && !present) ? new Map() : startLemmaEarly(language, word, limit, signal, present);
  const notFound = (r: LookupResult) => !r.ok && r.reason === 'not-found' && !signal?.aborted;
  const pageReads: PageReads = new Map();
  const firstForms = withStraightApostrophes(first && first.first !== word ? [first.first, ...(first.source === 'printed' ? names : []), word] : [word]);
  let result: LookupResult = { ok: false, reason: 'not-found' };
  const usual = exact || vowelled || template ? null : await usualWordWithoutVowels(language, word);
  for (const form of usual ? [usual, ...firstForms] : firstForms) {
    result = await firstSettled([formLookup(language, form, template, limit, vowelled, false, { present }, pageReads)], signal);
    if (!notFound(result)) break;
  }
  if (notFound(result) && !exact && primaryLanguage(language) === 'hi') {
    // Printed without the nukta Wiktionary spells it with: रकम is रक़म (hindi-nukta.ts).
    // Or in the other of two spellings: मन्दिर is मंदिर, लगाई is लगायी (hindi-spelling.ts).
    for (const spelled of [await nuktaSpelling(word), ...otherHindiSpellings(word)]) {
      if (spelled && notFound(result)) result = await firstSettled([formLookup(language, spelled, template, limit)], signal);
    }
  }
  // A vowelled print is given whole: its marks say more than its letters (عَلَيَّ, see fallback-forms.ts).
  const owner = first?.source === 'capital' ? englishOwner(language, first.first) : null;
  // A name with more than one capital keeps them in its other forms too: Finnish Valko-Venäjän is Valko-Venäjä.
  const printedForms = first?.source === 'printed' ? [...nameForms(language, first.first), ...fallbackForms(language, first.first)] : [];
  const otherForms = exact ? [] : [...(owner ? [owner] : []), ...printedForms, ...fallbackForms(language, vowelled ?? word)].filter((form) => !firstForms.includes(form));
  const tried = otherForms.slice(0, fallbackLimit(language));
  if (result.ok && vowelled && !exact && onlyVerbForms(result.entry)) {
    // أُمِّي is also "go (to a woman)", a form of أَمَّ, written the same: a noun with ـي "my" is read first, when it has an entry.
    const mine = tried.filter((form) => arabicWithMy(vowelled, form));
    const noun = mine.length > 0 ? await firstSettled(mine.map((form) => vowelledFormLookup(language, form, template, limit, vowelled, present)), signal) : null;
    if (noun?.ok) result = noun;
  }
  if (notFound(result) && vowelled && tried.length > 0) {
    // Each shorter form keeps the print's vowels, so that its page's other words are left out (وَجَدَّتِي is جَدَّة
    // "grandmother", not جِدَّة "newness"; see printOfForm). When none has an entry so, they are read whole below.
    result = await firstSettled(tried.map((form) => vowelledFormLookup(language, form, template, limit, vowelled, present)), signal);
  }
  if (notFound(result) && vowelled && !exact && !template) {
    // No page line has the print's vowels (the downloaded dictionary knows أقرأ only as أَقْرَأَ "to make someone
    // read"): the tables of forms say whose form the print is, vowels and all (أَقْرَأُ is "I read", of قَرَأَ), so
    // that every form of one verb in a book goes to the same dictionary word (Ane, 18 Dec 2026).
    const found = await arabicLemmaByVowels(language, [word, ...tried], vowelled, present || tried.some((form) => arabicAfterFuture(vowelled, form)));
    if (found) {
      // Only the lines of the word's own headword: مَكَّنَ "to enable", not مَكُنَ "to be strong" on the same page.
      const { lemma, headword } = found;
      const answer = fetchWiktionary(language, lemma, { signal, limit, headwords: headword !== null }).then((page) => {
        const own = page.kind === 'found' && headword ? sectionsForPrint(page.sections, headword, { strictEnd: true }) : [];
        return own.length > 0 && page.kind === 'found' ? { ...page, sections: own } : page;
      });
      // Kept with the early answers, so that the dictionary form's definitions added at the end are its own lines too.
      early.set(lemma, answer);
      result = await tableFormLookup(language, word, limit, signal, new Map([[lemma, answer]]));
    }
  }
  if (notFound(result) && tried.length > 0 && !template && !exact) {
    // A dictionary word Wiktionary lacks is not a form of a shorter one: "prestere" is to achieve, not prest "priest".
    const own = await ownDictionaryWord(language, word);
    if (own) result = own;
  }
  if (notFound(result) && tried.length > 0) {
    result = await firstSettled(tried.map((form) => formLookup(language, form, template, limit)), signal);
  }
  if (result.ok && !vowelled && !exact && language === 'ar' && onlyVerbForms(result.entry) && tried.length > 0) {
    // An unvowelled word whose page, or whose first shorter form's page, is only a rare form of a verb is far more often
    // a common word with something written onto it: لحسن الحظ is "fortunately" (ل + حسن), not لَحِسْنَ "they licked";
    // الحظ is "the luck"; لحياة is "for a life", not لحيا, a form of لحى "to strip bark" (hand check of modern Arabic
    // pages, 18 Dec 2026). See arabicJoinedReading.
    const joined = await firstSettled(tried.map((form) => joinedReading(language, word, form, template, limit)), signal);
    if (joined.ok) result = joined;
  }
  // After أَنْ or لَمْ the page's own verb (a past) is wrong, not just unlisted: its table of forms is asked first.
  const wholePageLast = present;
  if (notFound(result) && vowelled && !exact && otherForms.length === 0 && !wholePageLast) {
    // No line of the page has the printed vowels, and the word has nothing joined to it to take off, so the page is
    // still its own page: Wiktionary just does not list the printed form (أُحِبُّ "I love" is on أحب only as أَحَبَّ
    // "he loved"). A word with something joined (بِطَرِيقِ, لَهُمْ) goes on to its other forms instead.
    result = await firstSettled([formLookup(language, word, template, limit, vowelled, true, {}, pageReads)], signal);
  }
  if (!result.ok && !template && !exact && !signal?.aborted && hasWordGlosses(language)) {
    // The app's own definitions of words Wiktionary lacks (nødt, dit, tvert): kept with the app, so offline too.
    const own = await ownGlosses(language, word);
    if (own) result = own;
  }
  if (notFound(result) && !template && !exact) {
    result = await joinedLookup(language, word, limit, signal);
  }
  if (notFound(result) && !template && !exact) {
    result = await tableFormLookup(language, word, limit, signal, early);
  }
  // A name is a name before it is two words: Russlands is Russland's, not rus "intoxication" + land (Ane, 17 Dec
  // 2026). The name and its forms without a case ending are asked for before the word is split, and where the language
  // has a rule for each case, before the search too, which the downloaded dictionary cannot answer (Лондоном).
  const namesFirst = hasNameCases(language);
  const nameLookup = async (otherwise: LookupResult): Promise<LookupResult> => {
    const forms = names.flatMap((name) => nameForms(language, name)).filter((form) => !firstForms.includes(form) && !tried.includes(form));
    return forms.length > 0 ? firstSettled(forms.map((form) => formLookup(language, form, template, limit)), signal) : otherwise;
  };
  if (notFound(result) && !exact && namesFirst) result = await nameLookup(result);
  if (notFound(result) && !template && !exact) {
    result = await searchLookup(language, word, limit, signal);
  }
  if (notFound(result) && vowelled && !exact && otherForms.length === 0 && wholePageLast) {
    result = await firstSettled([formLookup(language, word, template, limit, vowelled, true, {}, pageReads)], signal);
  }
  if (notFound(result) && !exact && !namesFirst) result = await nameLookup(result);
  if (notFound(result) && !exact) {
    const parts = await compoundParts(word, { language, template, source: plainSource, limit: limiter(PART_CONCURRENT), fresh }, signal);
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

/**
 * The forms to ask for, each with typographic apostrophes made straight first when it has any: Wiktionary has
 * Dutch zebra's, 's and French aujourd'hui under a straight apostrophe, and no page for zebra’s as books print it.
 */
function withStraightApostrophes(forms: string[]): string[] {
  return [...new Set(forms.flatMap((form) => [straightApostrophes(form), form]))];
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
      // The downloaded dictionary's answer is not stored as Wiktionary's: the word is asked for again later.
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
      const known = current(remembers(memoryKey(source, language, form)) ?? null);
      const entry = known ?? (await entryOf(form, lookup, controller.signal));
      if (controller.signal.aborted) return CANCELLED;
      // Only Wiktionary's answer says the device is online: not the downloaded dictionary's (DictionaryEntry.offline),
      // nor a word it lacks, which it answers only while Wiktionary is known to be out of reach (isOnline).
      if (entry === null ? isOnline() : entry !== undefined && !entry.offline) dictionaryAnswered = Date.now();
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
  return { ok: false, reason: failed ? (typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'timeout') : 'not-found' };
}
