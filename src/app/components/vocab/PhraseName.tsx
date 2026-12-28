/**
 * A saved phrase's name in Vocabulary (the list and its page): the phrase in its level's mark, or, for a grammar
 * pattern, its own words in the mark with the place for the reader's word drawn as the panel's card draws a gap:
 * "volver a [do]", "[…]なければならない" (pattern leftovers round, 17 Dec 2026).
 */
import type { JSX } from 'preact';
import { patternNameParts } from '../../../phrases/grammar-patterns';
import { isSavedPattern } from '../../../phrases/chunks';
import type { SavedPhrase } from '../../../phrases/store';
import type { Level } from '../../../types';
import { LevelMark } from '../LevelMark';

export function PhraseName({ row, class: className, lang }: { row: Pick<SavedPhrase, 'text' | 'words' | 'level'>; class?: string; lang?: string }): JSX.Element {
  if (!isSavedPattern(row)) {
    return (
      <LevelMark level={row.level} class={className} lang={lang}>
        {row.text}
      </LevelMark>
    );
  }
  return (
    <span class={className ? `pattern-name ${className}` : 'pattern-name'} lang={lang} aria-label={row.text}>
      <PatternWords name={row.text} level={row.level} />
    </span>
  );
}

/** A grammar pattern's name as its words, in the mark of `level` when one is given, and the places for the reader's words. */
export function PatternWords({ name, level }: { name: string; level?: Level }): JSX.Element {
  return (
    <>
      {patternNameParts(name).map((part, i) =>
        'slot' in part ? (
          <span key={i} class="pattern-card-gap pattern-name-slot" aria-hidden="true" lang="en">
            {part.slot}
          </span>
        ) : level === undefined ? (
          ` ${part.text} `
        ) : (
          <LevelMark key={i} level={level}>
            {part.text}
          </LevelMark>
        ),
      )}
    </>
  );
}
