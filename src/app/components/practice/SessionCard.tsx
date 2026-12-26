import type { JSX } from 'preact';
import { displayLevel, type LevelConfig } from '../../../levels/config';
import { definitionOf } from '../../../phrases/definition';
import { phraseStore } from '../../../phrases/store';
import { practiceDefinition } from '../../../practice/phrase-definition';
import { isReturn } from '../../../practice/schedule';
import { PRODUCE, RECOGNISE, type Step } from '../../../practice/steps';
import { answerShown } from '../../sound-feedback';
import { languageName } from '../../state';
import { phraseIdOf } from '../../warm-up';
import { levelOfItem } from './item-level';
import type { Run } from './run';
import { SessionDots, type Dot } from './SessionDots';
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
  return (
    <>
      <SessionDots dots={dotsOf(run, card, cards)} rtl={isRightToLeft(lang)} />
      {id !== null ? (
        <PhraseOfSession key={key} lang={lang} config={config} id={id} card={card} cards={cards} onAnswer={answer} />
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

function PhraseOfSession({ lang, config, id, card, cards, onAnswer }: Pick<Props, 'lang' | 'config' | 'cards'> & { id: string; card: CardShown; onAnswer(correct: boolean, picked?: string): void }): JSX.Element {
  const row = phraseStore.get(lang, id)!;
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
      right={card.right}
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
function dotsOf({ session, shownSteps }: Run, now: CardShown, cards: SessionCards): Dot[] {
  const seen = new Set<string>();
  const done: Dot[] = session.log.map((entry, i) => {
    const again = seen.has(entry.item);
    seen.add(entry.item);
    return { step: shownSteps[i] ?? RECOGNISE, phrase: phraseIdOf(entry.item) !== null, state: entry.correct ? 'done' : 'missed', again };
  });
  const ahead: Dot[] = session.queue.map((target, i) => ({
    step: i === 0 ? (now.undecided ? null : now.step) : cards.cardOf(target).step,
    phrase: phraseIdOf(target) !== null,
    state: i === 0 ? 'now' : 'ahead',
    again: isReturn(session, i),
  }));
  return [...done, ...ahead];
}
