/**
 * A word's meaning for the vocabulary panel: the short gloss of a row, from
 * what this device already has or, for a row on screen, looked up in the
 * background a few at a time (every row has its meaning, as in the locked
 * mockup); and the entry's full definition, looked up when the entry opens.
 */
import { isLetterName } from '../../../dictionary/letter-names';
import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { keptDefinition, peekDefinition } from '../../../dictionary/definition-memory';
import { lookupWord } from '../../../dictionary/lookup';
import { withCompoundEntry } from '../../../dictionary/compound-entry';
import { partOfSpeechLabel } from '../../../dictionary/wiktionary';
import type { DictionaryEntry, LookupResult } from '../../../types';
import { pickedSense } from '../../sense-picks';
import { isMeaningBracket } from '../word-panel/senses';
import { defineGroups, flatSenses, type GroupRank } from './define-groups';
import { typeRank, useWordTypes } from '../../../dictionary/word-types';

/** A gloss longer than this is cut at its last comma or space before it. */
const GLOSS_MAX = 32;

/**
 * Parts of speech a row's gloss passes over while the entry has another: "de" is first the name of the letter D on
 * Wiktionary, and "a" the letter A, which is never what a reader met (round finding).
 */
const RARELY_MEANT = new Set(['letter', 'symbol', 'abbreviation', 'initialism', 'acronym']);


function rarelyMeant(definition: MainDefinition): boolean {
  return RARELY_MEANT.has(definition.partOfSpeech.toLowerCase()) || isLetterName(definition.text);
}

/** The definitions a row's gloss is chosen from: its dictionary form's, for an inflected form, else its own. */
function definitionsOf(entry: DictionaryEntry): DictionaryEntry['definitions'] {
  const inflected = entry.lemma !== undefined && entry.lemma !== entry.word;
  return inflected && entry.lemmaDefinitions?.length ? entry.lemmaDefinitions : entry.definitions;
}

/** Those of them that are meanings a reader meets: no letter names, and no "form of" lines. */
function usualDefinitions(entry: DictionaryEntry): DictionaryEntry['definitions'] {
  return definitionsOf(entry).filter((definition) => !rarelyMeant(definition) && !definition.formOf);
}

/** How used a word type of the entry's word is, as the word page orders it (define-groups.ts GroupRank). */
export type TypeRank = GroupRank;

/**
 * The definition a row's gloss and part of speech come from: the one the word page shows first (define-groups.ts), so
 * that the list and the page always say the same. That is the reader's pick (sense-picks.ts), wherever on the entry it
 * is (Ane, 10 Dec: a pick shows everywhere), else HiLight's own definition, the word type text uses most where `rank`
 * knows (bajo: "under"), or the entry's first. A row passes over a rarely meant kind while there is another. Until
 * 25 Dec 2026 the row chose by rules of its own: German wollen was "wool" in the list and "want (to)" on its page.
 */
function mainDefinition(entry: DictionaryEntry, picked: string | null = null, rank?: TypeRank): MainDefinition | undefined {
  const senses = flatSenses(defineGroups(entry, entry.word, undefined, rank)).map(({ sense }) => sense);
  return senses.find((sense) => sense.text === picked) ?? senses.find((sense) => !rarelyMeant(sense)) ?? senses[0] ?? definitionsOf(entry)[0];
}

/** What a row needs of a definition. */
type MainDefinition = Pick<DictionaryEntry['definitions'][number], 'text' | 'partOfSpeech'>;

/**
 * The main definition of the entry (the reader's pick, when given and on it; else the most used word type's, where
 * `rank` knows), cut short: "to do, to make".
 */
export function shortGloss(entry: DictionaryEntry, picked: string | null = null, rank?: TypeRank): string {
  return cutShort(mainDefinition(entry, picked, rank)?.text ?? '');
}

/** The main definition of the entry in full, with its word type, for a card outside HiLight (anki-cards.ts). */
export function fullDefinition(entry: DictionaryEntry, picked: string | null, rank?: TypeRank): MainDefinition | undefined {
  return mainDefinition(entry, picked, rank);
}

/** The English words of a definition worth comparing: lower case, without small words like "of" or "the". */
function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/\p{L}+/gu) ?? []).filter((word) => word.length >= 3 && !SMALL_WORDS.has(word));
}
const SMALL_WORDS = new Set(['the', 'and', 'for', 'with', 'from', 'something', 'someone', 'one', 'that', 'which', 'who', 'not', 'used', 'its', 'his', 'her', 'their']);

/** Two English words share a stem: they are the same, or share a run of five letters (under, underneath; believe, unbelievable). */
function shareStem(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  for (let start = 0; start + STEM_LETTERS <= short.length; start++) if (long.includes(short.slice(start, start + STEM_LETTERS))) return true;
  return false;
}
const STEM_LETTERS = 5;

/**
 * A part's definition that fits the whole word it helps build (story: debajo is de + bajo "under", not bajo "short"):
 * of the part's definitions, the one sharing most English stems with the whole word's definitions ("under" with
 * "underneath"); where none shares one, the part's main definition, cut short as shortGloss cuts it.
 */
export function fittingGloss(part: DictionaryEntry, whole: DictionaryEntry | null): string {
  return cutShort(fittingDefinition(part, whole)?.text ?? '');
}

/** The part's definition that fits the whole word, in full (see fittingGloss): a link to the part opens its page on it. */
export function fittingDefinition(part: DictionaryEntry, whole: DictionaryEntry | null): MainDefinition | undefined {
  const wholeWords = whole ? [...whole.definitions, ...(whole.lemmaDefinitions ?? [])].map((definition) => definition.text) : [];
  const best = closestText(usualDefinitions(part).map((definition) => definition.text), wholeWords.join(' '));
  return best === null ? mainDefinition(part) : usualDefinitions(part).find((definition) => definition.text === best);
}

/**
 * Of `texts`, the one that says most what `hint` says: the same text, else the one sharing most English stems with it
 * (the first of those that share as many); null when none shares one. A link between words names the definition it
 * was drawn with ("under" for bajo in debajo); the linked word's page opens on its definition closest to it.
 */
export function closestText(texts: readonly string[], hint: string): string | null {
  if (texts.includes(hint)) return hint;
  const hintWords = contentWords(hint);
  const shared = (text: string) => contentWords(text).filter((word) => hintWords.some((other) => shareStem(word, other))).length;
  let best: string | null = null;
  let bestShared = 0;
  for (const text of texts) {
    const count = shared(text);
    if (count > bestShared) [best, bestShared] = [text, count];
  }
  return best;
}

/**
 * A definition cut short for a row or a part: up to its first semicolon, at most GLOSS_MAX letters, without the
 * brackets that explain it ("short (of little height)" is "short"). A bracket of one or two words after the first
 * word is kept, as it is part of the meaning: Korean 날아오다 is "to fly (here)", and showed "to fly", which is 날다
 * (Ane, 15 Dec 2026).
 */
export function cutShort(text: string): string {
  const plain = text
    .replace(/\([^)]*\)/g, (bracket, at: number) => (at > 0 && isMeaningBracket(bracket) ? bracket : ''))
    .split(/[;:.]/)[0]!
    .replace(/\s+/g, ' ')
    .replace(/\s+([,)])/g, '$1')
    .trim();
  if (plain.length <= GLOSS_MAX) return plain;
  const cut = plain.slice(0, GLOSS_MAX);
  const at = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(' '));
  return `${cut.slice(0, at > 0 ? at : GLOSS_MAX).replace(/[,\s]+$/, '')}…`;
}

/** The part of speech of the entry's main definition (the reader's pick, when given), when it says something ("verb"); else ''. */
export function partOfSpeech(entry: DictionaryEntry, picked: string | null = null, rank?: TypeRank): string {
  const first = mainDefinition(entry, picked, rank);
  return first ? partOfSpeechLabel(first.partOfSpeech).toLowerCase() : '';
}

/** Background lookups for rows on screen at once: few, so that the dictionary is asked politely and taps go first. */
const ROW_LOOKUPS_AT_ONCE = 2;
/** How long a row stays on screen before its meaning is looked up: rows flicked past are not looked up. */
export const ROW_DWELL_MS = 400;
/** At most this many rows looked up in one visit of the page: a long scroll does not ask the dictionary for thousands. */
const ROW_LOOKUP_BUDGET = 300;

/**
 * How many times a row on screen asks again after the dictionary was too busy or out of reach, and how long it waits
 * first. Such a row stayed without a definition until the list was opened again (simulated readers, 25 Dec 2026).
 */
const ROW_TRIES_AGAIN = 2;
export const ROW_TRY_AGAIN_MS = 8000;

let rowLookupsRunning = 0;
let rowLookupsSpent = 0;
const rowLookupQueue: (() => Promise<void>)[] = [];

function pumpRowLookups(): void {
  while (rowLookupsRunning < ROW_LOOKUPS_AT_ONCE && rowLookupQueue.length > 0) {
    const next = rowLookupQueue.shift()!;
    rowLookupsRunning++;
    void next().finally(() => {
      rowLookupsRunning--;
      pumpRowLookups();
    });
  }
}

/**
 * The row's gloss: from the definitions this device keeps, else looked up in
 * the background once the row (`row`) is on screen. '' until known, or when
 * there is none.
 */
export function useRowGloss(language: string, word: string, row: RefObject<HTMLElement | null>): string {
  // The definition the reader picked shows here too (Ane, 10 Dec: a pick changes the word everywhere).
  const picked = pickedSense(language, word);
  // The word type text uses most, as the word page lists it first (src/dictionary/word-types.ts).
  const types = useWordTypes(language);
  const rank: TypeRank = (owner, kind) => typeRank(types, language, word, owner, kind);
  const [gloss, setGloss] = useState(() => {
    const entry = peekDefinition(language, word);
    return entry ? shortGloss(entry, picked, rank) : '';
  });
  useEffect(() => {
    let stale = false;
    let seen: IntersectionObserver | null = null;
    const controller = new AbortController();
    /** Whether the row is on screen now: a row scrolled past before its turn in the queue is not looked up. */
    let visible = false;
    let queued = false;
    let triesLeft = ROW_TRIES_AGAIN;
    let dwell: ReturnType<typeof setTimeout> | undefined;
    const lookUp = () => {
      if (queued || stale || rowLookupsSpent >= ROW_LOOKUP_BUDGET || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      queued = true;
      rowLookupQueue.push(async () => {
        queued = false;
        // A panel closed meanwhile is inert: its rows are no longer read, whatever the observer last said.
        if (stale || !visible || row.current?.closest('[inert]') || rowLookupsSpent >= ROW_LOOKUP_BUDGET) return;
        rowLookupsSpent++;
        const looked = await lookupWord(language, word, { background: true, signal: controller.signal }).catch(() => null);
        const found = looked && withCompoundEntry(word, looked);
        if (stale || !found) return;
        if (!found.ok && found.reason !== 'not-found') return tryAgainLater();
        seen?.disconnect();
        if (found.ok) setGloss(shortGloss(found.entry, picked, rank));
      });
      pumpRowLookups();
    };
    const tryAgainLater = () => {
      if (triesLeft === 0) return;
      triesLeft--;
      dwell = setTimeout(() => visible && lookUp(), ROW_TRY_AGAIN_MS);
    };
    const entry = peekDefinition(language, word);
    if (entry) setGloss(shortGloss(entry, picked, rank));
    void keptDefinition(language, word).then((found) => {
      if (stale) return;
      if (found) return setGloss(shortGloss(found, picked, rank));
      setGloss('');
      const element = row.current;
      if (!element || typeof IntersectionObserver === 'undefined') return;
      seen = new IntersectionObserver((items) => {
        visible = items.at(-1)?.isIntersecting ?? false;
        clearTimeout(dwell);
        if (visible) dwell = setTimeout(() => visible && !element.closest('[inert]') && lookUp(), ROW_DWELL_MS);
      });
      seen.observe(element);
    });
    return () => {
      stale = true;
      clearTimeout(dwell);
      seen?.disconnect();
      controller.abort();
    };
  }, [language, word, picked, types]);
  return gloss;
}

/** The word's definition, looked up (from the cache when it has it); `attempt` above 0 looks it up online again. Null while it loads. */
export function useLookup(language: string, word: string, attempt: number): LookupResult | null {
  const [result, setResult] = useState<LookupResult | null>(() => {
    const entry = peekDefinition(language, word);
    return entry ? { ok: true, entry } : null;
  });
  useEffect(() => {
    const controller = new AbortController();
    if (attempt > 0) setResult(null);
    void lookupWord(language, word, { fresh: attempt > 0, signal: controller.signal }).then((found) => controller.signal.aborted || setResult(withCompoundEntry(word, found)));
    return () => controller.abort();
  }, [language, word, attempt]);
  return result;
}
