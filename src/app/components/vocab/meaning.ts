/**
 * A word's meaning for the vocabulary panel: the short gloss of a row, from
 * what this device already has or, for a row on screen, looked up in the
 * background a few at a time (every row has its meaning, as in the locked
 * mockup); and the entry's full definition, looked up when the entry opens.
 */
import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { cachedEntry, peekDefinition, sourceOf } from '../../../dictionary/definition-memory';
import { lookupWord } from '../../../dictionary/lookup';
import { partOfSpeechLabel } from '../../../dictionary/wiktionary';
import type { DictionaryEntry, LookupResult } from '../../../types';

/** A gloss longer than this is cut at its last comma or space before it. */
const GLOSS_MAX = 32;

/**
 * Parts of speech a row's gloss passes over while the entry has another: "de" is first the name of the letter D on
 * Wiktionary, and "a" the letter A, which is never what a reader met (round finding).
 */
const RARELY_MEANT = new Set(['letter', 'symbol', 'abbreviation', 'initialism', 'acronym']);

/** A letter's name filed as a noun: Spanish "de" is "The name of the Latin-script letter D/d." under Noun. */
const LETTER_NAME = /^(?:the )?name of the\b.*\bletter\b/i;

function rarelyMeant(definition: DictionaryEntry['definitions'][number]): boolean {
  return RARELY_MEANT.has(definition.partOfSpeech.toLowerCase()) || LETTER_NAME.test(definition.text.trim());
}

/** The definition a row's gloss and part of speech come from: the entry's first (its dictionary form's, for an inflected form) that is not a rarely meant kind, else its first. */
function mainDefinition(entry: DictionaryEntry): DictionaryEntry['definitions'][number] | undefined {
  const inflected = entry.lemma !== undefined && entry.lemma !== entry.word;
  const definitions = (inflected && entry.lemmaDefinitions) || entry.definitions;
  return definitions.find((definition) => !rarelyMeant(definition)) ?? definitions[0];
}

/** The main definition of the entry, cut short: "to do, to make". */
export function shortGloss(entry: DictionaryEntry): string {
  const first = mainDefinition(entry)?.text ?? '';
  const plain = first.replace(/\([^)]*\)/g, '').split(/[;:.]/)[0]!.replace(/\s+/g, ' ').trim();
  if (plain.length <= GLOSS_MAX) return plain;
  const cut = plain.slice(0, GLOSS_MAX);
  const at = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(' '));
  return `${cut.slice(0, at > 0 ? at : GLOSS_MAX).replace(/[,\s]+$/, '')}…`;
}

/** The part of speech of the entry's main definition, when it says something ("verb"); else ''. */
export function partOfSpeech(entry: DictionaryEntry): string {
  const first = mainDefinition(entry);
  return first ? partOfSpeechLabel(first.partOfSpeech).toLowerCase() : '';
}

/** Background lookups for rows on screen at once: few, so that the dictionary is asked politely and taps go first. */
const ROW_LOOKUPS_AT_ONCE = 2;
/** How long a row stays on screen before its meaning is looked up: rows flicked past are not looked up. */
export const ROW_DWELL_MS = 400;
/** At most this many rows looked up in one visit of the page: a long scroll does not ask the dictionary for thousands. */
const ROW_LOOKUP_BUDGET = 300;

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
  const [gloss, setGloss] = useState(() => {
    const entry = peekDefinition(language, word);
    return entry ? shortGloss(entry) : '';
  });
  useEffect(() => {
    let stale = false;
    let seen: IntersectionObserver | null = null;
    const controller = new AbortController();
    /** Whether the row is on screen now: a row scrolled past before its turn in the queue is not looked up. */
    let visible = false;
    let queued = false;
    let dwell: ReturnType<typeof setTimeout> | undefined;
    const lookUp = () => {
      if (queued || stale || rowLookupsSpent >= ROW_LOOKUP_BUDGET || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      queued = true;
      rowLookupQueue.push(async () => {
        queued = false;
        // A panel closed meanwhile is inert: its rows are no longer read, whatever the observer last said.
        if (stale || !visible || row.current?.closest('[inert]') || rowLookupsSpent >= ROW_LOOKUP_BUDGET) return;
        rowLookupsSpent++;
        const found = await lookupWord(language, word, { background: true, signal: controller.signal }).catch(() => null);
        if (stale || !found) return;
        seen?.disconnect();
        if (found.ok) setGloss(shortGloss(found.entry));
      });
      pumpRowLookups();
    };
    const entry = peekDefinition(language, word);
    if (entry) {
      setGloss(shortGloss(entry));
      return;
    }
    void cachedEntry(language, word, sourceOf(language).source).then((found) => {
      if (stale) return;
      if (found) return setGloss(shortGloss(found));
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
  }, [language, word]);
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
    void lookupWord(language, word, { fresh: attempt > 0, signal: controller.signal }).then((found) => controller.signal.aborted || setResult(found));
    return () => controller.abort();
  }, [language, word, attempt]);
  return result;
}
