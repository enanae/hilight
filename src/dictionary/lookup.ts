import type { Definition, DictionaryEntry, LookupResult } from '../types';
import { deleteDefinitionsFrom, putDefinition } from '../vocab/db';
import { hasMeanings } from './meanings';
import { byReflexiveRank, isReflexiveSense } from './pronominal';
import { cachedEntry, changeForeground, isEarlierShape, isOwnDictionary, memoryKey, remember, remembers, sourceOf } from './definition-memory';
import { formTable, lookUpForms, tableForm, tableHeadForm } from '../forms/registry';
import { knownSplit, loadCompoundList, type KnownSplit } from '../forms/compound-list';
import { TABLE_SPLITS_ONLY, compoundSplits, isPrefix, isSuffix, nameForms, tableSplit } from './compounds';
import { hasNameCases } from './name-cases';
import { customUrl, parseCustom } from './custom';
import { isInfinitive, joinedLine, joinedPronouns, reflexiveOf } from './joined-pronouns';
import { arabicAfterFuture, arabicJoinedReading, arabicWithMy, englishOwner, fallbackForms, fallbackLimit } from './fallback-forms';
import { presentAfter, printOfForm, sectionsForPrint, vowelledPrint, vowelsAgree, vowelSource, type PrintRules } from './arabic-vowels';
import { loadedParadigms, loadParadigms } from '../forms/paradigms';
import { ARABIC_MARKS } from '../text/arabic-marks';
import { bothCasings, type Casing, casingSource, lookupCasing, ordinaryOrName, ownCapitals } from './casing';
import { fetchJson } from './fetch-json';
import { createSharing } from './shared-lookups';
import { type Limit, limiter } from './limit';
import { entryFrom, lemmaDefinitionsOfItsKind, lemmaOf } from './wiktionary';
import { commonWords } from '../phrases/grammar-words';
import { usualWordWithoutVowels, withUsualLemma } from './usual-lemma';
import { nuktaSpelling } from './hindi-nukta';
import { otherHindiSpellings } from './hindi-spelling';
import { isOnline } from './network';
import { fetchBySearch, fetchWiktionary, type RequestOptions, type WiktionaryAnswer } from './wiktionary-lookup';
import { straightApostrophes } from '../text/apostrophes';
import { chineseInCommonReadingOrder } from './chinese-reading-order';
import { glossEntry, hasWordGlosses } from './word-glosses';
import { ownEntryWithoutPage } from './grammar-senses';
import { loadLayers, loadLayersOfEntry, partsWithUsualSenses, withLayers } from './definition-layers';
import { primaryLanguage } from '../text/word-key';
import { whenIdle } from '../browser-turns';

/** The most requests one lookup, or one fetchLemmas call, has open at once. */
const MAX_CONCURRENT = 5;
/** The most forms looked up to find a compound's parts. */
const MAX_PART_LOOKUPS = 12;
/** Lookups more for a word with an ending that makes nouns or adjectives (sårbar|het): the word before it, the ending, and the word spelled like it. */
const MORE_FOR_AN_ENDING = 3;
/** Part lookups open at once. Most of them are misses, each costing two requests, and Wiktionary refuses bursts. */
const PART_CONCURRENT = 2;
/**
 * Cache keys for Wiktionary entries too old to show; what is stored under them is deleted at the first lookup. The
 * keys after them are still shown while a fresh copy is fetched (EARLIER_WIKTIONARY_SOURCES, definition-memory.ts).
 */
const OLD_WIKTIONARY_SOURCES = ['wiktionary', 'wiktionary:2', 'wiktionary:3', 'wiktionary:4', 'wiktionary:5'];
let oldSourcesDeleted = false;
/** How long the deletion of old cache rows waits for the browser to be idle. */
const CLEANUP_WAIT_MS = 5000;

/** Delete the rows cached under old keys, once, when the browser is idle after a lookup, so that it never delays a popup. */
function deleteOldSourcesLater(): void {
  if (oldSourcesDeleted) return;
  oldSourcesDeleted = true;
  void whenIdle(CLEANUP_WAIT_MS, CLEANUP_WAIT_MS).then(() => deleteDefinitionsFrom(OLD_WIKTIONARY_SOURCES)).catch(() => {});
}

/** What a cancelled lookup returns: an aborted request counts as offline (see fetchJson). */
const CANCELLED: LookupResult = { ok: false, reason: 'offline' };

/** A controller that is aborted with `signal` too; `release` stops following it. */
function follow(signal: AbortSignal | undefined): { controller: AbortController; release: () => void } {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);
  return { controller, release: () => signal?.removeEventListener('abort', abort) };
}

const cached = cachedEntry;

/** Words waiting for a fresh copy of an entry read from an earlier cache key, one fetched at a time. */
const refreshing = new Map<string, () => Promise<unknown>>();
let refreshRunning = false;

/**
 * Look the word up again in the background when its entry was read from an earlier cache key (isEarlierShape): the
 * reader sees the kept entry at once, and the next look finds the fresh one. One at a time, when the browser is idle,
 * so that it never competes with a lookup the reader is waiting for.
 */
function refreshLater(hit: DictionaryEntry, key: string, refresh: () => Promise<unknown>): void {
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
 * The dictionary form's senses with its reflexive ones first, for a word whose joined pronoun makes the verb reflexive:
 * poniéndose is ponerse, "to become, to get", before poner's "to put"; acordarse is "to remember" before acordar's "to
 * agree" (Ane, 10 Dec 2026). The senses as they are for any other word.
 */
export function reflexiveFirst(language: string, word: string, senses: Definition[]): Definition[] {
  if (!joinedPronouns(language, word)?.reflexive || !senses.some(isReflexiveSense)) return senses;
  return byReflexiveRank(senses);
}

/**
 * Adds the definitions of the entry's dictionary form. Returns why they could not be fetched (the dictionary was
 * unreachable, slow or busy), or null when they were, or when there is none to fetch or the dictionary has none.
 */
/**
 * The word whose definitions the entry also offers: its dictionary form; else the word another line names it a form of
 * ("era": a noun, and a form of ser), so that the panel can offer that word's definitions too (F1: "era" in "el tono
 * era serio" is "was"). Null when there is none other than the word.
 */
function lemmaToAdd(entry: DictionaryEntry): string | null {
  const lemma = entry.lemma ?? formLines(entry).find((d) => d.lemma)?.lemma ?? seeAlso(entry);
  return lemma && lemma !== entry.word ? lemma : null;
}

/** The dictionary forms the entry's form lines name, in their order ("baja": bajar, bajo). */
function namedLemmas(entry: DictionaryEntry): string[] {
  return [...new Set(formLines(entry).flatMap((d) => (d.lemma && d.lemma !== entry.word ? [d.lemma] : [])))];
}

/** A line that says the word is a shortening of a longer one: "short for 河粉 (héfěn)", "abbreviation of 北京". */
const SHORTENING = /^(?:\([^)]*\)\s*)?(?:short for|abbreviation of|clipping of|ellipsis of|initialism of|acronym of)\b/iu;

/**
 * The word a line points to whose meanings the entry offers after its own (gerne: gern), unless the line only says the
 * word is short for it: the longer word is another word, and its line already says so (河 "short for 河粉", 日 "short
 * for 日曜日: Sunday"). Read off the text too, so that an entry kept from before reads the same.
 */
function seeAlso(entry: DictionaryEntry): string | undefined {
  const named = entry.seeAlso;
  return named && entry.definitions.some((d) => SHORTENING.test(d.text) && d.text.includes(named)) ? undefined : named;
}

/**
 * The entry's lines that make it a form of another word. A shortening is one only for a word with no meanings of its
 * own: 河 "river" is not a form of 河粉 "rice noodles", which its Cantonese line "short for 河粉" names. Fetching that
 * page too kept 河 waiting for a second round trip, and for good when it failed (Ane, 17 Dec 2026: 河 took very long
 * to load on the Vocabulary word page). Most Chinese characters have such a line (京: short for 北京).
 */
function formLines(entry: DictionaryEntry): Definition[] {
  const forms = entry.definitions.filter((d) => d.formOf);
  const ownMeanings = entry.definitions.some((d) => !d.formOf && !d.ownSense);
  return ownMeanings ? forms.filter((d) => !SHORTENING.test(d.text)) : forms;
}

/** How many of a word's dictionary forms are asked for: the one it usually is, and up to two more (botas: bota, boto, botar). */
const MAX_LEMMAS = 3;

/**
 * The dictionary forms whose definitions the entry offers: the one the language's table of forms takes the word for
 * first (the word whose level it shows), else lemmaToAdd's; then another its lines name. "una voz baja" is the adjective
 * bajo, "low", though baja's page names the verb bajar first: with one form asked, the panel had only bajar's "to go
 * down", and no adjective to switch to (Ane, 10 Dec 2026).
 */
function lemmasToAdd(language: string, entry: DictionaryEntry): string[] {
  const first = lemmaToAdd(entry);
  if (!first) return [];
  const named = namedLemmas(entry);
  const usual = tableForm(language, entry.word);
  return [...new Set([...(usual && named.includes(usual) ? [usual] : []), first, ...named])].slice(0, MAX_LEMMAS);
}

/**
 * Whether the entry still lacks its dictionary form's definitions because their request failed: they are fetched
 * again when it is read back. Stored so before 10 Dec 2026, manzanas ("two blocks away") kept only its own two lines,
 * apple and butterfingers, and never offered manzana's "city block" (Ane, 10 Dec 2026). Likewise a form of two
 * dictionary forms stored when only one was asked for (baja: bajar's, not bajo's).
 */
export function lacksLemmaDefinitions(entry: DictionaryEntry): boolean {
  if (lemmaToAdd(entry) === null) return false;
  const named = namedLemmas(entry).length;
  if (entry.lemmaDefinitions === undefined) return true;
  // A dictionary form the table of forms chose after the entry was stored (withUsualLemma: piccole is piccolo's).
  if (entry.lemmasAsked !== undefined && entry.lemma !== undefined && entry.lemma !== entry.word && !entry.lemmasAsked.includes(entry.lemma)) return true;
  return entry.lemmasAsked === undefined ? named > 1 : entry.lemmasAsked.length < Math.min(MAX_LEMMAS, named);
}

/** The definitions of a dictionary form of the entry's word, marked as that form's. */
function definitionsOf(language: string, entry: DictionaryEntry, lemma: string, definitions: readonly Definition[]): Definition[] {
  const marked = definitions.map((d) => ({ ...d, of: lemma }));
  return reflexiveFirst(language, entry.word, lemmaDefinitionsOfItsKind({ ...entry, lemma }, marked));
}

/** Answers asked for before they were needed: a dictionary form fetched while the word itself is (startLemmaEarly). */
type EarlyAnswers = Map<string, Promise<WiktionaryAnswer>>;

/**
 * Start fetching the word's dictionary form while the word itself is fetched, when the language's table of forms
 * knows it (lese: lesen, casas: casa). A word and its dictionary form were fetched one after the other, each a round
 * trip of its own, so an inflected word waited twice as long for its definition (thread "Find what made the app
 * slower today", 10 Dec 2026). The answer waits in `early` for addLemmaDefinitions; unused, it costs one request.
 */
function startLemmaEarly(language: string, word: string, limit: Limit, signal: AbortSignal | undefined, another = false): EarlyAnswers {
  const early: EarlyAnswers = new Map();
  const usual = another ? anotherTableForm(language, word) : (tableForm(language, word) ?? shorterTableForm(language, word));
  if (!usual || usual === word || joinedPronouns(language, word)?.reflexive === true) return early;
  const answer = fetchWiktionary(language, usual, { signal, limit });
  answer.catch(() => {});
  early.set(usual, answer);
  return early;
}

/** An Arabic letter with a vowel mark (fatha to sukun) on it. */
const MARKED_LETTER = /[\u0621-\u064A]\u0651?[\u064B-\u0652]/gu;

/**
 * The dictionary word of an Arabic vowelled print by its tables of forms, which keep the vowels: the first word with a
 * form whose letters are one of `forms` (the word, then its shorter forms) and whose vowels agree with the print's,
 * the last vowel too, and no past when `present`, with the vowelled headword of its table. Null when the tables are
 * not to be had or have no such form.
 */
async function arabicLemmaByVowels(language: string, forms: readonly string[], vowelled: string, present: boolean): Promise<{ lemma: string; headword: string | null } | null> {
  if (primaryLanguage(language) !== 'ar') return null;
  const table = loadedParadigms(language) ?? (await loadParadigms(language));
  if (!table) return null;
  for (const form of forms) {
    const print = printOfForm(vowelled, form);
    // A print with a vowel on one letter only (a name such as بِن) says too little to choose a word by.
    if (print === null || (print.match(MARKED_LETTER) ?? []).length < 2) continue;
    for (const lemma of table.lemmasOf(form)) {
      for (const paradigm of table.of(lemma)) {
        // After أَنْ, لَمْ or the future's سَ the print is no past (presentAfter, arabicAfterFuture).
        const cells = [...paradigm.cells].filter(([name]) => !(present && paradigm.kind === 'verb' && name.startsWith('past.'))).map(([, cell]) => cell);
        if (!cells.some((cell) => cell.replace(ARABIC_MARKS, '') === form && vowelsAgree(print, cell, { strictEnd: true }))) continue;
        // The word's own vowelled headword, which tells apart verbs spelled alike (مَكُنَ, مَكَّنَ).
        const head = paradigm.cells.get(paradigm.kind === 'verb' ? 'past.3ms' : paradigm.kind === 'adj' ? 'sg.m' : 'sg.indef');
        // A word spelled like another's has its line under its vowelled headword (مَكَّنَ): pages are asked by letters.
        return { lemma: lemma.replace(ARABIC_MARKS, ''), headword: head ?? null };
      }
    }
  }
  return null;
}

/**
 * The first dictionary form the table of forms gives the word other than the word itself: أقرأ is its own dictionary
 * form (أَقْرَأَ "to make someone read") and a form of قرأ "to read".
 */
function anotherTableForm(language: string, word: string): string | null {
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, word);
  return answer?.candidates.find((candidate) => candidate !== word) ?? null;
}

/**
 * The dictionary form the table of forms gives one of the word's shorter forms (fallbackForms), when it has none for
 * the word itself: Finnish vaivanasi "as your trouble" is vaivana, a form of vaiva, with -si "your" taken off. Without
 * it such a word went on to compound parts (vaiva + asea, 16 Dec 2026).
 */
function shorterTableForm(language: string, word: string): string | null {
  for (const form of fallbackForms(language, word).slice(0, fallbackLimit(language))) {
    const usual = tableForm(language, form);
    if (usual) return usual;
  }
  return null;
}

/**
 * The printed word as a form of the dictionary form the table of forms gives it, when the word has no page of its
 * own: Finnish vauvaa is vauva's, parvekkeelle parveke's. The dictionary form was already being fetched
 * (startLemmaEarly), so this costs no request. Before, such a word showed "No definition found" with the answer in
 * hand (29 of 38 Finnish blanks on new text, root-cause check of 14 Dec 2026). Not found when the dictionary form has
 * no definitions either, so that the word's other ways in (search, compound parts) still follow.
 */
async function tableFormLookup(language: string, word: string, limit: Limit, signal: AbortSignal | undefined, early: EarlyAnswers): Promise<LookupResult> {
  const lemma = early.keys().next().value;
  if (lemma === undefined) return { ok: false, reason: 'not-found' };
  const entry: DictionaryEntry = { word, phonetic: '', lemma, definitions: [{ partOfSpeech: '', text: `form of ${lemma}`, formOf: true, lemma }] };
  const missed = await addLemmaDefinitions(language, entry, limit, signal, early);
  if (missed) return { ok: false, reason: missed };
  return hasMeanings(entry) ? { ok: true, entry } : { ok: false, reason: 'not-found' };
}

async function addLemmaDefinitions(language: string, entry: DictionaryEntry, limit: Limit, signal: AbortSignal | undefined, early: EarlyAnswers = new Map()): Promise<'offline' | 'timeout' | null> {
  const [lemma, ...others] = lemmasToAdd(language, entry);
  if (!lemma) return null;
  // For a reflexive use the page itself is read: it keeps the labels ("reflexive") that the definition endpoint may drop.
  const reflexive = joinedPronouns(language, entry.word)?.reflexive === true;
  const fetchLemma = (form: string) => early.get(form) ?? fetchWiktionary(language, form, { signal, limit });
  // The other dictionary forms are asked for at once too, not after the first has come.
  const otherAnswers = others.map((other) => fetchLemma(other));
  for (const answer of otherAnswers) answer.catch(() => {});
  const answer = await (reflexive ? fetchWiktionary(language, lemma, { signal, limit, headwords: true }) : fetchLemma(lemma));
  if (answer.kind === 'failed') return answer.reason === 'offline' ? 'offline' : 'timeout';
  if (answer.offline) entry.offline = true;
  const lemmaEntry = answer.kind === 'found' ? entryFrom(answer.sections, lemma, commonWords(language), language) : null;
  // None to add: an empty list says that they were asked for, so that the entry is not taken for one that lacks them.
  if (!lemmaEntry) {
    entry.lemmaDefinitions = [];
    entry.lemmasAsked = [lemma];
    return null;
  }
  // A dictionary form that is itself only another word's form: rió, an older spelling, points to rio, which is a form
  // of reír. The entry follows on to reír, so that the panel names it and shows its definitions. Only for a word that
  // is a form itself: a word with meanings of its own that a line merely sends elsewhere is not that word's form.
  // English bad ("see also bade", bid's past tense) became bid, "to issue a command" (held-out check, 14 Dec 2026).
  const further = lemmaEntry.lemma;
  if (entry.lemma !== undefined && further && further !== lemma && further !== entry.word && !lemmaEntry.definitions.some((d) => !d.formOf)) {
    const next = await fetchWiktionary(language, further, { signal, limit });
    if (next.kind !== 'failed' && next.offline) entry.offline = true;
    const nextEntry = next.kind === 'found' ? entryFrom(next.sections, further, commonWords(language), language) : null;
    if (nextEntry?.definitions.some((d) => !d.formOf)) {
      entry.lemma = further;
      entry.lemmaDefinitions = definitionsOf(language, entry, further, nextEntry.definitions);
      entry.lemmasAsked = [further];
      return null;
    }
  }
  entry.lemmaDefinitions = definitionsOf(language, entry, lemma, lemmaEntry.definitions);
  entry.lemmasAsked = [lemma];
  // The other dictionary form its lines name, after the first; when it cannot be fetched now, the entry goes without.
  for (const [i, other] of others.entries()) {
    const more = await otherAnswers[i]!;
    const otherEntry = more.kind === 'found' ? entryFrom(more.sections, other, commonWords(language), language) : null;
    if (more.kind === 'failed') continue;
    if (more.offline) entry.offline = true;
    entry.lemmasAsked.push(other);
    if (otherEntry) entry.lemmaDefinitions.push(...definitionsOf(language, entry, other, otherEntry.definitions).filter((d) => !d.formOf));
  }
  return null;
}


/**
 * A stored entry, with its dictionary form's definitions fetched now if their request failed when it was stored (see
 * lacksLemmaDefinitions), and kept in memory. When they still cannot be fetched (offline, or the dictionary is busy), the
 * entry as stored, not kept in memory, so that the next look tries again.
 */
async function completed(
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

type FormLookup = (signal: AbortSignal) => Promise<LookupResult>;

/**
 * The pages one lookup has read, so that it reads none twice: a vowelled print whose page has no line with its vowels
 * reads the same page again whole (أُحِبُّ on أحب), two requests and their round trips more, one after the other, on a
 * word that already took two (Arabic starter, 18 Dec 2026). Failed reads are not kept.
 */
type PageReads = Map<string, Promise<WiktionaryAnswer>>;

function readOnce(reads: PageReads | undefined, language: string, word: string, options: RequestOptions): Promise<WiktionaryAnswer> {
  if (!reads) return fetchWiktionary(language, word, options);
  const key = `${word}\n${options.headwords === true}`;
  const kept = reads.get(key);
  if (kept) return kept;
  const read = fetchWiktionary(language, word, options);
  reads.set(key, read);
  void read.then((answer) => answer.kind === 'failed' && reads.delete(key), () => reads.delete(key));
  return read;
}

/**
 * One form looked up in a custom dictionary or on Wiktionary, without cache, fallbacks and lemma definitions.
 * `vowelled`: the word as printed with its vowels, read from the page first; `wholePage` keeps every line of it.
 */
function formLookup(
  language: string,
  word: string,
  template: string | null,
  limit: Limit,
  vowelled: string | null = null,
  wholePage = false,
  rules: PrintRules = {},
  reads?: PageReads,
): FormLookup {
  return async (signal) => {
    if (template) {
      const fetched = await limit(() => fetchJson(customUrl(template, language, word), signal));
      if (fetched.kind === 'offline' || fetched.kind === 'timeout') return { ok: false, reason: fetched.kind };
      const entry = fetched.kind === 'data' ? parseCustom(fetched.data, word) : null;
      return entry ? { ok: true, entry } : { ok: false, reason: 'not-found' };
    }
    const answer = await readOnce(reads, language, word, { signal, limit, headwords: vowelled !== null });
    if (answer.kind === 'failed' && answer.reason !== 'unreadable') return { ok: false, reason: answer.reason };
    // A word printed with its vowels keeps only the lines that may be about it (see arabic-vowels.ts).
    const sections = answer.kind !== 'found' ? [] : vowelled && !wholePage ? sectionsForPrint(answer.sections, vowelled, rules) : answer.sections;
    const entry = answer.kind === 'found' ? entryFrom(sections, answer.word, commonWords(language), language) : null;
    if (entry && answer.kind === 'found' && answer.offline) entry.offline = true;
    return entry ? { ok: true, entry: await chineseInCommonReadingOrder(language, withUsualLemma(language, entry)) } : { ok: false, reason: 'not-found' };
  };
}

/** Whether every line of the entry names a form of a verb: a reading the print's other readings go before. */
function onlyVerbForms(entry: DictionaryEntry): boolean {
  return entry.definitions.length > 0 && entry.definitions.every((d) => d.formOf && /^verb$/iu.test(d.partOfSpeech));
}

/** The lookup of a shorter form of an Arabic word, found only when it reads as the word with something joined to it (arabicJoinedReading). */
function joinedReading(language: string, word: string, form: string, template: string | null, limit: Limit): FormLookup {
  const lookup = formLookup(language, form, template, limit);
  return async (signal) => {
    const found = await lookup(signal);
    return found.ok && !arabicJoinedReading(word, form, found.entry) ? { ok: false, reason: 'not-found' } : found;
  };
}

/** A shorter form of a vowelled print looked up by the print's own vowels on it (printOfForm), or as it is. */
function vowelledFormLookup(language: string, form: string, template: string | null, limit: Limit, vowelled: string, present: boolean): FormLookup {
  const print = printOfForm(vowelled, form);
  if (print === null) return formLookup(language, form, template, limit);
  // After the future's سَ a verb is a present, never the past a page heads with (سَأقْرَأ with no last vowel too).
  const future = arabicAfterFuture(vowelled, form);
  return formLookup(language, form, template, limit, print, false, { strictEnd: future, noVerbs: arabicWithMy(vowelled, form), present: present || future });
}

/**
 * Start every lookup at once and return the result of the first one, in the
 * given order, that is not a not-found; the lookups after it are cancelled,
 * and all of them when `signal` aborts.
 */
async function firstSettled(lookups: FormLookup[], signal: AbortSignal | undefined): Promise<LookupResult> {
  const { controller, release } = follow(signal);
  const pending = lookups.map((lookup) => lookup(controller.signal));
  let result: LookupResult = { ok: false, reason: 'not-found' };
  try {
    for (const next of pending) {
      result = await next;
      if (result.ok || result.reason !== 'not-found') break;
    }
  } finally {
    controller.abort();
    release();
  }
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
  const hit = lookup.fresh ? null : current(await cached(language, form, source));
  if (hit && !lacksLemmaDefinitions(hit)) return hit;
  const result = await formLookup(language, form, template, limit)(signal);
  if (!result.ok) return result.reason === 'not-found' ? null : (hit ?? undefined);
  const missed = await addLemmaDefinitions(language, result.entry, limit, signal);
  if (signal.aborted) return undefined;
  if (!missed) putDefinition(language, form, source, result.entry).catch(() => {});
  return result.entry;
}

/**
 * The entries of the two parts of a compound without an entry of its own
 * (krigsakademiet: krig, akademi), or null. The split a dictionary records
 * comes first (recordedSplit: landsvei is land + s + vei, never land + svei);
 * then a split whose two parts the language's table of forms knows, with the parts' dictionary
 * forms (militærledelsen: militær, ledelse); then the splits are tried likeliest
 * first (see compounds.ts) and the first whose two parts both have an entry
 * wins; a part that is itself a compound without an entry (lerretsryggsekk)
 * does not count, so a split needs both. At most 12 forms are looked up, all
 * started at once in the order of the splits, so the limiter runs the likeliest
 * first; the rest are cancelled once a split is found. Each part is cached
 * like a lookup, and the answer is remembered for the session, so asking
 * again costs no request. Undefined when no split was found but a request
 * failed (Wiktionary answers "too many requests" to a burst): worth a retry;
 * also when `signal` aborts, and then nothing is remembered.
 */
async function compoundParts(word: string, lookup: Lookup, signal: AbortSignal | undefined): Promise<DictionaryEntry[] | null | undefined> {
  const key = `${lookup.source}\n${lookup.language}\n${word}`;
  const known = compounds.get(key);
  if (known !== undefined && !lookup.fresh) return known;
  const { controller, release } = follow(signal);
  let failed = false;
  let mostLookups = MAX_PART_LOOKUPS;
  const started = new Map<string, Promise<DictionaryEntry | null>>();
  const start = (form: string): Promise<DictionaryEntry | null> | null => {
    let entry = started.get(form) ?? null;
    if (!entry && started.size < mostLookups) {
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
  const recorded = await untilAborted(recordedSplit(lookup.language, word), signal);
  if (signal?.aborted) return undefined;
  // The word's dictionary form is split, when the table of forms gives one: unnviker is a form of unnvike, unn- +
  // vike, not unn + viker, the plural of vik "bay" (Ane, 17 Dec 2026).
  const whole = dictionaryFormToSplit(lookup.language, word);
  // A split whose parts the language's table of forms knows is looked up next.
  const fromTable = tableSplit(
    lookup.language,
    whole,
    (part) => tableForm(lookup.language, part, true),
    (part) => tableHeadForm(lookup.language, part),
  );
  // A first part that is one of the language's prefixes is asked for as the prefix first (unn-, not unne "grant").
  const firstsOf = (first: string) => (isPrefix(lookup.language, first) ? [`${first}-`, first] : [first]);
  // So is a second part that is one of its endings (-hed "-ness", not hed "hot").
  const headsOf = (heads: string[]) => heads.flatMap((head) => (isSuffix(lookup.language, head) ? [`-${head.toLocaleLowerCase()}`, head] : [head]));
  const guesses = TABLE_SPLITS_ONLY.has(primaryLanguage(lookup.language)) ? [] : compoundSplits(lookup.language, whole);
  // The split before an ending is the last guess, since a second part that is a word says more (valg|frihet "freedom of
  // choice"), but it is so often the right one that its lookups are always made.
  // Every letter before the ending belongs to the word before it (trøstesløs|het, not trøsteslø + s + het).
  const beforeEnding = guesses.find(({ first, heads }) => heads.some((head) => isSuffix(lookup.language, head) && first.length + head.length === whole.length));
  if (beforeEnding) {
    mostLookups += MORE_FOR_AN_ENDING;
    for (const form of [...firstsOf(beforeEnding.first), ...headsOf(beforeEnding.heads)]) void start(form);
  }
  const splits = [
    ...(recorded ? [{ firsts: [recorded.first, recorded.plainFirst], heads: [recorded.head, recorded.plainHead] }] : []),
    ...(fromTable ? [{ firsts: firstsOf(fromTable.first), heads: [fromTable.head] }] : []),
    ...guesses.map(({ first, heads }) => ({
      firsts: firstsOf(first),
      // A dictionary form's head is a dictionary form already: as printed first (vike, not vik "bay").
      heads: whole === word ? heads : [...heads.slice(-1), ...heads.slice(0, -1)],
    })),
  ].map(({ firsts, heads }) => ({ firsts: [...new Set(firsts)].map(start), heads: [...new Set(headsOf(heads))].map(start) }));
  let parts: DictionaryEntry[] | null = null;
  try {
    for (const split of splits) {
      let first: DictionaryEntry | null = null;
      for (const pending of split.firsts) {
        first = await pending;
        if (first) break;
      }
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
    release();
  }
  if (signal?.aborted || (!parts && failed)) return undefined;
  compounds.set(key, parts);
  return parts;
}

/** The promise's answer, or null as soon as `signal` aborts. */
function untilAborted<T>(promise: Promise<T | null>, signal: AbortSignal | undefined): Promise<T | null> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.resolve(null);
  return Promise.race([promise, new Promise<null>((resolve) => signal.addEventListener('abort', () => resolve(null), { once: true }))]);
}

/**
 * The split a dictionary records for the word (compound-list.ts), looked up under the word and under each dictionary
 * form the table of forms gives it (landsveien: landsvei). Null when the language has no list or the list lacks it.
 */
async function recordedSplit(language: string, word: string): Promise<KnownSplit | null> {
  const list = await loadCompoundList(language);
  if (!list) return null;
  const lower = word.toLocaleLowerCase();
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, lower);
  for (const form of [lower, ...(answer?.candidates ?? [])]) {
    const split = knownSplit(list, form);
    if (split) return split;
  }
  return null;
}

/**
 * The form of a word to split into parts: its dictionary form when the table of forms gives one other than the word
 * (unnviker: unnvike), so that the head is read as the word's own kind of word; otherwise the word.
 */
function dictionaryFormToSplit(language: string, word: string): string {
  const table = formTable(language);
  const lower = word.toLocaleLowerCase();
  const answer = table && lookUpForms(table, language, lower);
  const lemma = answer?.candidates[0];
  return answer && lemma && lemma !== answer.self && lemma !== lower && !lemma.includes(' ') ? lemma : word;
}

/** Compounds looked into in this session: their parts, or null when no split had both. The key is source, language and word. */
const compounds = new Map<string, DictionaryEntry[] | null>();

/**
 * The entry of a word's dictionary form found through Wiktionary's search
 * (маленьком: маленький), marked `via: 'search'`; five requests at most.
 * Tried after the word and its other forms and before compound parts: it is
 * cheaper than the up to 12 part lookups and, when it finds something, gives
 * the whole word rather than two parts.
 */
async function searchLookup(language: string, word: string, limit: Limit, signal: AbortSignal | undefined): Promise<LookupResult> {
  const answer = await fetchBySearch(language, word, { signal, limit });
  if (answer.kind === 'failed') return { ok: false, reason: answer.reason === 'unreadable' ? 'not-found' : answer.reason };
  const entry = answer.kind === 'found' ? entryFrom(answer.sections, answer.word, commonWords(language), language) : null;
  return entry ? { ok: true, entry: { ...withUsualLemma(language, entry), via: 'search' } } : { ok: false, reason: 'not-found' };
}

/** Whether a line of the entry is a verb's: its own meaning or a form of one. */
const isVerbLine = (d: Definition) => /^verb$/iu.test(d.partOfSpeech.trim());

/** Whether the entry has meanings of its own as a verb, not only lines naming other words' forms. */
const hasOwnVerbMeanings = (entry: DictionaryEntry) => entry.definitions.some((d) => isVerbLine(d) && !d.formOf);

/**
 * The dictionary form of the verb found for a joined word: the verb itself for an infinitive with meanings of its own,
 * else the infinitive its verb lines name a form of. Null when the entry is not a verb's: a word that only looks like
 * a verb with pronouns is never given a pronoun's or a noun's entry.
 */
function joinedLemma(language: string, entry: DictionaryEntry, infinitive: boolean): string | null {
  if (infinitive && hasOwnVerbMeanings(entry)) return entry.word;
  const named = entry.definitions.find((d) => d.formOf && d.lemma && isVerbLine(d))?.lemma;
  return named && isInfinitive(language, named) ? named : null;
}

/**
 * A Spanish or Italian verb with pronouns joined to its end that Wiktionary has no page for (domínate, sentirsi):
 * the verb is looked up without them, and the entry says what the word is ("imperative of dominar combined with te",
 * see joined-pronouns.ts) and carries the dictionary form's definitions. When the pronoun makes the verb reflexive and
 * the reflexive dictionary form has meanings of its own (sedersi "to sit down", quejarse "to complain"), those are
 * the meaning. Not found when the word does not read as a verb with pronouns, or its verb is not found.
 */
async function joinedLookup(language: string, word: string, limit: Limit, signal: AbortSignal | undefined): Promise<LookupResult> {
  const joined = joinedPronouns(language, word);
  if (!joined) return { ok: false, reason: 'not-found' };
  const found = await firstSettled(joined.verbs.map((verb) => formLookup(language, verb, null, limit)), signal);
  if (!found.ok) return found;
  const lemma = joinedLemma(language, found.entry, joined.form === 'infinitive');
  if (!lemma) return { ok: false, reason: 'not-found' };
  const reflexive = joined.reflexive ? reflexiveOf(language, lemma) : null;
  const own = reflexive && reflexive !== lemma ? await firstSettled([formLookup(language, reflexive, null, limit)], signal) : null;
  const reflexiveEntry = own?.ok && hasOwnVerbMeanings(own.entry) ? own.entry : null;
  const shownLemma = reflexiveEntry ? reflexive! : lemma;
  const entry: DictionaryEntry = {
    word,
    phonetic: '',
    definitions: [{ partOfSpeech: 'Verb', text: joinedLine(joined, shownLemma, reflexiveEntry !== null), formOf: true, lemma: shownLemma }],
    lemma: shownLemma,
    ...((found.entry.offline || reflexiveEntry?.offline) && { offline: true as const }),
  };
  const lemmaDefinitions = reflexiveEntry?.definitions ?? (found.entry.word === lemma ? found.entry.definitions : null);
  if (lemmaDefinitions) entry.lemmaDefinitions = lemmaDefinitionsOfItsKind(entry, lemmaDefinitions);
  return { ok: true, entry };
}

/** Forget the compounds looked into, for tests. */
export function forgetCompounds(): void {
  compounds.clear();
}

/** A limit that also counts each request it lets through. */
function counted(limit: Limit, onRequest: (() => void) | undefined): Limit {
  if (!onRequest) return limit;
  return (task) =>
    limit(() => {
      onRequest();
      return task();
    });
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
    const hit = current(remembers(key) ?? (await cached(language, word, source)));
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

/** The word with the capitals it is printed with (Hà Nội, USA), then with the first one alone (Usa); none when it is printed in lower case. */
function printedNames(language: string, word: string, printed: string | undefined): string[] {
  if (printed === undefined) return likelyNames(language, word);
  const locale = primaryLanguage(language);
  const [first = ''] = [...(printed ?? '')];
  const [initial = '', ...rest] = [...word];
  const capital = initial.toLocaleUpperCase(locale) + rest.join('');
  const spelled = ownCapitals(language, word, printed);
  const names = [...(spelled ? [spelled] : []), ...(first === first.toLocaleLowerCase(locale) ? [] : [capital])];
  return [...new Set(names)].filter((name) => name !== word);
}

/** The longest word that is also asked for as a short form in capitals, when nobody knows how it was printed. */
const SHORT_FORM_LETTERS = 5;

/**
 * The names a saved word may be when nobody knows how it was printed (the Vocabulary list): a capital on each of its
 * pieces (hà nội: Hà Nội), or a short form (usa: USA). Asked for only once the word itself has no entry.
 */
function likelyNames(language: string, word: string): string[] {
  const locale = primaryLanguage(language);
  const pieces = word.replace(/(^|[\s-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase(locale));
  const several = /[\s-]/u.test(word);
  const short = !several && [...word].length > 1 && [...word].length <= SHORT_FORM_LETTERS;
  return [...(several ? [pieces] : []), ...(short ? [word.toLocaleUpperCase(locale)] : [])].filter((name) => name !== word);
}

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
    const hit = current(remembers(key) ?? (await cached(language, word, source)));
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

/** An entry looked up, kept in memory and stored for the next look. */
function keep(key: string, language: string, word: string, source: string, entry: DictionaryEntry): void {
  remember(key, entry);
  putDefinition(language, word, source, entry).catch(() => {});
}

/**
 * A kept entry, unless it has anything from the downloaded dictionary (DictionaryEntry.offline) and Wiktionary may be
 * reachable: then the word is looked up again, and Wiktionary's answer replaces it. Used as it was, the downloaded
 * answer stood in for Wiktionary's for good once online again, without the page's readings and headwords
 * (17 Dec 2026). When Wiktionary still cannot answer, the lookup reads the downloaded dictionary again.
 */
function current(entry: DictionaryEntry | null): DictionaryEntry | null {
  return entry?.offline && isOnline() ? null : entry;
}

/**
 * The entry from the app's own definitions of the word's dictionary form, as the table of forms gives it: the word
 * itself (prestere) or the one it is a form of (presterer).
 */
async function ownDictionaryWord(language: string, word: string): Promise<LookupResult | null> {
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, word);
  const entry = answer ? await glossEntry(language, answer.candidates[0] ?? answer.self) : null;
  return entry ? { ok: true, entry } : null;
}

/** The languages whose compounds are looked for in the app's own definitions by their shorter forms too. */
const COMPOUNDS_IN_OWN_GLOSSES: ReadonlySet<string> = new Set(['da', 'nb', 'nn', 'sv']);
/** The fewest letters of a Danish, Norwegian or Swedish word looked for so: shorter ones are often English (sane, center). */
const SHORTEST_COMPOUND = 8;

/** The word's entry from the app's own definitions (word-glosses.ts), found by itself or its dictionary forms. */
async function ownGlosses(language: string, word: string): Promise<LookupResult | null> {
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, word);
  // Arabic writes other words onto a word (والإخبارية is إخباري), and the tables of forms lack most Danish, Norwegian and
  // Swedish compounds (vælgermøder is vælgermøde "election meeting"), so there its shorter forms are looked for too.
  const compound = COMPOUNDS_IN_OWN_GLOSSES.has(primaryLanguage(language)) && word.length >= SHORTEST_COMPOUND;
  const shorter = compound || primaryLanguage(language) === 'ar' ? fallbackForms(language, word) : [];
  const spelledOtherwise = primaryLanguage(language) === 'hi' ? otherHindiSpellings(word) : [];
  const entry = await glossEntry(language, word, [...(answer ? [...answer.candidates, answer.self] : []), ...shorter, ...spelledOtherwise]);
  return entry ? { ok: true, entry } : null;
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
