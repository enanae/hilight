/**
 * The two parts of a compound the dictionary has no page for: krigsakademiet "the war academy" is krig and akademi.
 * compounds.ts says where a word may be split; this file looks the parts up and chooses the split.
 */
import type { DictionaryEntry } from '../types';
import { formTable, lookUpForms, tableForm, tableHeadForm } from '../forms/registry';
import { knownSplit, loadCompoundList, type KnownSplit } from '../forms/compound-list';
import { TABLE_SPLITS_ONLY, compoundSplits, isPrefix, isSuffix, tableSplit } from './compounds';
import { primaryLanguage } from '../text/word-key';
import { type Lookup, entryOf } from './entry-of-form';
import { follow } from './form-lookup';

/** The most forms looked up to find a compound's parts. */
const MAX_PART_LOOKUPS = 12;

/** Lookups more for a word with an ending that makes nouns or adjectives (sårbar|het): the word before it, the ending, and the word spelled like it. */
const MORE_FOR_AN_ENDING = 3;

/** Part lookups open at once. Most of them are misses, each costing two requests, and Wiktionary refuses bursts. */
export const PART_CONCURRENT = 2;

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
export async function compoundParts(word: string, lookup: Lookup, signal: AbortSignal | undefined): Promise<DictionaryEntry[] | null | undefined> {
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

/** The languages that write names with a capital and other words without one, and whose names are often spelled like two words. */
const NAMES_LIKE_TWO_WORDS: ReadonlySet<string> = new Set(['da', 'nb', 'nn', 'sv', 'nl']);
/** The fewest letters of a name read as two words. */
const SHORTEST_NAME_IN_PARTS = 11;

/**
 * Whether a word printed as a name is left whole: Danish Billeskov, a surname, was "beetle + forest", and Swedish
 * Kalkutta a rude word. Longer names are mostly those of organisations, and their parts say what they are (Danish
 * Markedsudvalget "market + committee"). A short one that is an ordinary word too is still read in parts.
 */
export function isWholeName(language: string, name: string): boolean {
  return NAMES_LIKE_TWO_WORDS.has(primaryLanguage(language)) && name.length < SHORTEST_NAME_IN_PARTS && !isOrdinaryWord(language, name);
}

/** Whether the table of forms has the word with other forms: the Norwegian one lists names too, but nearly all without any (lysaker). */
function isOrdinaryWord(language: string, word: string): boolean {
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, word.toLocaleLowerCase());
  if (!table || !answer) return false;
  return table.family(answer.self) > 0 || answer.candidates.some((form) => form !== answer.self);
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

/** Forget the compounds looked into, for tests. */
export function forgetCompounds(): void {
  compounds.clear();
}
