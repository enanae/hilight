import { useEffect, useRef } from 'preact/hooks';
import type { LookupResult } from '../../../types';
import { findChooseCard, type ChooseCard } from '../../choose-card';
import type { FindSentence } from './card-parts';

export interface ChooseCards {
  /** The word's Choose card: found, null when none is fair, or 'looking' while it is being looked for. */
  cardOf(word: string, result: LookupResult | null | undefined): ChooseCard | null | 'looking';
  /** Ends when the session does: for a search made for its cards. */
  signal(): AbortSignal;
  forget(): void;
}

interface Needs {
  /** The reader's own saved words, offered first beside the answer. */
  own: readonly string[];
  bookWordsFor(language: string): Promise<readonly string[]>;
  findSentence: FindSentence;
}

/** The session's Choose cards, each looked for once, when its word first comes to Choose; `redraw` once one is found. */
export function useChooseCards(lang: string, { own, bookWordsFor, findSentence }: Needs, redraw: () => void): ChooseCards {
  // Each word's card once found (null: none is fair, the card goes to Produce), or 'looking'.
  const cards = useRef(new Map<string, ChooseCard | null | 'looking'>());
  const search = useRef(new AbortController());
  useEffect(() => () => search.current.abort(), []);

  function cardOf(word: string, result: LookupResult | null | undefined): ChooseCard | null | 'looking' {
    const known = cards.current.get(word);
    if (known !== undefined) return known;
    cards.current.set(word, 'looking');
    const signal = search.current.signal;
    void findChooseCard(word, lang, { own, bookWords: bookWordsFor, findSentence, entry: result?.ok ? result.entry : null, signal })
      .catch(() => null)
      .then((found) => {
        if (signal.aborted) return;
        cards.current.set(word, found);
        redraw();
      });
    return 'looking';
  }

  function forget(): void {
    search.current.abort();
    search.current = new AbortController();
    cards.current.clear();
  }

  return { cardOf, signal: () => search.current.signal, forget };
}
