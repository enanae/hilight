import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { displayLevel, type LevelConfig } from '../../../levels/config';
import { definitionOf } from '../../../phrases/definition';
import { phraseStore, type SavedPhrase } from '../../../phrases/store';
import { practiceDefinition } from '../../../practice/phrase-definition';
import { gapStep, leavesAGap } from '../../../practice/phrase-gap';
import { PRODUCE, stepTask, type Step } from '../../../practice/steps';
import { answerShown } from '../../sound-feedback';
import { languageName } from '../../state';
import { phraseIdOf } from '../../../practice/items';
import { levelOfItem } from './item-level';
import type { Run } from './run';
import type { DotState } from './PracticeDot';
import { SessionDots } from './SessionDots';
import { PhraseCard, WordCard } from './StepCard';
import type { CardShown, SessionCards } from './use-session-cards';
import { isRightToLeft } from '../../../languages/writing';

interface Props {
  lang: string;
  config: LevelConfig;
  run: Run;
  /** The word or phrase asked now: the first in the session's queue. */
  item: string;
  cards: SessionCards;
  /** The card was answered at `step`; `picked` is the choice taken, where it had choices. */
  onAnswer(step: Step, correct: boolean, picked?: string): void;
  onSkip(): void;
}

/** The round itself: the session's dots, and the card of the word or phrase asked now. */
export function SessionCard({ lang, config, run, item, cards, onAnswer, onSkip }: Props): JSX.Element {
  const card = cards.cardOf(item);
  const key = `${item}:${run.session.shown}`;
  const answer = (correct: boolean, picked?: string) => onAnswer(card.step, correct, picked);
  const id = phraseIdOf(item);
  const row = id === null ? null : phraseStore.get(lang, id);
  // Decided as the card opens, as the card itself does: a definition got on its back is for the next time.
  const asksTheGap = useMemo(() => !!row && !practiceDefinition(row, cards.formOfHere) && leavesAGap(row), [key]);
  const task = stepTask(asksTheGap ? gapStep(card.step) : card.step, id !== null);
  // After every drawing: a word that was looked up in the meantime can now have its choices looked for.
  useEffect(() => cards.lookAhead(run.session.queue.slice(1)));
  return (
    <>
      <SessionDots dots={dotsOf(run)} task={card.undecided ? null : task} rtl={isRightToLeft(lang)} />
      {row ? (
        <PhraseOfSession key={key} lang={lang} config={config} row={row} card={card} cards={cards} onAnswer={answer} />
      ) : (
        <WordCard
          key={key}
          lang={lang}
          word={item}
          level={levelOfItem(lang, config, item)}
          step={card.step}
          undecided={card.undecided}
          result={card.waiting ? null : (cards.lookups.resultOf(item) ?? null)}
          choices={card.choices}
          right={card.right}
          behind={card.behind}
          choose={card.choose ?? null}
          findSentence={card.step === PRODUCE ? cards.produce.find : cards.findSentence}
          languageName={languageName(lang)}
          labelled={withPhraseCards(run)}
          onAnswer={answer}
          onShown={answerShown}
          onSkip={onSkip}
          onRetry={() => cards.lookups.look(item, { fresh: true })}
          onPickDefinition={(text, picked) => cards.lookups.pickDefinition(item, text, picked)}
        />
      )}
    </>
  );
}

function PhraseOfSession({ lang, config, row, card, cards, onAnswer }: Pick<Props, 'lang' | 'config' | 'cards'> & { row: SavedPhrase; card: CardShown; onAnswer(correct: boolean, picked?: string): void }): JSX.Element {
  return (
    <PhraseCard
      lang={row.language}
      text={row.text}
      level={displayLevel(config, row.level)}
      step={card.step}
      translation={practiceDefinition(row, cards.formOfHere)}
      source={definitionOf(row)?.source ?? null}
      row={row}
      sentence={row.sentence}
      note={row.note ?? null}
      choices={card.choices}
      waiting={card.waiting}
      right={card.right}
      behind={card.behind}
      languageName={languageName(lang)}
      onAnswer={onAnswer}
      onShown={answerShown}
    />
  );
}

/** Whether the session holds a phrase: its cards are labelled Word and Phrase, and its key names the two (round 5). */
function withPhraseCards(run: Run): boolean {
  return [...run.levels.keys()].some((target) => phraseIdOf(target) !== null);
}

/** A dot for each card answered, the one shown now, and those to come. */
function dotsOf({ session }: Run): DotState[] {
  return [...session.log.map((entry) => (entry.correct ? 'done' : 'missed')), ...session.queue.map((_, i) => (i === 0 ? 'now' : 'ahead'))];
}
