/**
 * What each card of a session asks: the step it is shown at, its choices and the right one, from the definitions and
 * sentences the session has found so far.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { LevelConfig } from '../../../levels/config';
import { phraseStore, type SavedPhrase } from '../../../phrases/store';
import { isSavedPattern } from '../../../phrases/chunks';
import { forms } from '../../../phrases/forms';
import { placeRight, shortMeaning, threeChoices, wholeMeaning } from '../../../practice/choices';
import { choosesIn } from '../../../practice/choose';
import type { FormMet } from '../../../practice/form-rotation';
import { practiceGloss } from '../../../practice/phrase-definition';
import { leavesAGap } from '../../../practice/phrase-gap';
import { ALL_STEPS, CHOOSE, PRODUCE, RECOGNISE, REMEMBER, WITHOUT_CHOOSE, stepNow, type Step } from '../../../practice/steps';
import { PHRASE_PRACTICE_KEY, records } from '../../../practice/store';
import { echoesWord, entryClass, ofClass, PHRASE_CLASS } from '../../../practice/word-class';
import { phraseBehind, type BehindChoices, type DefinitionOption } from '../../../practice/wrong-answer';
import type { DictionaryEntry, LookupResult } from '../../../types';
import { shownForm } from '../../../vocab/shown-forms';
import { vocabulary } from '../../../vocab/vocabulary';
import type { ChooseCard } from '../../choose-card';
import { phraseIdOf, phraseItem } from '../../../practice/items';
import { type practisedStarts } from '../../warm-up';
import type { FindSentence } from './card-parts';
import { levelOfItem } from './item-level';
import type { Run } from './run';
import { useCardSentences } from './use-card-sentences';
import { useChooseCards } from './use-choose-cards';
import type { ProduceSentences } from './use-produce-sentences';
import { useRedraw } from './use-redraw';
import { useSessionLookups, type SessionLookups } from './use-session-lookups';
import { useWrongChoices } from './use-wrong-choices';
import { phraseClass, phraseOption, wordOption } from './word-option';

/** A card as shown: its step, and at Recognise and Choose its three choices and the right one. */
export interface CardShown {
  step: Step;
  choices: string[] | null;
  right: string | null;
  /** What stands behind each wrong choice, for the line shown when it is picked. */
  behind?: BehindChoices;
  /** At Choose: the card's sentence and answer, or null while it is looked for. */
  choose?: ChooseCard | null;
  /** At Recognise: its wrong choices are still read from this device, so the card waits for them. */
  waiting?: true;
  /**
   * It may turn out to be Recognise or Remember: too few words are saved to be sure of two wrong choices. Until that is
   * known the card names no step and keeps no room for three answers, so that it never turns into another card.
   */
  undecided?: true;
}

/** Where a card's sentence, the book's words and a word's forms come from: PracticeView's props, set by its tests. */
export interface CardSources {
  sentenceFor: FindSentence;
  bookWordsFor(language: string): Promise<readonly string[]>;
  formsFor(word: string, language: string, warmUpTo?: number): Promise<readonly FormMet[]>;
}

interface Needs extends CardSources {
  lang: string;
  config: LevelConfig;
  starts: ReturnType<typeof practisedStarts>;
  savedWords: readonly string[];
  allPhrases: readonly SavedPhrase[];
  run: Run | null;
}

export interface SessionCards {
  /** Get the session's cards ready: every word looked up, the first one in the foreground. */
  prepare(items: readonly string[], warmUpTo: number | undefined): void;
  /** Before a session starts: what its first card would wait for, of these first items (use-first-card-ahead.ts). */
  getReady(items: readonly string[], warmUpTo: number | undefined): void;
  cardOf(item: string): CardShown;
  /** Look for the words to pick from on the cards to come, so that none waits for them when it is shown. */
  lookAhead(items: readonly string[]): void;
  /** The steps the item climbs. */
  pathOf(item: string): readonly Step[];
  /** A printed word's dictionary form in this language, as far as this device knows it: tells a phrase's examples. */
  formOfHere(word: string): ReturnType<typeof forms.formOf>;
  /** A card's sentence: from the pages read, or a warm-up's pages, never from further on (Ane, 10 Dec). */
  findSentence: FindSentence;
  /** The sentence the item's card shows, as far as it is found; null with none. */
  sentenceOf(item: string): string | null;
  produce: ProduceSentences;
  lookups: SessionLookups;
}

/** Whether the word's meaning a card would ask by, short or whole, is only the word itself (as printed or saved). */
function echoesItself(lang: string, target: string, entry: DictionaryEntry): boolean {
  const meanings = [shortMeaning(entry, lang), wholeMeaning(entry, lang)].filter((m): m is string => m !== null);
  return meanings.some((meaning) => echoesWord(meaning, target) || echoesWord(meaning, shownForm(lang, target)));
}

/** How long a session's first cards wait for the other words' definitions, as wrong choices, ms. */
const ROUND_WAIT_MS = 2000;

/** With this many saved words, two wrong choices of the word's own kind are as good as sure to be found. */
const ENOUGH_FOR_CHOICES = 20;

export function useSessionCards({ lang, config, starts, savedWords, allPhrases, run, sentenceFor, bookWordsFor, formsFor }: Needs): SessionCards {
  const redraw = useRedraw();
  const sentences = useCardSentences(lang, { sentenceFor, formsFor }, (item) => stepOf(item) === PRODUCE);
  const { findSentence, sentenceOf, produce } = sentences;
  const chooseCards = useChooseCards(lang, { own: savedWords, bookWordsFor, findSentence }, redraw);
  const lookups = useSessionLookups(lang, (word) => sentences.findForSense(word, lang, chooseCards.signal()), redraw);
  const wrongChoices = useWrongChoices(lang, bookWordsFor, redraw);
  /** Whether the session began a moment ago, so that the definitions of its other words may still come. */
  const [justBegun, setJustBegun] = useState(false);
  useEffect(() => {
    if (!justBegun) return;
    const timer = setTimeout(() => setJustBegun(false), ROUND_WAIT_MS);
    return () => clearTimeout(timer);
  }, [justBegun]);
  /** Cards shown without choices, for want of them, by their place in the session: they stay so when more definitions come. */
  const shownWithout = useRef(new Set<string>());

  // Every word of the session is looked up when it starts, the first one in the foreground; the meanings of
  // other saved words already kept on this device are read too, as wrong choices at Recognise.
  function prepare(items: readonly string[], section: number | undefined): void {
    lookups.forget();
    chooseCards.forget();
    sentences.startOver(section);
    shownWithout.current.clear();
    setJustBegun(true);
    const words = items.filter((item) => phraseIdOf(item) === null);
    words.forEach((word, i) => lookups.look(word, { background: i > 0 }));
    wrongChoices.read(words, savedWords);
  }

  function getReady(items: readonly string[], section: number | undefined): void {
    const words = items.filter((item) => phraseIdOf(item) === null);
    lookups.getReady(words, (word) => sentenceFor(word, lang, new AbortController().signal, section));
  }

  const formOfHere = (word: string) => forms.formOf(lang, word);

  /** The saved phrase an item stands for; null for a word's. */
  function phraseOf(target: string): SavedPhrase | null {
    const id = phraseIdOf(target);
    return id === null ? null : (phraseStore.get(lang, id) ?? null);
  }

  const phraseOptions = (row: SavedPhrase) => phraseOption(row, formOfHere);

  /** The meanings of the round's cards other than `own`, with their classes: wrong choices only when nothing else is left (FS11). */
  function roundOptionsBesides(own: string): DefinitionOption[] {
    const fromWords = lookups.all().flatMap(([word, result]) => (word !== own && result?.ok ? wordOption(lang, word, result.entry) : []));
    const fromPhrases = [...(run?.levels.keys() ?? [])].flatMap((target) => {
      const row = phraseOf(target);
      return row && target !== own ? phraseOptions(row) : [];
    });
    return [...fromWords, ...fromPhrases];
  }

  const roundMeaningsBesides = (own: string) => new Set(roundOptionsBesides(own).map((o) => o.text));

  /**
   * The definitions that may be offered beside an item's own: other saved words' and the phrases', the round's own last.
   * recogniseCard takes only those of the item's own kind (a noun's beside a noun, a phrase's beside a phrase, a grammar
   * pattern's beside a pattern), none nearly the same as the answer, and none naming a letter or a symbol (Ane, 10 Dec).
   */
  function optionsBesides(own: string): DefinitionOption[] {
    const fromPhrases = allPhrases.filter((p) => phraseItem(p.id) !== own).flatMap(phraseOptions);
    return [...wrongChoices.options(), ...fromPhrases, ...roundOptionsBesides(own)];
  }

  /** The three phrases offered for a gap phrase's gap: its own and two other saved phrases, or null with too few. */
  function gapChoices(id: string, target: string): Pick<CardShown, 'choices' | 'right' | 'behind'> | null {
    const row = phraseStore.get(lang, id);
    if (!row || !leavesAGap(row)) return null;
    // Not a grammar pattern's name: "ir a + infinitive" or "要……了" beside set phrases is no phrase that fills a gap.
    const others = allPhrases.filter((p) => p.id !== id && !isSavedPattern(p));
    const choices = threeChoices(row.text, others.map((p) => p.text), target, new Set(), shownBefore(target));
    return choices && { choices, right: row.text, behind: new Map(others.map((p) => [p.text, phraseBehind(p.text, practiceGloss(p, formOfHere), PHRASE_CLASS)])) };
  }

  /** How often the card was shown earlier in the session: a card that comes back shuffles its choices (FS11). */
  const shownBefore = (target: string) => run?.session.log.filter((entry) => entry.item === target).length ?? 0;

  /** The step an item is practised at now (steps.ts), before what the card can show is taken into account. */
  function stepOf(target: string): Step {
    const id = phraseIdOf(target);
    const level = levelOfItem(lang, config, target);
    const start = starts.get(level);
    const first = start === undefined || start === 'off' ? RECOGNISE : start;
    if (id !== null) return stepNow(records(lang, PHRASE_PRACTICE_KEY)[id], level, first);
    return stepNow(records(lang)[vocabulary.levelWord(lang, target)], level, first);
  }

  /**
   * The steps an item climbs: a phrase, and a word in a language Choose can't serve yet, go from Remember straight to
   * Produce (stories CH3, CH4).
   */
  function pathOf(target: string): readonly Step[] {
    return phraseIdOf(target) === null && choosesIn(lang) ? ALL_STEPS : WITHOUT_CHOOSE;
  }

  /** Whether more wrong choices may be found in a moment: read from this device, or among the session's words being looked up. */
  const moreMayCome = (): boolean => wrongChoices.reading() || (justBegun && lookups.all().some(([, result]) => result === null));

  /** A word's card at Recognise before its choices are found. */
  const recogniseToCome = (): CardShown => ({ step: RECOGNISE, choices: null, right: null, ...(savedWords.length < ENOUGH_FOR_CHOICES && { undecided: true }) });

  /** A Recognise card with its three meanings, or what stands in for it while there are too few. */
  function recogniseCard(target: string, meaning: string | null, result: LookupResult | null | undefined): CardShown {
    const id = phraseIdOf(target);
    const row = phraseOf(target);
    const wanted = row ? phraseClass(row) : result?.ok ? entryClass(result.entry) : null;
    // Every sense of the word, not only the one shown: a wrong option must mean none of them.
    const senses = result?.ok ? [...result.entry.definitions, ...(result.entry.lemmaDefinitions ?? [])].filter((d) => !d.formOf).map((d) => d.text) : [];
    const showing = `${target}#${shownBefore(target)}`;
    /** The card with its choices from `options`, those of the item's own kind; null with too few. */
    const cardFrom = (options: readonly DefinitionOption[]): CardShown | null => {
      if (!meaning || shownWithout.current.has(showing)) return null;
      const choices = threeChoices(meaning, ofClass(wanted, options, [meaning, ...senses]), target, roundMeaningsBesides(target), shownBefore(target));
      return choices && { step: RECOGNISE, choices, right: meaning, behind: new Map(options.filter((o) => o.wordClass === wanted).map((o) => [o.text, o.behind])) };
    };
    // The reader's own words and phrases first; the language's listed phrases only where those are too few.
    const own = optionsBesides(target);
    const card = cardFrom(own) ?? cardFrom([...own, ...wrongChoices.listed()]);
    if (card) return card;
    // Too few wrong choices of its kind so far, while more may come: the card waits for them.
    if (meaning && moreMayCome()) return { ...recogniseToCome(), waiting: true };
    // A phrase with no definition is practised from its sentence's gap (PD7): at Recognise, one step easier than
    // recalling it, the gap comes with three of the reader's phrases to pick from (R21 D, priya-7).
    const gap = id !== null ? gapChoices(id, target) : null;
    if (!gap && (meaning || row) && run?.session.queue[0] === target) shownWithout.current.add(showing);
    return gap ? { step: RECOGNISE, ...gap } : { step: REMEMBER, choices: null, right: null };
  }

  /**
   * The card's step and choices as shown: Recognise needs three meanings; Choose a meaning and a fair Choose card
   * (while one is looked for, the card waits; without one it is Produce); Produce a meaning; else Remember.
   */
  function cardOf(target: string): CardShown {
    let step = stepOf(target);
    const id = phraseIdOf(target);
    const result = id === null ? lookups.resultOf(target) : undefined;
    const meaning = id !== null ? practiceGloss(phraseStore.get(lang, id), formOfHere) : result?.ok ? shortMeaning(result.entry, lang) : null;
    // Still looking up.
    if (id === null && result === null) return step === RECOGNISE ? recogniseToCome() : { step, choices: null, right: null };
    // A word whose definition is only itself ("for": "for") is not asked by that definition: Remember shows its senses.
    if (id === null && result?.ok && echoesItself(lang, target, result.entry)) return { step: REMEMBER, choices: null, right: null };
    if (step === RECOGNISE) return recogniseCard(target, meaning, result);
    if (step === CHOOSE) {
      const found = id === null && meaning && pathOf(target).includes(CHOOSE) ? chooseCards.cardOf(target, result) : null;
      if (found === 'looking') return { step, choices: null, right: null, choose: null };
      if (found) {
        const others = found.others.map((other) => other.word);
        return { step, choices: placeRight(found.answer, others, target, shownBefore(target)), right: found.answer, choose: found, behind: new Map(found.others.map((other) => [other.word, other])) };
      }
      step = PRODUCE;
    }
    if (step === PRODUCE && !meaning && !(result?.ok ?? false)) return { step: REMEMBER, choices: null, right: null };
    return { step, choices: null, right: null };
  }

  function lookAhead(items: readonly string[]): void {
    for (const item of items) if (stepOf(item) === CHOOSE) cardOf(item);
  }

  return { prepare, getReady, cardOf, lookAhead, pathOf, formOfHere, findSentence, sentenceOf, produce, lookups };
}
