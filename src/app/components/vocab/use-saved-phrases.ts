/** Vocabulary's saved phrases (VT9): loaded when the panel opens, filtered by level, search and "No translation", in the list's order. */
import { searchFold } from '../../../text/word-key';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { displayLevel, type LevelConfig } from '../../../levels/config';
import type { Level } from '../../../types';
import type { ListOrder } from '../../../vocab/list-view';
import { phraseStore, phrasesVersion, type SavedPhrase } from '../../../phrases/store';
import { lacksDefinition } from '../../../phrases/definition';
import { isSavedPattern } from '../../../phrases/chunks';
import { patternSortText } from '../../../phrases/grammar-patterns';

export interface PhraseListing {
  /** This language's saved phrases, newest first. */
  saved: readonly SavedPhrase[];
  /** Those the filters and the search let through, in the list's order. */
  visible: SavedPhrase[];
  /** How many phrases each level filter would show. */
  levelCounts: ReadonlyMap<Level, number>;
  /** The search, as phrases are matched. */
  query: string;
  /** How many saved phrases the search finds, whatever the filters. */
  found: number;
  /** "No translation" (PD6): the phrases shown under it, or null when it is off. */
  missingOnly: ReadonlySet<string> | null;
  /** Turn "No translation" on or off. */
  showMissing(on: boolean): void;
  /** How many saved phrases have no translation. */
  missingCount: number;
}

interface PhraseFilters {
  open: boolean;
  lang: string;
  search: string;
  filter: 'all' | Level;
  config: LevelConfig;
  order: ListOrder;
}

export function useSavedPhrases({ open, lang, search, filter, config, order }: PhraseFilters): PhraseListing {
  const version = phrasesVersion.value;
  useEffect(() => {
    if (open) void phraseStore.load(lang).then(() => phrasesVersion.value++);
  }, [open, lang]);
  // The phrase's own words by the language's search fold (src/text/word-key.ts), the translation and definition by no language's rules.
  const query = searchFold(search, lang);
  const ownQuery = searchFold(search, 'und');
  const matches = (p: SavedPhrase) =>
    !query ||
    [p.text, p.sentence, p.definition?.head].some((t) => t && searchFold(t, lang).includes(query)) ||
    [p.translation, p.definition?.text, p.note].some((t) => t && searchFold(t, 'und').includes(ownQuery));
  const saved = useMemo(() => phraseStore.list(lang), [lang, version]);
  // The phrases with no translation, and those filled in while this view is on, so that a row just filled stays under the finger.
  const [missingOnly, setMissingOnly] = useState<ReadonlySet<string> | null>(null);
  const missingCount = useMemo(() => saved.filter(lacksDefinition).length, [saved]);
  const listedMissing = (p: SavedPhrase) => !missingOnly || missingOnly.has(p.id) || lacksDefinition(p);
  const visible = useMemo(() => {
    const shown = saved.filter((p) => (filter === 'all' || displayLevel(config, p.level) === filter) && matches(p) && listedMissing(p));
    // Recent: newest first, as the store keeps them; A to Z by the phrase.
    if (order !== 'az') return shown;
    const collator = new Intl.Collator(lang);
    // A grammar pattern is filed under its first fixed word: "〜なければならない" under な (readers, 17 Dec).
    const sortText = (p: SavedPhrase) => (isSavedPattern(p) ? patternSortText(p.text) : p.text);
    return [...shown].sort((a, b) => collator.compare(sortText(a), sortText(b)));
  }, [saved, filter, query, config, missingOnly, order, lang]);
  const levelCounts = useMemo(() => {
    const tally = new Map<Level, number>();
    for (const p of saved) {
      if (!matches(p) || !listedMissing(p)) continue;
      const shown = displayLevel(config, p.level);
      tally.set(shown, (tally.get(shown) ?? 0) + 1);
    }
    return tally;
  }, [saved, query, config, missingOnly]);
  const found = query ? saved.filter(matches).length : 0;
  const showMissing = (on: boolean) => setMissingOnly(on ? new Set(saved.filter(lacksDefinition).map((p) => p.id)) : null);
  return { saved, visible, levelCounts, query, found, missingOnly, showMissing, missingCount };
}
