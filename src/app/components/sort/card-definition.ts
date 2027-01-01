/**
 * A Sort card's definition: the one that fits the card's sentence, looked up. The card shows it when the reader asks,
 * the line above the next card shows it for the word just answered, "Set levels" shows it beside the word, and the list at
 * the end for every word, so that they all say the same.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { withCompoundEntry } from '../../../dictionary/compound-entry';
import { lookupWord } from '../../../dictionary/lookup';
import { hasMeanings } from '../../../dictionary/meanings';
import type { SortItem } from '../../../pile/pile';
import { withoutExpression } from '../../../practice/choices';
import type { Definition, DictionaryEntry, LookupResult } from '../../../types';
import { shownForm } from '../../../vocab/shown-forms';
import { entryForCard } from '../../entry-for-card';
import { cardLookup } from '../../sort-lookup';
import { cutToRow } from '../vocab/meaning';
import { NO_DEFINITION } from '../word-panel/LookupFailed';

/** The card's definition, null until it is found; `tries` goes up to ask again after a failure. */
export function useCardDefinition(item: SortItem, lang: string, sentence: string | null, tries = 0): LookupResult | null {
  const result = useFittingEntry(item, lang, sentence, tries);
  return useMemo(() => (result?.ok ? { ...result, entry: namingPrinted(result.entry, lang) } : result), [result, lang]);
}

/** The same definition in a few words, for one line; empty until it is found, or while the dictionary cannot be reached. */
export function useShortDefinition(item: SortItem, lang: string): string {
  const result = useFittingEntry(item, lang, item.sentence);
  if (result === null) return '';
  if (result.ok && hasMeanings(result.entry)) return firstInShort(result.entry, lang);
  return result.ok || result.reason === 'not-found' ? NO_DEFINITION : '';
}

/** What the cards of this sort found, so that a word shown again (above the next card, in the list at the end) has its definition from the first picture. */
const found = new Map<string, LookupResult>();
/** Several sorts' words; the oldest go first. */
const MOST_FOUND = 200;

function keep(key: string, result: LookupResult): void {
  if (!result.ok) return;
  found.set(key, result);
  if (found.size > MOST_FOUND) found.delete(found.keys().next().value!);
}

/** The word's entry with the definition that fits the sentence first; null until it is found. */
function useFittingEntry(item: SortItem, lang: string, sentence: string | null, tries = 0): LookupResult | null {
  const { word, print } = cardLookup(lang, item);
  const key = [lang, word, sentence].join('\n');
  const [result, setResult] = useState(() => found.get(key) ?? null);
  // With another sentence of the same word, the definition stays until the one that fits that sentence is found.
  useEffect(() => setResult(found.get(key) ?? null), [word, lang, tries]);
  useEffect(() => {
    let live = true;
    void lookupWord(lang, word, print)
      .then(async (answer) => {
        const whole = withCompoundEntry(word, answer);
        return whole.ok ? { ...whole, entry: await entryForCard(whole.entry, word, sentence, lang) } : whole;
      })
      .then((fitting) => {
        keep(key, fitting);
        if (live) setResult(fitting);
      });
    return () => {
      live = false;
    };
  }, [word, lang, sentence, tries]);
  return result;
}

/** The entry with its first definition named by the printed word, where it is that word's own. */
function namingPrinted(entry: DictionaryEntry, lang: string): DictionaryEntry {
  return { ...entry, definitions: entry.definitions.map((sense, at) => (at === 0 ? { ...sense, text: afterItsForm(sense, sense.text, lang) } : sense)) };
}

/**
 * What the card shows largest (CardDefinitions): the entry's first definition, or its dictionary form's. The name of
 * an expression is put back after the cut, which ends at a colon ("por: por qué", simulated readers, 28 Dec 2026).
 */
function firstInShort(entry: DictionaryEntry, lang: string): string {
  const first = entry.definitions.find((sense) => !sense.formOf) ?? entry.lemmaDefinitions?.[0] ?? entry.definitions[0];
  if (!first) return '';
  const inShort = cutToRow(withoutExpression(first));
  return first.expression ? `${first.expression}: ${inShort}` : afterItsForm(first, inShort, lang);
}

/**
 * The text after the form it defines, where the sentence prints another form than the card is headed by: "apposta: on
 * purpose" under apporre. Cut short before it is named, as the cut ends at a colon ("ir: va", simulated readers, 28 Dec 2026).
 */
function afterItsForm(sense: Definition, text: string, lang: string): string {
  return sense.printed ? `${shownForm(lang, sense.printed)}: ${text}` : text;
}
