/**
 * The words of a sort looked up before their cards come, so that "Show the definition", and the definition of the word
 * just answered above the next card, are there at once (Ane, 14 Dec 2026: "can we prefetch the definitions for the words
 * we are sorting so we don't have to wait so long for each lookup"). Fetch-ahead on the page looks up the words on
 * screen, and the next words after the word panel's; a sort's words come from the whole book, and each card asked the
 * dictionary only when it was shown or uncovered: every card waited for a round trip or two to Wiktionary.
 *
 * The card shown and the next few are looked up two at a time (look-ahead-queue.ts), under fetch-ahead's rules (the
 * setting, data saver, the connection, the tab), never while a lookup the reader asked for runs, and never twice; a word
 * the reader uncovers while it is on its way joins that lookup (shared-lookups.ts).
 *
 * The translation of a card's sentence is made on the device. The next card's is made once the shown card's is done, so
 * that the card the reader is looking at never waits behind it.
 */
import { effect } from '@preact/signals';
import { lookupWord } from '../dictionary/lookup';
import { isLookupCached } from '../dictionary/cached-lookup';
import { fetchAheadKey, mayLookAhead } from '../dictionary/fetch-ahead-page';
import { foregroundLookups, onForegroundLookups } from '../dictionary/lookup-events';
import { missedLately, rememberMissed } from '../dictionary/missed-words';
import { createLookAhead, type LookAhead } from '../dictionary/look-ahead-queue';
import { onNetworkChange } from '../dictionary/network';
import type { Sort, SortItem } from '../pile/pile';
import { standsFor } from '../vocab/stands-for';
import { sort } from './sort';
import { cardLookup, type CardLookup } from './sort-lookup';
import { splitAtWord, translateAround } from './sentence-help';
import { shownSentence } from './components/sort/SortBar';

/** How many cards ahead of the one shown (that one included) have their words looked up. */
export const CARDS_AHEAD = 5;

/** How many cards, the one shown included, have their sentences translated. */
const SENTENCES_AHEAD = 2;

/** The cards still to answer, the one shown first. */
const cardsLeft = (current: Sort | null): SortItem[] => (current?.step === 'pass' ? current.items.slice(current.at) : []);

/** What the cards of a sort that come next look their words up as, nearest first. */
export function lookupsAhead(current: Sort | null): CardLookup[] {
  return cardsLeft(current).slice(0, CARDS_AHEAD).map((item) => cardLookup(current!.language, item));
}

/** The cards whose sentence is translated. None for the words a tap marked, whose cards show no translation. */
export function sentencesAhead(current: Sort | null): SortItem[] {
  return current?.source === 'tapped' ? [] : cardsLeft(current).slice(0, SENTENCES_AHEAD);
}

/** Start looking a sort's words up ahead, while Sort is open; returns a function that stops it. */
export function startSortAhead(): () => void {
  let language = '';
  let queue: LookAhead | null = null;
  const printOf = new Map<string, CardLookup['print']>();
  const newQueue = () =>
    createLookAhead({
      clock: { now: () => Date.now(), setTimeout: (run, ms) => setTimeout(run, ms), clearTimeout: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>) },
      isCached: async (word) => missedLately(fetchAheadKey(language, word)) || isLookupCached(language, word, printOf.get(word)),
      lookup: async (word) => {
        const result = await lookupWord(language, word, { ...printOf.get(word), background: true });
        if (result.ok) return 'found';
        if (result.reason !== 'not-found') return 'failed';
        rememberMissed(fetchAheadKey(language, word));
        return 'missing';
      },
      mayStart: () => foregroundLookups() === 0 && mayLookAhead(),
    });

  let translating = '';
  const stopEffect = effect(() => {
    const current = sort.value;
    if (current && current.language !== language) {
      queue?.stop();
      language = current.language;
      queue = newQueue();
    }
    const ahead = lookupsAhead(current);
    for (const { word, print } of ahead) printOf.set(word, print);
    queue?.want(ahead.map(({ word }) => word));
    const sentences = sentencesAhead(current);
    const key = sentences.map((item) => item.word).join('\n');
    if (current && key !== translating) {
      translating = key;
      void translateInTurn(sentences, current.language, () => translating === key);
    }
  });
  const check = () => queue?.check();
  const stops = [onForegroundLookups(check), onNetworkChange(check)];
  return () => {
    stopEffect();
    for (const stop of stops) stop();
    queue?.stop();
    translating = '';
  };
}

/** Translate the cards' sentences one after another, as long as they are still the cards ahead. */
async function translateInTurn(items: SortItem[], lang: string, still: () => boolean): Promise<void> {
  for (const item of items) {
    if (!still()) return;
    const sentence = shownSentence(item);
    const around = sentence ? splitAtWord(sentence, lang, (key) => standsFor(key, item.word, lang)) : null;
    if (around) await translateAround(around, lang).catch(() => null);
  }
}
