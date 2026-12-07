/**
 * One card of a session, at its step (story P1; phrases, story P9):
 *
 * - Recognise: the word in its sentence and three meanings to pick from; a
 *   pick shows which was right, and Next goes on.
 * - Remember: the word in its sentence; the meaning appears, on a tap of the
 *   card, in the room the card keeps for it.
 * - Say it: the meaning, and the sentence with the word blanked; a tap fills
 *   the blank.
 *
 * Did not know and Knew it (or Next) sit at the bottom of the dialog on every
 * card, so that they stay under the finger (design rule 5). The word wears
 * its level's mark and answers tap and hold as in the book (design rule 8).
 * Keys: 1, 2, 3 pick a meaning and Enter or Space goes on; Space or Enter
 * shows the answer, 1 did not know, 2 knew it. Did not know before the answer
 * shows turns the card over first, and Next goes on (fix story FS6).
 */
import { PlacedMessage } from '../PlacedMessage';
import { Reading } from '../Reading';
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { shortMeaning } from '../../../practice/choices';
import { RECOGNISE, SAY_IT, STEP_NAMES, type Step } from '../../../practice/steps';
import type { Level, LookupResult } from '../../../types';
import { PanelWord } from '../vocab/PanelWord';
import { LevelMark } from '../LevelMark';
import type { SavedPhrase } from '../../../phrases/store';
import { PhraseDefinitionLine } from '../vocab/PhraseDefinitionLine';
import { SourceLabel } from '../word-panel/PhraseDefinition';
import type { DefinitionSource } from '../../../phrases/definition';
import { Icon } from '../Icon';
import { ReasonLine } from './ReasonLine';
import { useSwipe } from '../sort/use-swipe';
import { CardDefinitions, CardPlaceholder, firstWordClass, withHidden, CardSentence, PhraseSentence, readingOf, useCardSentence, type FindSentence } from './card-parts';

interface Answers {
  onAnswer(correct: boolean): void;
  /** The answer is being shown: a page turns (sound/feedback.ts). */
  onShown(): void;
}

/** The card's step under the word (SP5, drawing 13): its circle, filled as far as the step, and its name. */
function StepName({ step }: { step: Step }): JSX.Element {
  return (
    <p class="practice-step">
      <i class="practice-dot ahead" data-step={step} aria-hidden="true" />
      {STEP_NAMES[step]}
    </p>
  );
}

/** The keys of a card: picks at Recognise, show and answer at the other steps. */
export function useCardKeys(handle: (key: string) => boolean): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as Element | null;
      if (target?.closest('input, select, textarea')) return;
      // A focused button other than the card's own (Close, say) keeps its own Space and Enter.
      if ((event.key === ' ' || event.key === 'Enter') && target?.closest('button') && !target.closest('.practice-card, .practice-actions')) return;
      if (handle(event.key)) event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
}

/** The answer row: Did not know and Knew it, two equal ordinary buttons (round B, S1): neither is the main one. */
function AnswerButtons({ onAnswer }: Pick<Answers, 'onAnswer'>): JSX.Element {
  return (
    <div class="practice-actions">
      <button type="button" class="btn-secondary practice-missed" onClick={() => onAnswer(false)}>
        Did not know <kbd>1</kbd>
        <Icon name="chevron-right" class="btn-arrow" />
      </button>
      <button type="button" class="btn-secondary practice-knew" onClick={() => onAnswer(true)}>
        Knew it <kbd>2</kbd>
        <Icon name="chevron-right" class="btn-arrow" />
      </button>
    </div>
  );
}

/**
 * The room the card keeps for the answer (design rule 7): a white button that says what it shows (Show the
 * definition) until the answer shows there. A tap anywhere on the card does the same.
 */
function AnswerRoom({ shown, hint, onShow, children }: { shown: boolean; hint: string; onShow(): void; children: ComponentChildren }): JSX.Element {
  return (
    <div class="practice-answer-room">
      {shown ? (
        <div class="practice-answer">{children}</div>
      ) : (
        <button type="button" class="btn-secondary practice-show" onClick={onShow}>
          {hint}
        </button>
      )}
    </div>
  );
}

/** Three meanings to pick from; once one is picked, the right one and a wrong pick are shown, and Next goes on. */
function Recognise({ choices, right, onAnswer, onShown, children }: Answers & { choices: readonly string[]; right: string; children: ComponentChildren }): JSX.Element {
  const [picked, setPicked] = useState<string | null>(null);
  const next = useRef<HTMLButtonElement>(null);
  const pick = (choice: string) => {
    if (picked !== null) return;
    setPicked(choice);
    onShown();
  };
  useLayoutEffect(() => {
    if (picked !== null) next.current?.focus({ preventScroll: true });
  }, [picked]);
  useCardKeys((key) => {
    const n = Number(key);
    if (picked === null && n >= 1 && n <= choices.length) {
      pick(choices[n - 1]!);
      return true;
    }
    if (picked !== null && (key === ' ' || key === 'Enter')) {
      onAnswer(picked === right);
      return true;
    }
    return false;
  });
  return (
    <>
      <div class="practice-card">
        {children}
      </div>
      <ReasonLine reason={picked === null ? 'Pick a definition first' : null} />
      {/* The answers in the bottom band, in the thumb's reach just above Next (shared parts SP5, drawing 13). */}
      <div class="practice-actions practice-actions-choices">
        <div class="practice-choices" role="group" aria-label="Which definition?">
          {choices.map((choice, i) => (
            <button
              key={choice}
              type="button"
              class={'practice-choice' + (picked !== null && choice === right ? ' right' : picked === choice ? ' wrong' : '')}
              aria-pressed={picked === choice}
              disabled={picked !== null && picked !== choice && choice !== right}
              onClick={() => pick(choice)}
            >
              <kbd>{i + 1}</kbd> <span class="practice-choice-text">{choice}</span>
              {picked !== null && choice === right && <span aria-label="right"> ✓</span>}
            </button>
          ))}
        </div>
          <button ref={next} type="button" class="btn-primary practice-next" disabled={picked === null} onClick={() => onAnswer(picked === right)}>
          Next <kbd>Enter</kbd>
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </div>
    </>
  );
}

/**
 * A card whose answer is recalled: the answer shows on a tap of the card or of its room, and the reader says how it
 * went. Did not know on a card not yet turned over turns it over first, with Next in place of the answer row, so a
 * missed card always shows its meaning before the next one (fix story FS6).
 */
function Recall({ hint, front, answer, onAnswer, onShown }: Answers & { hint: string; front(shown: boolean): ComponentChildren; answer: ComponentChildren }): JSX.Element {
  const [shown, setShown] = useState(false);
  const [missed, setMissed] = useState(false);
  const next = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  useSwipe(card, (side) => {
    if (missed) return;
    if (side === 'right') onAnswer(true);
    else didNotKnow();
  });
  const show = () => {
    if (shown) return;
    setShown(true);
    onShown();
  };
  const didNotKnow = () => {
    if (shown) return onAnswer(false);
    setMissed(true);
    show();
  };
  useLayoutEffect(() => {
    if (missed) next.current?.focus({ preventScroll: true });
  }, [missed]);
  useCardKeys((key) => {
    if (missed && (key === ' ' || key === 'Enter' || key === '1')) {
      onAnswer(false);
      return true;
    }
    if (missed) return false;
    if (!shown && (key === ' ' || key === 'Enter')) {
      show();
      return true;
    }
    if (key === '1') {
      didNotKnow();
      return true;
    }
    if (key === '2') {
      onAnswer(true);
      return true;
    }
    return false;
  });
  return (
    <>
      {/* A tap anywhere on the card shows the answer; the button in its room does the same for keys and screen readers.
          On a touch screen the card is also swiped: right Knew it, left Did not know (story SP13), as in Sort. */}
      <div ref={card} class="practice-card practice-swipe" onClick={show}>
        {!missed && (
          <>
            <span class="sort-swipe-label sort-swipe-yes" aria-hidden="true">
              Knew it
            </span>
            <span class="sort-swipe-label sort-swipe-no" aria-hidden="true">
              Did not know
            </span>
          </>
        )}
        {front(shown)}
        <AnswerRoom shown={shown} hint={hint} onShow={show}>
          {answer}
        </AnswerRoom>
      </div>
      {missed ? (
        <div class="practice-actions">
              <button ref={next} type="button" class="btn-primary practice-next" onClick={() => onAnswer(false)}>
            Next <kbd>Enter</kbd>
          </button>
        </div>
      ) : (
        <AnswerButtons onAnswer={(correct) => (correct ? onAnswer(true) : didNotKnow())} />
      )}
    </>
  );
}

export interface WordCardProps extends Answers {
  lang: string;
  word: string;
  level: Level;
  /** The step shown: Recognise only with choices, Say it only with a meaning (see PracticeView). */
  step: Step;
  result: LookupResult | null;
  /** The three meanings at Recognise. */
  choices: readonly string[] | null;
  right: string | null;
  findSentence: FindSentence;
  /** The language's name, for the hint at Say it ("Say the Spanish word to yourself"). */
  languageName: string;
  /** Label the card "Word": a session with phrases in it labels each card (round 5). */
  labelled: boolean;
  onSkip(): void;
  onRetry(): void;
}

export function WordCard(props: WordCardProps): JSX.Element {
  const { lang, word, level, step, result } = props;
  const sentence = useCardSentence(word, lang, props.findSentence);
  const reading = readingOf(word, lang);
  if (result !== null && !result.ok && result.reason !== 'not-found') {
    return (
      <>
        <div class="practice-card">
          <Headword word={word} level={level} lang={lang} />
          <p class="practice-note">Could not reach the dictionary.</p>
        </div>
        <div class="practice-actions">
              <button type="button" class="btn-secondary btn-small practice-retry" onClick={props.onRetry}>
            Try again
          </button>
          <button type="button" class="btn-primary practice-skip" onClick={props.onSkip}>
            Skip
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </div>
      </>
    );
  }
  const definitions =
    result === null ? <CardPlaceholder /> : result.ok ? <CardDefinitions lang={lang} entry={result.entry} hide={[]} /> : <p class="practice-note">No definition found.</p>;
  const inSentence = (blank: boolean) => sentence && <CardSentence text={sentence} word={word} lang={lang} level={level} blank={blank} />;
  const label = props.labelled && <p class="practice-kind">Word</p>;
  if (step === RECOGNISE && props.choices && props.right) {
    return (
      <Recognise choices={props.choices} right={props.right} onAnswer={props.onAnswer} onShown={props.onShown}>
        {label}
        <Headword word={word} level={level} lang={lang} reading={reading} />
        <StepName step={step} />
        {inSentence(false)}
      </Recognise>
    );
  }
  if (step === SAY_IT && result?.ok) {
    // The meaning is the question; the word comes back into its sentence (or, without one, under the line).
    return (
      <Recall
        hint="Show the word"
        onAnswer={props.onAnswer}
        onShown={props.onShown}
        front={(shown) => (
          <>
            {label}
            <p class="practice-meaning">{withHidden(shortMeaning(result.entry) ?? word, [word])}</p>
            <StepName step={step} />
            {inSentence(!shown)}
          </>
        )}
        // Back in its sentence the word needs no headword, unless it has a reading to show (FS9).
        answer={(!sentence || reading) && <Headword word={word} level={level} lang={lang} reading={reading} />}
      />
    );
  }
  return (
    <Recall
      hint="Show the definition"
      onAnswer={props.onAnswer}
      onShown={props.onShown}
      front={(shown) => (
        <>
          {label}
          {/* The reading gives the answer away for a word in kanji: it shows with the meaning (fix story S8). */}
          <Headword word={word} level={level} lang={lang} reading={shown ? reading : undefined} wordClass={shown && result?.ok ? firstWordClass(result.entry) : undefined} />
          <StepName step={step} />
          {inSentence(false)}
        </>
      )}
      answer={definitions}
    />
  );
}

/** The word in its level's mark, answering tap and hold as in the book, and its reading when given. */
function Headword({ word, level, lang, reading, wordClass }: { word: string; level: Level; lang: string; reading?: string | undefined; wordClass?: string | undefined }): JSX.Element {
  return (
    <div class="practice-word book-lang" lang={lang} dir="auto">
      <PanelWord word={word} level={level} lang={lang}>
        {word}
      </PanelWord>
      {reading && <span class="practice-reading"> · <Reading text={reading} /></span>}
      {wordClass && <span class="practice-word-class"> {wordClass}</span>}
      <PlacedMessage place="practice-card" itemKey={word} class="practice-card-message" />
    </div>
  );
}

export interface PhraseCardProps extends Answers {
  lang: string;
  text: string;
  level: Level;
  step: Step;
  /** Its definition, whatever its source (PD1), or null. */
  translation: string | null;
  sentence: string | null;
  /** What else was saved with it (its note), shown when it has no definition. */
  note: string | null;
  /** Where the definition came from, labelled beside it (PD1). */
  source?: DefinitionSource | null;
  /** The saved phrase, for the back of a card with no definition: "No translation yet", Get it and Add a definition (PD7). */
  row?: SavedPhrase | null;
  choices: readonly string[] | null;
  languageName: string;
}

/** A saved phrase's card, labelled "Phrase", with one mark across its words; Say it blanks the whole phrase. */
export function PhraseCard(props: PhraseCardProps): JSX.Element {
  const { lang, text, level, step, translation, sentence } = props;
  // A phrase with no definition is practised from its sentence with a gap (PD7), decided as the card opens: a
  // definition got on its back is for the next time.
  const [gap] = useState(() => !translation && sentence !== null && sentence !== text && sentence.includes(text));
  const reading = readingOf(text, lang);
  // Its reading shows wherever the word's would: always at Recognise, once turned over at the other steps (FS9).
  const phrase = (withReading: boolean) => (
    <div class="practice-word book-lang practice-phrase" lang={lang} dir="auto">
      <LevelMark level={level}>{text}</LevelMark>
      {withReading && reading && <span class="practice-reading"> · <Reading text={reading} /></span>}
    </div>
  );
  const label = <p class="practice-kind">Phrase</p>;
  const inSentence = (blank: boolean) =>
    sentence && sentence !== text ? <PhraseSentence text={sentence} phrase={text} lang={lang} level={level} blank={blank} /> : null;
  if (step === RECOGNISE && props.choices && translation) {
    return (
      <Recognise choices={props.choices} right={translation} onAnswer={props.onAnswer} onShown={props.onShown}>
        {label}
        {phrase(true)}
        <StepName step={step} />
        {inSentence(false)}
      </Recognise>
    );
  }
  if (step === SAY_IT && translation) {
    return (
      <Recall
        hint="Show the phrase"
        onAnswer={props.onAnswer}
        onShown={props.onShown}
        front={(shown) => (
          <>
            {label}
            <p class="practice-meaning">{translation}</p>
            <StepName step={step} />
            {inSentence(!shown)}
          </>
        )}
        answer={(!inSentence(false) || reading) && phrase(true)}
      />
    );
  }
  // The back of a card with no definition (PD7): the note if any, then "No translation yet" with Get it and Add a
  // definition, for this phrase only.
  const missingBack = (
    <>
      {props.note && <p class="practice-translation">{props.note}</p>}
      {props.row && <PhraseDefinitionLine row={props.row} addAlways brief class="practice-definition-line" />}
    </>
  );
  if (gap) {
    return (
      <Recall
        hint="Think of the phrase, then tap to show it"
        onAnswer={props.onAnswer}
        onShown={props.onShown}
        front={(shown) => (
          <>
            {/* Placeholder text, for the writer. */}
            <p class="practice-kind">Phrase · fill in the gap</p>
            <StepName step={step} />
            {inSentence(!shown)}
          </>
        )}
        answer={
          <>
            {phrase(true)}
            {missingBack}
          </>
        }
      />
    );
  }
  return (
    <Recall
      hint="Show the definition"
      onAnswer={props.onAnswer}
      onShown={props.onShown}
      front={(shown) => (
        <>
          {label}
          {phrase(shown)}
          <StepName step={step} />
          {inSentence(false)}
        </>
      )}
      answer={
        translation ? (
          <p class="practice-translation">
            {translation}
            {props.source && <SourceLabel source={props.source} />}
          </p>
        ) : (
          missingBack
        )
      }
    />
  );
}
