/**
 * A Sort card's definition: the one that fits the card's sentence, looked up. The card shows it when the reader asks,
 * the line above the next card shows it for the word just answered, and the list at the end for every word, so that all
 * three say the same.
 */
import { useEffect, useState } from 'preact/hooks';
import { withCompoundEntry } from '../../../dictionary/compound-entry';
import { lookupWord } from '../../../dictionary/lookup';
import { hasMeanings } from '../../../dictionary/meanings';
import type { SortItem } from '../../../pile/pile';
import type { DictionaryEntry, LookupResult } from '../../../types';
import { shownForm } from '../../../vocab/shown-forms';
import { entryForCard } from '../../entry-for-card';
import { cardLookup } from '../../sort-lookup';
import { cutToRow } from '../vocab/meaning';
import { NO_DEFINITION } from '../word-panel/LookupFailed';

/** The card's definition, null until it is found; `tries` goes up to ask again after a failure. */
export function useCardDefinition(item: SortItem, lang: string, sentence: string | null, tries = 0): LookupResult | null {
  const [result, setResult] = useState<LookupResult | null>(null);
  const { word, print } = cardLookup(lang, item);
  useEffect(() => {
    let live = true;
    setResult(null);
    void lookupWord(lang, word, print)
      .then(async (found) => {
        const whole = withCompoundEntry(word, found);
        return whole.ok ? { ...whole, entry: namingPrinted(await entryForCard(whole.entry, word, sentence, lang), lang) } : whole;
      })
      .then((found) => live && setResult(found));
    return () => {
      live = false;
    };
  }, [word, lang, sentence, tries]);
  return result;
}

/** The entry with a definition of the form printed in the sentence named by it, as the card is headed by the dictionary form: "apposta: on purpose" under apporre. */
function namingPrinted(entry: DictionaryEntry, lang: string): DictionaryEntry {
  return { ...entry, definitions: entry.definitions.map((sense) => (sense.printed ? { ...sense, text: `${shownForm(lang, sense.printed)}: ${sense.text}` } : sense)) };
}

/** The same definition in a few words, for one line; empty until it is found, or while the dictionary cannot be reached. */
export function useShortDefinition(item: SortItem, lang: string): string {
  const result = useCardDefinition(item, lang, item.sentence);
  if (result === null) return '';
  if (result.ok && hasMeanings(result.entry)) return firstInShort(result.entry);
  return result.ok || result.reason === 'not-found' ? NO_DEFINITION : '';
}

/** What the card shows largest (CardDefinitions): the entry's first definition, or its dictionary form's. */
function firstInShort(entry: DictionaryEntry): string {
  const first = entry.definitions.find((sense) => !sense.formOf) ?? entry.lemmaDefinitions?.[0] ?? entry.definitions[0];
  return cutToRow(first?.text ?? '');
}
