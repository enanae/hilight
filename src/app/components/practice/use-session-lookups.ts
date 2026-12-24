import { useRef } from 'preact/hooks';
import { withCompoundEntry } from '../../../dictionary/compound-entry';
import { lookupWord } from '../../../dictionary/lookup';
import type { DictionaryEntry, LookupResult } from '../../../types';
import { shownForm } from '../../../vocab/shown-forms';
import { standsFor } from '../../../vocab/stands-for';
import { entryFittingSentence, entryForSentence, entryWithPick, splitAtWord } from '../../sentence-help';
import { forgetPick, pickedSense, pickSense } from '../../sense-picks';
import { sayInPlace } from '../../state';
import type { DefinitionPicked } from './DefinitionsSheet';

/** How long a card waits for its sentence's translation to choose the sense; after that it uses the dictionary's order. */
const FIT_WAIT_MS = 1500;

/** The sentence a word's card shows, or null. */
type SentenceOf = (word: string) => string | null | Promise<string | null>;

export interface SessionLookups {
  /** What the dictionary gave for the word: null while it is looked up, undefined for a word not in the session. */
  resultOf(word: string): LookupResult | null | undefined;
  /** Every word looked up this session, with what the dictionary gave. */
  all(): readonly (readonly [string, LookupResult | null])[];
  /** Look the word up, unless this session has already; `fresh` asks the dictionary again. */
  look(word: string, options?: { fresh?: boolean; background?: boolean }): void;
  /**
   * Have what a session's first card waits for at hand before it starts: the words' definitions kept on this device (the
   * others' are its wrong choices), and the first one's sentence translated where this device can.
   */
  getReady(words: readonly string[], sentenceOf: SentenceOf): void;
  /** The reader picked the definition the word is practised with. */
  pickDefinition(word: string, text: string, picked: DefinitionPicked): void;
  /** The picks made on cards that kept their answers, used from the next card on. */
  applyHeldPicks(): void;
  forget(): void;
}

/**
 * The definitions a session's cards ask by: each word looked up once a session, with the sense that fits its card's
 * sentence first, or the one the reader picked. `redraw` draws the card again when one arrives or changes.
 */
export function useSessionLookups(lang: string, sentenceOf: SentenceOf, redraw: () => void): SessionLookups {
  const lookups = useRef(new Map<string, LookupResult | null>());
  /** Words whose picked definition waits for their card to move on (pickDefinition). */
  const heldPicks = useRef(new Set<string>());

  function look(word: string, { fresh = false, background = false } = {}): void {
    if (!fresh && lookups.current.has(word)) return;
    // Not the entry kept on this device at once: the card waits for the sense that fits its sentence, so that its
    // right answer does not change under the reader.
    lookups.current.set(word, null);
    redraw();
    void lookupWord(lang, word, { fresh, background })
      // A compound without an entry of its own is practised by its parts' meanings ("country + road").
      .then((result) => withCompoundEntry(word, result))
      // The reader's own pick (from the word panel, or this card's Definitions sheet) goes before the sentence's fit.
      .then(async (result) => (result.ok ? { ...result, entry: entryWithPick(await fittedToCardSentence(word, result.entry), pickedSense(lang, word)) } : result))
      .then((result) => {
        lookups.current.set(word, result);
        redraw();
      });
  }

  function getReady(words: readonly string[], ofCard: SentenceOf): void {
    words.forEach((word, i) => {
      void lookupWord(lang, word, { background: true })
        .then((result) => (i === 0 && result.ok ? fittedToCardSentence(word, result.entry, ofCard) : undefined))
        .catch(() => {});
    });
  }

  /**
   * The entry with the sense that fits the card's sentence first, so that every step asks and checks that sense:
   * Recognise's right answer, Choose, Produce and the definitions shown (的 in its sentence is the particle).
   */
  async function fittedToCardSentence(word: string, entry: DictionaryEntry, ofCard: SentenceOf = sentenceOf): Promise<DictionaryEntry> {
    const sentence = await Promise.resolve(ofCard(word)).catch(() => null);
    if (!sentence) return entry;
    const matches = (key: string) => standsFor(key, word, lang);
    const fitted = entryForSentence(entry, sentence, lang, matches);
    // The card does not wait long for it: the translation goes on in the background, for this word's next card. Until
    // then the sentence's own words choose where they can (我得走 asks 得 as "must", break test 18 Dec 2026).
    const byContext = entryFittingSentence(entry, null, splitAtWord(sentence, lang, matches)?.wordClass);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<DictionaryEntry>((resolve) => (timer = setTimeout(() => resolve(byContext), FIT_WAIT_MS)));
    return Promise.race([fitted, late]).finally(() => clearTimeout(timer));
  }

  /**
   * The reader picked the definition the word is practised with, in the card's Definitions sheet (story PD4): kept as
   * the word panel keeps it, and asked at once where the card only shows it (Produce, Remember). A card with answers to
   * pick from keeps its answers, and the next card of the word asks the pick (heldPicks). Undo puts back the pick and
   * the entry as they were.
   */
  function pickDefinition(word: string, text: string, { answersShown, wordHidden }: DefinitionPicked): void {
    const before = pickedSense(lang, word);
    const entryBefore = lookups.current.get(word);
    pickSense(lang, word, text);
    if (answersShown) heldPicks.current.add(word);
    else usePick(word);
    // Before Produce shows the word, the message must not name it.
    const said = wordHidden ? 'Practice now uses this definition.' : `Practice now uses this definition for ${shownForm(lang, word)}.`;
    sayInPlace('practice-card', word, said, async () => {
      if (before === null) forgetPick(lang, word);
      else pickSense(lang, word, before);
      heldPicks.current.delete(word);
      lookups.current.set(word, entryBefore ?? null);
      redraw();
    });
  }

  /** The word's entry with the reader's pick first, from now on. */
  function usePick(word: string): void {
    const result = lookups.current.get(word);
    if (!result?.ok) return;
    lookups.current.set(word, { ...result, entry: entryWithPick(result.entry, pickedSense(lang, word)) });
    redraw();
  }

  return {
    resultOf: (word) => lookups.current.get(word),
    all: () => [...lookups.current.entries()],
    look,
    getReady,
    pickDefinition,
    applyHeldPicks: () => {
      for (const word of heldPicks.current) usePick(word);
      heldPicks.current.clear();
    },
    forget: () => lookups.current.clear(),
  };
}
