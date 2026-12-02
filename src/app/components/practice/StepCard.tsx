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
 * shows the answer, 1 did not know, 2 knew it.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { RECOGNISE, SAY_IT, type Step } from '../../../practice/steps';
import type { Level, LookupResult } from '../../../types';
import { PanelWord } from '../vocab/PanelWord';
import { LevelMark } from '../LevelMark';
import { CardDefinitions, CardPlaceholder, CardSentence, PhraseSentence, readingOf, useCardSentence, type FindSentence } from './card-parts';

interface Answers {
  onAnswer(correct: boolean): void;
  /** The answer is being shown: a page turns (sound/feedback.ts). */
  onShown(): void;
}

/** The keys of a card: picks at Recognise, show and answer at the other steps. */
function useCardKeys(handle: (key: string) => boolean): void {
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

/** The answer row: Did not know and Knew it, each half the width. */
function AnswerButtons({ onAnswer }: Pick<Answers, 'onAnswer'>): JSX.Element {
  return (
    <div class="practice-actions">
      <button type="button" class="btn-secondary practice-missed" onClick={() => onAnswer(false)}>
        Did not know <kbd>1</kbd>
      </button>
      <button type="button" class="btn-primary practice-knew" onClick={() => onAnswer(true)}>
        Knew it <kbd>2</kbd>
      </button>
    </div>
  );
}

/** The room the card keeps for the answer: a button that shows it, then the answer in its place (design rule 7). */
function AnswerRoom({ shown, label, onShow, children }: { shown: boolean; label: string; onShow(): void; children: ComponentChildren }): JSX.Element {
  return (
    <div class="practice-answer-room">
      {shown ? (
        <div class="practice-answer">{children}</div>
      ) : (
        <button type="button" class="practice-show" onClick={onShow}>
          {label} <kbd>Space</kbd>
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
        <div class="practice-choices" role="group" aria-label="Which meaning?">
          {choices.map((choice, i) => (
            <button
              key={choice}
              type="button"
              class={'practice-choice' + (picked !== null && choice === right ? ' right' : picked === choice ? ' wrong' : '')}
              aria-pressed={picked === choice}
              disabled={picked !== null && picked !== choice && choice !== right}
              onClick={() => pick(choice)}
            >
              <kbd>{i + 1}</kbd> {choice}
            </button>
          ))}
        </div>
      </div>
      <div class="practice-actions">
        <button ref={next} type="button" class="btn-primary practice-next" disabled={picked === null} onClick={() => onAnswer(picked === right)}>
          Next <kbd>Enter</kbd>
        </button>
      </div>
    </>
  );
}

/** A card whose answer is recalled: the answer shows on a tap of the card or of its room, and the reader says how it went. */
function Recall({ label, front, answer, onAnswer, onShown }: Answers & { label: string; front(shown: boolean): ComponentChildren; answer: ComponentChildren }): JSX.Element {
  const [shown, setShown] = useState(false);
  const show = () => {
    if (shown) return;
    setShown(true);
    onShown();
  };
  useCardKeys((key) => {
    if (!shown && (key === ' ' || key === 'Enter')) {
      show();
      return true;
    }
    if (key === '1' || key === '2') {
      onAnswer(key === '2');
      return true;
    }
    return false;
  });
  return (
    <>
      {/* A tap anywhere on the card shows the answer; the button in its room does the same for keys and screen readers. */}
      <div class="practice-card" onClick={show}>
        {front(shown)}
        <AnswerRoom shown={shown} label={label} onShow={show}>
          {answer}
        </AnswerRoom>
      </div>
      <AnswerButtons onAnswer={onAnswer} />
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
          <button type="button" class="btn-secondary" onClick={props.onSkip}>
            Skip
          </button>
          <button type="button" class="btn-secondary" onClick={props.onRetry}>
            Try again
          </button>
        </div>
      </>
    );
  }
  const definitions =
    result === null ? <CardPlaceholder /> : result.ok ? <CardDefinitions lang={lang} entry={result.entry} hide={[]} /> : <p class="practice-note">No definition found.</p>;
  const inSentence = (blank: boolean) => sentence && <CardSentence text={sentence} word={word} lang={lang} level={level} blank={blank} />;
  if (step === RECOGNISE && props.choices && props.right) {
    return (
      <Recognise choices={props.choices} right={props.right} onAnswer={props.onAnswer} onShown={props.onShown}>
        <Headword word={word} level={level} lang={lang} reading={reading} />
        {inSentence(false)}
      </Recognise>
    );
  }
  if (step === SAY_IT && result?.ok) {
    return (
      <Recall
        label="Show the word"
        onAnswer={props.onAnswer}
        onShown={props.onShown}
        front={(shown) => (
          <>
            <CardDefinitions lang={lang} entry={result.entry} hide={[word, result.entry.word, result.entry.lemma ?? '']} />
            {inSentence(!shown)}
          </>
        )}
        answer={<Headword word={word} level={level} lang={lang} reading={reading} />}
      />
    );
  }
  return (
    <Recall
      label="Show the meaning"
      onAnswer={props.onAnswer}
      onShown={props.onShown}
      front={(shown) => (
        <>
          {/* The reading gives the answer away for a word in kanji: it shows with the meaning (fix story S8). */}
          <Headword word={word} level={level} lang={lang} reading={shown ? reading : undefined} />
          {inSentence(false)}
        </>
      )}
      answer={definitions}
    />
  );
}

/** The word in its level's mark, answering tap and hold as in the book, and its reading when given. */
function Headword({ word, level, lang, reading }: { word: string; level: Level; lang: string; reading?: string | undefined }): JSX.Element {
  return (
    <div class="practice-word book-lang" lang={lang} dir="auto">
      <PanelWord word={word} level={level} lang={lang}>
        {word}
      </PanelWord>
      {reading && <span class="practice-reading"> · {reading}</span>}
    </div>
  );
}

export interface PhraseCardProps extends Answers {
  lang: string;
  text: string;
  level: Level;
  step: Step;
  translation: string | null;
  sentence: string | null;
  /** What else was saved with it (its note), shown when it has no translation. */
  note: string | null;
  choices: readonly string[] | null;
}

/** A saved phrase's card, labelled "Phrase", with one mark across its words; Say it blanks the whole phrase. */
export function PhraseCard(props: PhraseCardProps): JSX.Element {
  const { lang, text, level, step, translation, sentence } = props;
  const phrase = (
    <div class="practice-word book-lang practice-phrase" lang={lang} dir="auto">
      <LevelMark level={level}>{text}</LevelMark>
    </div>
  );
  const label = <p class="practice-kind">Phrase</p>;
  const inSentence = (blank: boolean) =>
    sentence && sentence !== text ? <PhraseSentence text={sentence} phrase={text} lang={lang} level={level} blank={blank} /> : null;
  if (step === RECOGNISE && props.choices && translation) {
    return (
      <Recognise choices={props.choices} right={translation} onAnswer={props.onAnswer} onShown={props.onShown}>
        {label}
        {phrase}
        {inSentence(false)}
      </Recognise>
    );
  }
  if (step === SAY_IT && translation) {
    return (
      <Recall
        label="Show the phrase"
        onAnswer={props.onAnswer}
        onShown={props.onShown}
        front={(shown) => (
          <>
            {label}
            <p class="practice-translation">{translation}</p>
            {inSentence(!shown)}
          </>
        )}
        answer={phrase}
      />
    );
  }
  return (
    <Recall
      label="Show the meaning"
      onAnswer={props.onAnswer}
      onShown={props.onShown}
      front={() => (
        <>
          {label}
          {phrase}
          {inSentence(false)}
        </>
      )}
      answer={
        translation ? (
          <p class="practice-translation">{translation}</p>
        ) : (
          <>
            <p class="practice-note">No meaning was saved with this phrase.</p>
            {props.note && <p class="practice-translation">{props.note}</p>}
          </>
        )
      }
    />
  );
}
