import type { JSX } from 'preact';
import type { LevelConfig } from '../../../levels/config';
import { phraseStore } from '../../../phrases/store';
import { answeredToday, dueParts, readyForKnown, type PracticeRecord } from '../../../practice/schedule';
import { stepAfter, suggestion, type Step } from '../../../practice/steps';
import { PHRASE_PRACTICE_KEY, records } from '../../../practice/store';
import { rightAnswersFromTheStart, rightAnswersUntilKnown } from '../../../practice/until-known';
import { KNOWN, type Level } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader } from '../../book-reader';
import { formatCount } from '../../format';
import { practiceRound } from '../../practice-round';
import { itemsAhead, phraseIdOf, readinessOf, scopeOf, type PagesAhead, type practisedStarts } from '../../warm-up';
import { chooseLevel, levelOfItem } from './item-level';
import type { Run } from './run';
import { SessionEnd, type EndRow } from './SessionEnd';
import type { Source } from './StartChoice';
import type { SessionCards } from './use-session-cards';

/** How many more "Practise 5 more" takes at a session's end (R21 D): a short break's worth. */
const MORE_SIZE = 5;

interface Props {
  lang: string;
  config: LevelConfig;
  starts: ReturnType<typeof practisedStarts>;
  run: Run;
  ahead: PagesAhead | null;
  /** Whether the warm-up was asked for at the book's end, where there is no chapter to go on to. */
  bookEnd: boolean;
  now: () => number;
  /** Whether an answer moves an item's level by itself: then no level is offered here. */
  movesLevels: boolean;
  itemsOf(source: Source): readonly string[];
  recordOf(item: string): PracticeRecord | undefined;
  pathOf: SessionCards['pathOf'];
  /** Start on `count` more of the items. */
  onPractiseMore(items: readonly string[], count: number): void;
  /** Back to Practice's start, from the end of a warm-up. */
  onToStart(): void;
  onClose(): void;
}

/** The end of a session: what it did to each word and phrase, how the pages ahead stand now, and how to go on. */
export function RoundEnd({ lang, config, starts, run, ahead, bookEnd, now, movesLevels, itemsOf, recordOf, pathOf, onPractiseMore, onToStart, onClose }: Props): JSX.Element {
  const { answered, missed } = run.session;
  // The pages ahead before and after: for a warm-up, and for any session that practised words found there (FS7).
  // A session that did not start from the pages ahead names the book, as the reader did not choose those pages.
  const there = ahead && itemsAhead(ahead);
  const touchedAhead = there !== null && (run.source === 'ahead' || answered.some((target) => there.has(target)));
  const warmUp = run.before && ahead && touchedAhead ? { before: run.before, after: readinessOf(ahead, config, now()) } : null;
  const aheadDone = run.source === 'ahead' && ahead;
  // A warm-up for the pages ahead goes on into them. Any other session offers 5 more of the same while there are
  // some (R21 D); when there are none, it says so and ends with the frame's Close alone (CF9).
  const more = aheadDone ? [] : moreAfter();
  const moreCount = Math.min(MORE_SIZE, more.length);
  const atBookEnd = aheadDone && bookEnd;
  // Never while the start page still offers a round, such as new words: three of six readers met both (26 Dec 2026).
  const nothingDue = !aheadDone && moreCount === 0 && (run.source === 'any' || run.source === 'phrases') && practiceRound(lang, now()) === null;

  /**
   * What "Practise 5 more" would take (R21 D): the items of the same source that are due (rule 9, dueParts: never one
   * not practised yet) and were not answered today nor in this session, so that a word missed today waits for another
   * day and "Nothing more due today" can come true. My phrases lists phrases not yet due too; those are left out here.
   */
  function moreAfter(): string[] {
    const waiting = itemsOf(run.source).filter((item) => !answered.includes(item) && !answeredToday(recordOf(item), now()));
    return dueParts(waiting, recordOf, now()).due;
  }

  function onDone(): void {
    if (!aheadDone) return onPractiseMore(more, moreCount);
    onClose();
    if (!atBookEnd && run.from === 'book' && reader.book.peek() === ahead.book) void reader.goTo({ sectionIndex: ahead.sectionIndex, fragment: null });
  }

  return (
    <SessionEnd
      rows={endRows({ lang, config, starts, run, movesLevels, pathOf })}
      summary={`You practised ${answeredText(answered)}. You got ${formatCount(answered.length - missed.length)} right and missed ${formatCount(missed.length)}.`}
      title={!atBookEnd && aheadDone && run.from === 'book' && ahead.label ? `Ready for ${ahead.label}` : nothingDue ? 'Nothing more due today' : 'Done for now'}
      scope={ahead ? `${scopeOf(ahead)}${run.source === 'ahead' ? '' : ` of ${ahead.book.title}`}` : ''}
      warmUp={warmUp}
      wordsIn={warmUp ? null : lang}
      doneLabel={endButtonLabel(aheadDone ? (atBookEnd ? 'book-end' : run.from) : null, Boolean(ahead?.label), moreCount)}
      onDone={onDone}
      onMore={aheadDone ? onToStart : undefined}
      onLevel={(row, level) => void chooseLevel(lang, row.item, level)}
    />
  );
}

/** What the session did to each item answered: how far it was from Known before and is now, and the level it moved to or is offered. */
function endRows({ lang, config, starts, run, movesLevels, pathOf }: Pick<Props, 'lang' | 'config' | 'starts' | 'run' | 'movesLevels' | 'pathOf'>): EndRow[] {
  const apartForms = new Set(vocabulary.apart(lang).flatMap((group) => group.forms));
  return run.session.answered.flatMap((target): EndRow[] => {
    const before = run.firstSteps.get(target);
    if (before === undefined) return [];
    const correct = !run.session.missed.includes(target);
    const id = phraseIdOf(target);
    const level = run.levels.get(target) ?? levelOfItem(lang, config, target);
    const path = pathOf(target);
    const { step, passed } = stepAfter(before, correct, path);
    // Known is offered once the word has passed Produce in a few sessions, so spaced repetition runs its course.
    const record = id !== null ? records(lang, PHRASE_PRACTICE_KEY)[id] : records(lang)[vocabulary.levelWord(lang, target)];
    // Moved by the answer (levelAfterAnswer), or else offered for the reader to take.
    const moved = run.moved.get(target) ?? null;
    const offer = correct && moved === null ? offerFor({ config, starts, movesLevels }, level, step, passed && readyForKnown(record), record?.listed === true) : null;
    // A form kept apart from its dictionary form is named as it is: its level is its own (R22 hana-5).
    const text = id !== null ? (phraseStore.get(lang, id)?.text ?? id) : apartForms.has(target) ? target : vocabulary.levelWord(lang, target);
    const leftBefore = level === KNOWN ? 0 : rightAnswersUntilKnown(before, run.firstPasses.get(target) ?? 0, path);
    const left = rightAnswersUntilKnown(step, record?.passes ?? 0, path);
    return [{ item: target, phrase: id !== null, text, lang, level, correct, leftBefore, left, steps: rightAnswersFromTheStart(path), offer, moved }];
  });
}

/**
 * The level to offer after a right answer that moved the item nowhere, or null. An item asked only because of a list is
 * never moved, as the reader chose its level: once it has the right answers it takes, the reader is asked about Known.
 */
function offerFor({ config, starts, movesLevels }: Pick<Props, 'config' | 'starts' | 'movesLevels'>, level: Level, step: Step, ready: boolean, fromList: boolean): Level | null {
  if (fromList) return ready && level !== KNOWN ? KNOWN : null;
  return movesLevels ? null : (suggestion(config, starts, level, step, ready)?.to ?? null);
}

/**
 * The end's main button. After a warm-up for the pages ahead (`from` set): the chapter is named in the title over it
 * ("Ready for 2 El vidrio que se desvaneció"), not in the button, where it wrapped onto two lines (Ane, 10 Dec); from the
 * book's end there is no chapter to start, so it goes back to the book where the reader was (promise N-practice-02).
 */
function endButtonLabel(from: 'book' | 'menu' | 'book-end' | null, named: boolean, moreCount: number): string | null {
  if (from === 'book-end') return 'Back to the book';
  if (from === 'book') return named ? 'Start the chapter' : 'Start the next chapter';
  if (from === 'menu') return 'Read on';
  return moreCount > 0 ? `Practise ${formatCount(moreCount)} more` : null;
}

/** What was practised, by kind: "3 words", "2 phrases" or "3 words and 2 phrases". */
function answeredText(items: readonly string[]): string {
  const count = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`;
  const phrases = items.filter((item) => phraseIdOf(item) !== null).length;
  const words = items.length - phrases;
  const parts: string[] = [];
  if (words > 0 || items.length === 0) parts.push(count(words, 'word', 'words'));
  if (phrases > 0) parts.push(count(phrases, 'phrase', 'phrases'));
  return parts.join(' and ');
}
