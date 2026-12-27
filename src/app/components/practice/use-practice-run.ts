/**
 * The practice session under way: started, answered card by card, gone back on with Previous, and kept when it is left
 * halfway. Only the first answer in a session moves its item's step, its box and its level (schedule.ts, steps.ts).
 */
import { useEffect, useState } from 'preact/hooks';
import type { LevelConfig } from '../../../levels/config';
import { phraseStore } from '../../../phrases/store';
import { withFormAnswer } from '../../../practice/form-rotation';
import { forgetPaused, keepPaused, pausedRun, type PausedRun } from '../../../practice/paused';
import { CARDS_REMEMBERED, withAnotherSentenceNext, type CardLeft, type SentenceOfItem } from '../../../practice/sentence-order';
import { roundOf } from '../../../practice/new-words';
import { answerAtStep, answerCard, counts, readyForKnown, skipCard, startSession, type Session } from '../../../practice/schedule';
import { practiceMovesLevels, sizeCells, sizeCount, type PracticeSize } from '../../../practice/settings';
import { PRODUCE, levelAfterAnswer, stepAfter, type Step } from '../../../practice/steps';
import { PHRASE_PRACTICE_KEY, prune, records, restoreRecord, saveRecord } from '../../../practice/store';
import { practiceAnswered, practiceRoundDone } from '../../sound-feedback';
import type { Level } from '../../../types';
import { shownForm } from '../../../vocab/shown-forms';
import { vocabulary } from '../../../vocab/vocabulary';
import { isActionKey, keyOf } from '../../action-keys';
import { useKeyDown } from '../../use-key-down';
import { phraseIdOf, readinessOf, type PagesAhead, type practisedStarts } from '../../warm-up';
import { levelOfItem, storeLevel } from './item-level';
import { firstAnswer, fromPaused, toPaused, type Run, type Undo } from './run';
import type { Source } from './StartChoice';
import type { GivenAnswer } from './StepCard';
import { useRedraw } from './use-redraw';
import type { SessionCards } from './use-session-cards';

interface Needs {
  lang: string;
  config: LevelConfig;
  starts: ReturnType<typeof practisedStarts>;
  ahead: PagesAhead | null;
  now: () => number;
  savedWords: readonly string[];
  /** How many of the items are due: what "All due" takes. */
  dueCountOf(items: readonly string[]): number;
  run: Run | null;
  setRun(run: Run | null): void;
  /** Whether the session starts by itself, so that one left halfway is not offered. */
  startsAtOnce: boolean;
  cards: SessionCards;
}

/** What to start: the source's items, in the order they are taken, and how many. */
export interface NewSession {
  source: Source;
  size: PracticeSize | number;
  from: 'book' | 'menu';
  items: readonly string[];
}

/**
 * What a session of `size` takes of the items, of which the first `due` are due and the rest new: "All due" the due ones,
 * never those not practised yet (R22 lucia-1), and a number that many, with places kept for the new ones.
 */
function itemsTaken(items: readonly string[], size: PracticeSize | number, due: number): string[] {
  if (size === 'all') return items.slice(0, sizeCells(items.length, size, due).count);
  const round = roundOf(items.slice(0, due), items.slice(due), sizeCount(size, items.length));
  return [...round.due, ...round.fresh];
}

/** The session with a card next that shows another sentence than the cards just left, the last one first. */
function partedBySentence(session: Session, left: readonly CardLeft[], sentenceOf: SentenceOfItem): Session {
  return { ...session, queue: withAnotherSentenceNext(session.queue, left, sentenceOf) };
}

/** The card shown and those before it, the last one first: Previous knows them. */
function cardsLeft(shown: string, undos: readonly Undo[], sentenceOf: SentenceOfItem): CardLeft[] {
  const before = undos.slice(-(CARDS_REMEMBERED - 1)).reverse().flatMap((undo) => undo.run.session.queue.slice(0, 1));
  return [shown, ...before].map((item) => ({ item, sentence: sentenceOf(item) }));
}

/** The word or phrase of the card Previous goes back to, as the reader sees it; null on the first card. */
function previousName(lang: string, undos: readonly Undo[]): string | null {
  const before = undos.at(-1)?.run.session.queue[0];
  if (before === undefined) return null;
  const id = phraseIdOf(before);
  return id !== null ? (phraseStore.get(lang, id)?.text ?? null) : shownForm(lang, before);
}

export function usePracticeRun({ lang, config, starts, ahead, now, savedWords, dueCountOf, run, setRun, startsAtOnce, cards }: Needs) {
  // A session left halfway in this language, offered on the start screen (R16 P1); not when a warm-up was asked for.
  const [paused, setPaused] = useState<PausedRun | null>(() => (startsAtOnce ? null : pausedRun(lang, now())));
  // What Previous takes back, the last answer or skip first.
  const [undos, setUndos] = useState<readonly Undo[]>([]);
  // The answer of the card Previous went back to, shown on it until it is answered again (Ane, 10 Dec).
  const [given, setGiven] = useState<GivenAnswer | null>(null);
  const redraw = useRedraw(); // After each stored answer: the records change in place.
  const item = run?.session.queue[0];

  // Each answer keeps the session, so that closing practice or the page leaves it to go on with; its end forgets it.
  useEffect(() => {
    if (!run) return;
    if (run.session.queue.length === 0) return forgetPaused(lang);
    if (run.session.log.length === 0) return;
    keepPaused(lang, toPaused(run, now()));
  }, [run]);

  const sectionOf = (source: Source): number | undefined => (source === 'ahead' && ahead ? ahead.sectionIndex : undefined);

  /** Start a session: as many of the items as the size chosen (5, 12, 20 or all of them) takes (R21 D), the warm-up too. */
  function start({ source, size, from, items }: NewSession): void {
    // A new session takes the place of one left halfway.
    forgetPaused(lang);
    setPaused(null);
    if (savedWords.length > 0) prune(lang, new Set(savedWords));
    const phrases = phraseStore.list(lang);
    if (phrases.length > 0) prune(lang, new Set(phrases.map((p) => p.id)), PHRASE_PRACTICE_KEY);
    setUndos([]);
    const taken = itemsTaken(items, size, source === 'any' ? dueCountOf(items) : items.length);
    const session = startSession(taken, taken.length);
    const levels = new Map(session.queue.map((one) => [one, levelOfItem(lang, config, one)]));
    setRun({ session, source, from, levels, shownSteps: [], firstSteps: new Map(), firstPasses: new Map(), before: ahead ? readinessOf(ahead, config, now()) : null, moved: new Map() });
    cards.prepare(session.queue, sectionOf(source));
  }

  /** Go on with the session left halfway, from its next card; items no longer saved are left out. */
  function resume(kept: PausedRun): void {
    const stillSaved = (one: string) => {
      const id = phraseIdOf(one);
      return id !== null ? phraseStore.get(lang, id) !== undefined : vocabulary.level(lang, vocabulary.levelWord(lang, one)) !== 0 || savedWords.includes(one);
    };
    const session = { ...kept.session, queue: kept.session.queue.filter(stillSaved) };
    setPaused(null);
    setUndos([]);
    const goesOn = fromPaused({ ...kept, session });
    setRun(goesOn);
    cards.prepare(session.queue, sectionOf(goesOn.source));
  }

  /** The card shown was answered at `shownStep`: `picked`, the choice taken where it had choices. */
  function grade(shownStep: Step, correct: boolean, picked?: string): void {
    if (!run || item === undefined) return;
    const { session } = run;
    // Read before the answer moves the item to another step, whose card may show another sentence.
    const left = cardsLeft(item, undos, cards.sentenceOf);
    const counted = counts(session) ? storeFirstAnswer(item, shownStep, correct) : null;
    practiceAnswered(correct);
    const after: Run = {
      ...run,
      session: partedBySentence(answerCard(session, correct), left, cards.sentenceOf),
      shownSteps: [...run.shownSteps, shownStep],
      ...(counted && firstAnswer(run, item, shownStep, counted.record?.before)),
      moved: counted?.moved ? new Map(run.moved).set(item, counted.moved.to) : run.moved,
    };
    moveOn(after, { run, record: counted?.record ?? null, given: { knew: correct, ...(picked !== undefined && { picked }) }, ...(counted?.moved && { level: counted.moved.from }) });
  }

  /** An item's first answer in the session: its record, with the step it goes to, and the level the answer moves it to, if any. */
  function storeFirstAnswer(answeredItem: string, shownStep: Step, correct: boolean): { record: Undo['record']; moved: { from: Level; to: Level } | null } {
    const id = phraseIdOf(answeredItem);
    const level = levelOfItem(lang, config, answeredItem);
    const { step: next, passed } = stepAfter(shownStep, correct, cards.pathOf(answeredItem));
    // The word's level may have moved to its dictionary form since the session started (a lookup found it to
    // be a form of another, and moveRecords moved its record): the answer goes where the level is now.
    const target = id ?? vocabulary.levelWord(lang, answeredItem);
    const key = id !== null ? PHRASE_PRACTICE_KEY : undefined;
    const before = records(lang, key)[target];
    const answered = answerAtStep(before, correct, now(), next, level, passed);
    // A word's answer at Produce is kept for the form it asked for, which picks the next form (form-rotation.ts).
    const form = id === null && shownStep === PRODUCE ? cards.produce.askedForm(answeredItem) : undefined;
    const after = form ? withFormAnswer(answered, before, form, correct) : answered;
    // The answer moves the level (Ane, 10 Dec), and the record keeps the step under the new level.
    const to = practiceMovesLevels.peek() ? levelAfterAnswer(config, starts, level, next, correct, passed && readyForKnown(after)) : null;
    saveRecord(lang, target, to === null ? after : { ...after, level: to }, key);
    if (to !== null) void storeLevel(lang, answeredItem, to);
    redraw();
    return { record: { item: target, key, before }, moved: to === null ? null : { from: level, to } };
  }

  function skip(): void {
    if (!run || item === undefined) return;
    const left = cardsLeft(item, undos, cards.sentenceOf);
    moveOn({ ...run, session: partedBySentence(skipCard(run.session), left, cards.sentenceOf) }, { run, record: null });
  }

  /** The next card, or the round's end, marked here inside the reader's tap (an iPhone vibrates only inside one). */
  function moveOn(after: Run, undo: Undo): void {
    cards.lookups.applyHeldPicks();
    setUndos([...undos, undo]);
    setGiven(null);
    setRun(after);
    if (after.session.queue.length === 0 && after.session.answered.length > 0) practiceRoundDone();
  }

  /**
   * ‹ Practice, while a card is shown, and Practise more at a warm-up's end: back to Practice's start, to go on
   * practising (Ane, 10 Dec: Close there took her out of Practice). The session is kept, as on closing, and the start
   * offers to go on with it. ‹ Practice is only for a session started there: a warm-up started from a chapter's end
   * keeps Close, back to the book it came from (Ane, 10 Dec).
   */
  function toStart(): void {
    setRun(null);
    setUndos([]);
    setGiven(null);
    setPaused(pausedRun(lang, now()));
  }

  /**
   * Previous: the card before, with the record its answer replaced put back, shown as it was answered (Ane, 10 Dec:
   * "what i picked should be marked"): Next gives that answer again, so nothing is counted twice.
   */
  function back(): void {
    const last = undos.at(-1);
    if (!last) return;
    if (last.record) {
      restoreRecord(lang, last.record.item, last.record.before, last.record.key);
      redraw();
    }
    const before = last.run.session.queue[0];
    if (last.level !== undefined && before !== undefined) void storeLevel(lang, before, last.level);
    setUndos(undos.slice(0, -1));
    setGiven(last.given ?? null);
    setRun(last.run);
  }

  // Previous, at the start of the answer band (PreviousCard), goes back one card at a time and takes its answer back.
  // No message line names each answer (Ane, 10 Dec): the session's dots show how each card went.
  const canGoBack = run !== null && undos.length > 0;
  usePreviousKey(canGoBack, back);

  return { paused, given, start, resume, grade, skip, toStart, back: canGoBack ? back : null, previousName: previousName(lang, undos) };
}

/**
 * P goes back to the previous card, as P goes to the previous word in the word panel (one key for one action
 * everywhere, Ane 17 Dec); Backspace too, as before.
 */
function usePreviousKey(canGoBack: boolean, back: () => void): void {
  useKeyDown(canGoBack, (event) => {
    if ((event.key !== 'Backspace' && !isActionKey(keyOf(event), 'previous')) || event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.target as Element | null)?.closest('input, select, textarea')) return;
    event.preventDefault();
    back();
  });
}
