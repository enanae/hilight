/**
 * The definitions of a word's dictionary form, which the panel shows with the word's own: "casas" is a form of "casa",
 * and what it means is on casa's page. lookup.ts finds the word; this file decides which dictionary forms its entry
 * needs (by the entry's own lines and the language's table of forms), fetches them and adds them to the entry.
 */
import type { Definition, DictionaryEntry, LookupResult } from '../types';
import { hasMeanings } from './meanings';
import { byReflexiveRank, isReflexiveSense } from './pronominal';
import { formTable, lookUpForms, tableForm } from '../forms/registry';
import { joinedPronouns } from './joined-pronouns';
import { fallbackForms, fallbackLimit } from './fallback-forms';
import type { Limit } from '../limiter';
import { entryFrom, lemmaDefinitionsOfItsKind } from './wiktionary';
import { commonWords } from '../phrases/grammar-words';
import { primaryLanguage } from '../text/word-key';
import { fetchWiktionary, type WiktionaryAnswer } from './wiktionary-lookup';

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

/**
 * The languages whose participles have a feminine with a page of its own, often a noun's: Italian rotta "course" is
 * the feminine of rotto, whose page says "past participle of rompere". The verb is two steps away from the word.
 */
const FEMININE_PARTICIPLES: ReadonlySet<string> = new Set(['it', 'fr']);
const PAST_PARTICIPLE_OF = /\bpast participle of\b/iu;

/** The verb that one of the word's dictionary forms (their pages) is the participle of, when it has not been asked for yet. */
function verbOfParticiple(language: string, entry: DictionaryEntry, lemmaPages: readonly DictionaryEntry[]): string | undefined {
  if (!FEMININE_PARTICIPLES.has(primaryLanguage(language))) return undefined;
  const asked = new Set([entry.word, ...(entry.lemmasAsked ?? [])]);
  return lemmaPages.flatMap((page) => page.definitions).find((d) => d.formOf && d.lemma && !asked.has(d.lemma) && PAST_PARTICIPLE_OF.test(d.text))?.lemma;
}

/**
 * Adds the senses of the verb a feminine participle belongs to: "la macchina si è rotta" offered only the noun "course"
 * and the adjective "broken", never "to break" (26 Dec 2026). When it cannot be fetched now, the entry goes without.
 */
async function addVerbOfParticiple(language: string, entry: DictionaryEntry, lemmaPages: readonly DictionaryEntry[], limit: Limit, signal: AbortSignal | undefined): Promise<void> {
  const verb = verbOfParticiple(language, entry, lemmaPages);
  if (verb === undefined) return;
  const answer = await fetchWiktionary(language, verb, { signal, limit });
  if (answer.kind !== 'found') return;
  if (answer.offline) entry.offline = true;
  const verbEntry = entryFrom(answer.sections, verb, commonWords(language), language);
  if (!verbEntry) return;
  entry.lemmasAsked?.push(verb);
  const senses = definitionsOf(language, entry, verb, verbEntry.definitions)
    .filter((d) => !d.formOf)
    .map((d) => ({ ...d, ofParticiplesVerb: true as const }));
  entry.lemmaDefinitions?.push(...senses);
}

/** Answers asked for before they were needed: a dictionary form fetched while the word itself is (startLemmaEarly). */
export type EarlyAnswers = Map<string, Promise<WiktionaryAnswer>>;

/**
 * Start fetching the word's dictionary form while the word itself is fetched, when the language's table of forms
 * knows it (lese: lesen, casas: casa). A word and its dictionary form were fetched one after the other, each a round
 * trip of its own, so an inflected word waited twice as long for its definition (thread "Find what made the app
 * slower today", 10 Dec 2026). The answer waits in `early` for addLemmaDefinitions; unused, it costs one request.
 */
export function startLemmaEarly(language: string, word: string, limit: Limit, signal: AbortSignal | undefined, another = false): EarlyAnswers {
  const early: EarlyAnswers = new Map();
  const usual = another ? anotherTableForm(language, word) : (tableForm(language, word) ?? shorterTableForm(language, word));
  if (!usual || usual === word || joinedPronouns(language, word)?.reflexive === true) return early;
  const answer = fetchWiktionary(language, usual, { signal, limit });
  answer.catch(() => {});
  early.set(usual, answer);
  return early;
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
export async function tableFormLookup(language: string, word: string, limit: Limit, signal: AbortSignal | undefined, early: EarlyAnswers): Promise<LookupResult> {
  const lemma = early.keys().next().value;
  if (lemma === undefined) return { ok: false, reason: 'not-found' };
  const entry: DictionaryEntry = { word, phonetic: '', lemma, definitions: [{ partOfSpeech: '', text: `form of ${lemma}`, formOf: true, lemma }] };
  const missed = await addLemmaDefinitions(language, entry, limit, signal, early);
  if (missed) return { ok: false, reason: missed };
  return hasMeanings(entry) ? { ok: true, entry } : { ok: false, reason: 'not-found' };
}

/**
 * Adds the definitions of the entry's dictionary form. Returns why they could not be fetched (the dictionary was
 * unreachable, slow or busy), or null when they were, or when there is none to fetch or the dictionary has none.
 */
export async function addLemmaDefinitions(language: string, entry: DictionaryEntry, limit: Limit, signal: AbortSignal | undefined, early: EarlyAnswers = new Map()): Promise<'offline' | 'timeout' | null> {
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
  const lemmaPages = [lemmaEntry];
  // The other dictionary form its lines name, after the first; when it cannot be fetched now, the entry goes without.
  for (const [i, other] of others.entries()) {
    const more = await otherAnswers[i]!;
    const otherEntry = more.kind === 'found' ? entryFrom(more.sections, other, commonWords(language), language) : null;
    if (more.kind === 'failed') continue;
    if (more.offline) entry.offline = true;
    entry.lemmasAsked.push(other);
    if (!otherEntry) continue;
    lemmaPages.push(otherEntry);
    entry.lemmaDefinitions.push(...definitionsOf(language, entry, other, otherEntry.definitions).filter((d) => !d.formOf));
  }
  await addVerbOfParticiple(language, entry, lemmaPages, limit, signal);
  return null;
}
