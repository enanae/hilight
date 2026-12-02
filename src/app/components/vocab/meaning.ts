/**
 * A word's meaning for the vocabulary panel: the short gloss of a row, read
 * only from what this device already has (no lookup per row), and the
 * entry's full definition, looked up when the entry opens.
 */
import { useEffect, useState } from 'preact/hooks';
import { cachedEntry, peekDefinition, sourceOf } from '../../../dictionary/definition-memory';
import { lookupWord } from '../../../dictionary/lookup';
import { partOfSpeechLabel } from '../../../dictionary/wiktionary';
import type { DictionaryEntry, LookupResult } from '../../../types';

/** A gloss longer than this is cut at its last comma or space before it. */
const GLOSS_MAX = 32;

/** The first definition of the entry (its dictionary form's, for an inflected form), cut short: "to do, to make". */
export function shortGloss(entry: DictionaryEntry): string {
  const inflected = entry.lemma !== undefined && entry.lemma !== entry.word;
  const first = ((inflected && entry.lemmaDefinitions) || entry.definitions)[0]?.text ?? '';
  const plain = first.replace(/\([^)]*\)/g, '').split(/[;:.]/)[0]!.replace(/\s+/g, ' ').trim();
  if (plain.length <= GLOSS_MAX) return plain;
  const cut = plain.slice(0, GLOSS_MAX);
  const at = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(' '));
  return `${cut.slice(0, at > 0 ? at : GLOSS_MAX).replace(/[,\s]+$/, '')}…`;
}

/** The part of speech of the entry's first definition, when it says something ("verb"); else ''. */
export function partOfSpeech(entry: DictionaryEntry): string {
  const inflected = entry.lemma !== undefined && entry.lemma !== entry.word;
  const first = ((inflected && entry.lemmaDefinitions) || entry.definitions)[0];
  return first ? partOfSpeechLabel(first.partOfSpeech).toLowerCase() : '';
}

/** The row's gloss from the definitions this device keeps; '' until read, or when there is none. */
export function useCachedGloss(language: string, word: string): string {
  const [gloss, setGloss] = useState(() => {
    const entry = peekDefinition(language, word);
    return entry ? shortGloss(entry) : '';
  });
  useEffect(() => {
    let stale = false;
    const entry = peekDefinition(language, word);
    if (entry) return setGloss(shortGloss(entry));
    void cachedEntry(language, word, sourceOf(language).source).then((found) => {
      if (!stale) setGloss(found ? shortGloss(found) : '');
    });
    return () => void (stale = true);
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
