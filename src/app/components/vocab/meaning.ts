/**
 * A word's meaning for the vocabulary panel: the short gloss of a row, from
 * what this device already has or, for a row on screen, looked up in the
 * background a few at a time (every row has its meaning, as in the locked
 * mockup); and the entry's full definition, looked up when the entry opens.
 */
import type { RefObject } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { keptDefinition, peekKeptDefinition, peekLookup, readKeptDefinitions } from '../../../dictionary/cached-lookup';
import { lookupWord } from '../../../dictionary/lookup';
import { withCompoundEntry } from '../../../dictionary/compound-entry';
import type { DictionaryEntry, LookupResult } from '../../../types';
import { definitionsPicked } from '../../picked-definition';
import { isMeaningBracket } from '../../../dictionary/explanation';
import { closestText } from '../../closest-text';
import { definitionOf, firstUsuallyMeant, isRarelyMeant, type WordShown } from '../../shown-definition';
import { defineGroups, flatSenses } from './define-groups';
import { useWordTypes, type WordTypes } from '../../../dictionary/word-types';
import { deviceSaysOffline } from '../../../dictionary/network';
import { useAnswer } from '../../use-answer';

/** A gloss longer than this is cut at its last comma or space before it. */
const GLOSS_MAX = 32;

/**
 * The definitions a row's gloss is chosen from: its dictionary form's, for an inflected form, else its own. A word
 * with a meaning of its own is no form of one with other capitals: goat was "a member of the government of all the
 * talents" (GOAT).
 */
function definitionsOf(entry: DictionaryEntry): DictionaryEntry['definitions'] {
  const otherCapitals = entry.lemma?.toLowerCase() === entry.word.toLowerCase() && entry.definitions.some((definition) => !definition.formOf);
  const inflected = entry.lemma !== undefined && entry.lemma !== entry.word && !otherCapitals;
  return inflected && entry.lemmaDefinitions?.length ? entry.lemmaDefinitions : entry.definitions;
}

/** Those of them that are meanings a reader meets: no letter names, and no "form of" lines. */
function usualDefinitions(entry: DictionaryEntry): DictionaryEntry['definitions'] {
  return definitionsOf(entry).filter((definition) => !isRarelyMeant(definition) && !definition.formOf);
}

/** What a row needs of a definition. */
type MainDefinition = Pick<DictionaryEntry['definitions'][number], 'text' | 'partOfSpeech'>;

/** The entry's usual definition, where nothing is known of the reader's word (a part of another word). */
function usualDefinition(entry: DictionaryEntry): MainDefinition | undefined {
  const senses = flatSenses(defineGroups(entry, entry.word)).map(({ sense }) => sense);
  return senses[firstUsuallyMeant(senses)] ?? definitionsOf(entry)[0];
}

/** The definition of the reader's word that every screen shows (shown-definition.ts), cut short: "to do, to make". */
export function shortGloss(entry: DictionaryEntry, shown: WordShown, types: WordTypes | null): string {
  return cutToRow((definitionOf(entry, shown, types)?.sense ?? definitionsOf(entry)[0])?.text ?? '');
}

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
  return best === null ? usualDefinition(part) : usualDefinitions(part).find((definition) => definition.text === best);
}

/** Other spellings before a definition: "飲む, 呑む: to drink", which showed "飲む, 呑む" as のむ's definition (27 Dec 2026). */
const SPELLINGS_FIRST = /^[^\p{Script=Latin}:]*\p{L}[^\p{Script=Latin}:]*:\s+(?=\S)/u;

/**
 * A word's definition cut short for its row: whole where all its senses fit, else as cutShort cuts it. Spanish letra was
 * read as "letter; handwriting; lyrics" in "la letra era elegante", and was only "letter" in Vocabulary.
 */
export function cutToRow(definition: string): string {
  const text = definition.replace(SPELLINGS_FIRST, '');
  // A colon or a full stop starts an explanation, and a semicolon in a bracket parts no senses.
  if (/[:.]|\([^)]*;/.test(text)) return cutShort(text);
  const senses = [...new Set(text.split(';').map(cutShort))].filter(Boolean).join('; ');
  return senses.length <= GLOSS_MAX && !senses.includes('…') ? senses : cutShort(text);
}

/**
 * A definition cut short for a row or a part: up to its first semicolon, at most GLOSS_MAX letters, without the
 * brackets that explain it ("short (of little height)" is "short"). A bracket of one or two words after the first
 * word is kept, as it is part of the meaning: Korean 날아오다 is "to fly (here)", and showed "to fly", which is 날다
 * (Ane, 15 Dec 2026).
 */
export function cutShort(text: string): string {
  // A definition that is only an explanation stays whole: 頭 in 1頭 is "(counts large animals)".
  if (/^\([^()]*\)$/.test(text.trim())) return text.trim();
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

/** Rows on screen looked up at once: few, so that the dictionary is asked politely and a word pressed is not kept waiting. */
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
 * The row's gloss: from the definitions this device keeps, else looked up
 * once the row (`row`) is on screen. '' until known, or when there is none.
 */
export function useRowGloss(language: string, word: string, row: RefObject<HTMLElement | null>): string {
  // A pick changes the word everywhere at once (Ane, 10 Dec), also in a row already drawn.
  const picked = definitionsPicked(language, word)[0];
  // The word type text uses most, as the word page lists it first (src/dictionary/word-types.ts).
  const types = useWordTypes(language);
  const glossOf = (entry: DictionaryEntry) => shortGloss(entry, { language, word }, types);
  const [gloss, setGloss] = useState('');
  const remembered = gloss ? null : peekKeptDefinition(language, word);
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
      if (queued || stale || rowLookupsSpent >= ROW_LOOKUP_BUDGET || deviceSaysOffline()) return;
      queued = true;
      rowLookupQueue.push(async () => {
        queued = false;
        // A panel closed meanwhile is inert: its rows are no longer read, whatever the observer last said.
        if (stale || !visible || row.current?.closest('[inert]') || rowLookupsSpent >= ROW_LOOKUP_BUDGET) return;
        rowLookupsSpent++;
        // Asked for by the reader, not ahead of need: the words of the page behind the list wait for these (29 Dec 2026).
        const looked = await lookupWord(language, word, { signal: controller.signal }).catch(() => null);
        const found = looked && withCompoundEntry(word, looked);
        if (stale || !found) return;
        if (!found.ok && found.reason !== 'not-found') return tryAgainLater();
        seen?.disconnect();
        if (found.ok) setGloss(glossOf(found.entry));
      });
      pumpRowLookups();
    };
    const tryAgainLater = () => {
      if (triesLeft === 0) return;
      triesLeft--;
      dwell = setTimeout(() => visible && lookUp(), ROW_TRY_AGAIN_MS);
    };
    void keptDefinition(language, word).then((found) => {
      if (stale) return;
      if (found) return setGloss(glossOf(found));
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
  return remembered ? glossOf(remembered) : gloss;
}

/** Whether the definitions this device keeps of `words` have been read, so that a list can come in with them. Null: not yet known which words. */
export function useDefinitionsRead(language: string, words: readonly string[] | null): boolean {
  const read = useAnswer({
    about: [language, words?.join('\n')],
    ask: words && (() => readKeptDefinitions(language, words).then(() => true)),
  });
  return read ?? false;
}

/** The word's definition, looked up (from the cache when it has it); `attempt` above 0 looks it up online again. Null while it loads. */
export function useLookup(language: string, word: string, attempt: number): LookupResult | null {
  const found = useAnswer({
    about: [language, word, attempt],
    ask: (signal) => lookupWord(language, word, { fresh: attempt > 0, signal }).then((result) => withCompoundEntry(word, result)),
  });
  const kept = useMemo<LookupResult | null>(() => {
    const entry = attempt > 0 ? null : peekLookup(language, word);
    return entry && { ok: true, entry };
  }, [language, word, attempt]);
  return found ?? kept;
}
