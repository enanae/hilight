/**
 * The sentences of a session's cards: found from the pages read, or a warm-up's pages, and kept so that the order of the
 * cards can tell which ones show the same sentence (sentence-order.ts).
 */
import { useRef } from 'preact/hooks';
import { phraseStore } from '../../../phrases/store';
import { phraseIdOf } from '../../../practice/items';
import type { FindSentence } from './card-parts';
import type { CardSources } from './use-session-cards';
import { useProduceSentences, type ProduceSentences } from './use-produce-sentences';

export interface CardSentences {
  /** A new session: forget the last one's sentences, and look in a warm-up's pages up to `section`. */
  startOver(section: number | undefined): void;
  findSentence: FindSentence;
  /** The sentence that chooses the sense a word is asked by: its card's own, which at Produce can print another form of the word. */
  findForSense: FindSentence;
  /** The sentence the item's card shows, as far as it is found; null with none. */
  sentenceOf(item: string): string | null;
  produce: ProduceSentences;
}

export function useCardSentences(lang: string, { sentenceFor, formsFor }: Pick<CardSources, 'sentenceFor' | 'formsFor'>, atProduce: (item: string) => boolean): CardSentences {
  // A warm-up's section: its cards' sentences may come from the pages it is for when the pages read have none (card-sentence.ts).
  const warmUpTo = useRef<number | undefined>(undefined);
  const found = useRef(new Map<string, string>());

  const findSentence: FindSentence = (word, language, signal) => {
    // A card that comes back at an easier step keeps its Produce sentence, which its definition was chosen for.
    const produced = produce.found(word);
    if (produced) return produced;
    const noted = (sentence: string | null) => {
      if (sentence !== null) found.current.set(word, sentence);
      return sentence;
    };
    const search = sentenceFor(word, language, signal, warmUpTo.current);
    return search instanceof Promise ? search.then(noted) : noted(search);
  };
  const produce = useProduceSentences(findSentence, (word, language) => formsFor(word, language, warmUpTo.current));

  const findForSense: FindSentence = (word, language, signal) => (atProduce(word) ? produce.find(word, language, signal) : findSentence(word, language, signal));

  function sentenceOf(item: string): string | null {
    const id = phraseIdOf(item);
    if (id !== null) return phraseStore.get(lang, id)?.sentence ?? null;
    return produce.found(item) ?? found.current.get(item) ?? null;
  }

  function startOver(section: number | undefined): void {
    produce.forget();
    found.current.clear();
    warmUpTo.current = section;
  }

  return { startOver, findSentence, findForSense, sentenceOf, produce };
}
