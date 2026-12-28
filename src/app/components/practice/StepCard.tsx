/**
 * One card of a session, at its step (story P1; phrases, story P9):
 *
 * - Recognise: the word in its sentence and three meanings to pick from; a
 *   pick shows which was right, and Next goes on.
 * - Remember: the word in its sentence; the meaning appears, on a tap of the
 *   card, in the room the card keeps for it.
 * - Choose (story CH2): the meaning, the sentence with the word blanked, and
 *   three words in the same form to pick from; a pick drops the right word
 *   into the blank, and Next goes on.
 * - Produce: the meaning, and the sentence with the word blanked, the blank
 *   naming the form it asks for ("nosotros · present"); a tap fills the blank,
 *   and the answer shows that form in its tense or grid.
 *
 * The card's main button sits at the bottom of the dialog on every card (Show
 * the definition, then Did not know and Knew it; or Next), so that it stays
 * under the finger (design rule 5). The word wears its level's mark and
 * answers tap and hold as in the book (design rule 8). Keys: 1, 2, 3 pick a
 * meaning (or word) and Enter or Space goes on; Space, Enter or 1 shows the answer, then
 * 1 did not know, 2 knew it.
 */
import { bothKeys, bothShortcuts, isActionKey, keyLabel, keyOf } from '../../action-keys';
import { digitOf } from '../../popup-keys';
import { hasMeanings } from '../../../dictionary/meanings';
import { PlacedMessage } from '../PlacedMessage';
import { PreviousCard } from './PreviousCard';
import { practiceAnswerHidden } from '../../state';
import { Reading } from '../Reading';
import { readingOf } from '../../../text/word-reading';
import { readingShown } from '../../shown-definition';
import { bookText } from '../../../text/script';
import { NO_DEFINITION } from '../word-panel/LookupFailed';
import { useWordParts } from '../word-panel/use-word-parts';
import { WordPartsLine } from '../word-panel/WordPartsLine';
import { createContext, type ComponentChildren, type JSX } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { SHOW_THE_DEFINITION, SHOW_THE_PHRASE, SHOW_THE_WORD } from '../../../practice/show-labels';
import { wholeMeaning } from '../../../practice/choices';
import { CHOOSE, PRODUCE, RECOGNISE, type Step } from '../../../practice/steps';
import type { ChooseCard } from '../../choose-card';
import type { DictionaryEntry, Level, LookupResult } from '../../../types';
import { PanelWord } from '../vocab/PanelWord';
import { shownForm } from '../../../vocab/shown-forms';
import { LevelMark } from '../LevelMark';
import type { SavedPhrase } from '../../../phrases/store';
import type { SentencePiece } from '../../../translate/marked';
import { PhraseDefinitionLine } from '../vocab/PhraseDefinitionLine';
import { PhraseName } from '../vocab/PhraseName';
import { isSavedPattern } from '../../../phrases/chunks';
import { SourceLabel } from '../word-panel/PhraseDefinition';
import type { DefinitionSource } from '../../../phrases/definition';
import { Icon } from '../Icon';
import { FromSentence } from '../FromSentence';
import { standsFor } from '../../../vocab/stands-for';
import { splitAtWord, wordOfEntry, useSentenceTranslations, wordFromSentence } from '../../sentence-help';
import { ReasonLine } from '../ReasonLine';
import type { BehindChoices } from '../../../practice/wrong-answer';
import { WrongAnswerLine } from './WrongAnswerLine';
import { useSwipe } from '../sort/use-swipe';
import { phrasePlacesIn } from '../../../practice/phrase-in-sentence';
import { shownSense } from '../../../practice/word-class';
import { CardDefinitions, CardPlaceholder, firstWordClass, withHidden, CardSentence, MissingSentenceLine, PatternSentence, PhraseSentence, usePatternSentence, useCardSentenceSearch, type FindSentence } from './card-parts';
import { useArrivesAfterWait } from '../../use-arrives-after-wait';
import { useKeyDown } from '../../use-key-down';
import { loadNotes, notes } from '../../../notes/notes';
import { notesVersion } from '../../../notes/store';
import { DefinitionCheckButton, openDefinitionCheck, type DefinitionPicked } from './DefinitionsSheet';
import { openPhraseDefinitionCheck } from './PhraseDefinitionSheet';
import { useAskedForm } from './use-asked-form';
import { FormCard } from '../word-panel/FormCard';
import { PhraseTranslation } from '../PhraseTranslation';
import type { SentenceTranslations } from '../../../dictionary/sense-fit';

interface Answers {
  /** `picked`: the choice picked, on a card with choices to pick from. */
  onAnswer(correct: boolean, picked?: string): void;
  /** The answer is being shown: a page turns (sound-feedback.ts). */
  onShown(): void;
}

/** How the reader answered a card before going back to it with Previous: the choice picked, and whether it was right. */
export interface GivenAnswer {
  knew: boolean;
  picked?: string;
}

/**
 * The answer the card shown was given, when Previous has gone back to it (Ane, 10 Dec: "what i picked should be
 * marked"): the card opens answered, a cross on a wrong pick and the right answer filled, or the answer shown and the button
 * pressed marked, and Next gives the same answer again.
 */
export const GivenAnswerContext = createContext<GivenAnswer | null>(null);

/** What hides the book now. A card drawn anew can come before the old one's cleanup: the book stays hidden while any still does. */
const hidingAnswer = new Set<object>();

/**
 * While `hidden`, the book beside Practice shows as plain paper, so that it doesn't show the word a card asks for (F1).
 * A running session hides it from its first card to its end too (PracticeView), so that it doesn't show and hide again
 * between cards (Ane, 18 Dec: "just leave it hidden").
 */
export function useHidesAnswer(hidden: boolean): void {
  useEffect(() => {
    if (!hidden) return;
    const card = {};
    hidingAnswer.add(card);
    practiceAnswerHidden.value = true;
    return () => {
      hidingAnswer.delete(card);
      practiceAnswerHidden.value = hidingAnswer.size > 0;
    };
  }, [hidden]);
}

/** The keys of a card: picks at Recognise, show and answer at the other steps. */
export function useCardKeys(handle: (key: string) => boolean): void {
  useKeyDown(true, (event) => {
    // Taken already: the Enter that started Practice does not show the first card's answer as well.
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as Element | null;
    if (target?.closest('input, select, textarea')) return;
    // A focused button other than the card's own (Close, say) keeps its own Space and Enter.
    if ((event.key === ' ' || event.key === 'Enter') && target?.closest('button') && !target.closest('.practice-card, .practice-actions')) return;
    // A digit key counts by its place: on a French keyboard the key marked 1 gives "&" without Shift.
    const digit = digitOf(event);
    if (handle(digit === null ? keyOf(event) : String(digit))) event.preventDefault();
  });
}

/** F presses the card's Check or fix the definition button, where the card shows one (PD1). */
function useFixKey(): void {
  useCardKeys((key) => {
    if (!isActionKey(key, 'fix')) return false;
    const button = document.querySelector<HTMLButtonElement>('.practice-content .practice-check-button:not(.practice-check-later)');
    button?.click();
    return button !== null;
  });
}

/** The reader's own note, under the definition on a card that shows one. */
function OwnNote({ note }: { note: string }): JSX.Element {
  return (
    <p class="practice-own-note">
      <span class="practice-own-note-label">Your note:</span> {note}
    </p>
  );
}

/** The answer row: Did not know and Knew it, two equal ordinary buttons (round B, S1): neither is the main one. */
function AnswerButtons({ onAnswer, given }: Pick<Answers, 'onAnswer'> & { given: boolean | undefined }): JSX.Element {
  // Back on a card with Previous, the button pressed before is marked as a pick is (.practice-given).
  const marked = (knew: boolean) => (given === knew ? ' practice-given' : '');
  return (
    <div class="practice-actions">
      <PreviousCard />
      <button type="button" class={'btn-secondary practice-missed' + marked(false)} aria-pressed={given === undefined ? undefined : given === false} title={`Press ${bothKeys('notKnown')}`} aria-keyshortcuts={bothShortcuts('notKnown')} onClick={() => onAnswer(false)}>
        Did not know <kbd>{keyLabel('notKnown')}</kbd>
        <Icon name="chevron-right" class="btn-arrow" />
      </button>
      <button type="button" class={'btn-secondary practice-knew' + marked(true)} aria-pressed={given === undefined ? undefined : given === true} title={`Press ${bothKeys('known')}`} aria-keyshortcuts={bothShortcuts('known')} onClick={() => onAnswer(true)}>
        Knew it <kbd>{keyLabel('known')}</kbd>
        <Icon name="chevron-right" class="btn-arrow" />
      </button>
    </div>
  );
}

/**
 * The room the card keeps for the answer (design rule 7): empty until the answer shows there, so that the card does
 * not move when it does. A tap anywhere on the card, or the band's main button, shows it.
 */
function AnswerRoom({ shown, children }: { shown: boolean; children: ComponentChildren }): JSX.Element {
  return <div class="practice-answer-room">{shown && <div class="practice-answer">{children}</div>}</div>;
}

/** The band before the answer shows (guidelines round GP4): its one main button, which says what it shows. */
function ShowButton({ hint, onShow }: { hint: string; onShow(): void }): JSX.Element {
  return (
    <div class="practice-actions">
      <PreviousCard />
      <button type="button" class="btn-primary practice-show" onClick={onShow}>
        {hint}
      </button>
    </div>
  );
}

/** What a pick card asks for: the band's group label and the line before a pick, and the language of words to pick. */
interface PickKind {
  /** The group's name for a screen reader: "Which definition?" */
  question: string;
  /** The line over the band before a pick: "Pick a definition first". */
  reason: string;
  /** The language of the choices, when they are words of the book's language (Choose): set in the book's typeface. */
  lang?: string;
}

const RECOGNISE_PICK: PickKind = { question: 'Which definition?', reason: 'Pick a definition first' };

/**
 * Three choices to pick from (Recognise: meanings; Choose: words); once one is picked, the right one and a wrong pick
 * are shown, and Next goes on. `children` is the card, given whether a pick was made.
 */
function PickCard({ kind, choices, right, behind, lang, onAnswer, onShown, children }: Answers & { kind: PickKind; choices: readonly string[]; right: string; behind: BehindChoices | undefined; lang: string; children(picked: boolean): ComponentChildren }): JSX.Element {
  // Back on the card with Previous: the pick made before, if it is still among the choices.
  const given = useContext(GivenAnswerContext);
  const [picked, setPicked] = useState<string | null>(() => (given?.picked !== undefined && choices.includes(given.picked) ? given.picked : null));
  const next = useRef<HTMLButtonElement>(null);
  // At Choose the card asks for the word: the book beside it must not show it (F1).
  useHidesAnswer(kind.lang !== undefined && picked === null);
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
      onAnswer(picked === right, picked);
      return true;
    }
    return false;
  });
  return (
    <>
      <div class="practice-card">
        {children(picked !== null)}
      </div>
      <ReasonLine reason={picked === null ? kind.reason : picked === right ? null : <WrongAnswerLine behind={behind?.get(picked)} picked={kind.lang ? 'word' : 'definition'} lang={lang} />} />
      {/* The answers in the bottom band, in the thumb's reach just above Next (shared parts SP5, drawing 13). */}
      <div class="practice-actions practice-actions-choices">
        <div class={`practice-choices${kind.lang ? ' practice-choice-words' : ''}`} role="group" aria-label={kind.question}>
          {choices.map((choice, i) => (
            <button
              key={choice}
              type="button"
              class={'practice-choice' + (kind.lang ? ' book-lang' : '') + (picked !== null && choice === right ? ' right' : picked === choice ? ' wrong' : '')}
              lang={kind.lang}
              aria-pressed={picked === choice}
              disabled={picked !== null && picked !== choice && choice !== right}
              onClick={() => pick(choice)}
            >
              <kbd>{i + 1}</kbd> <span class="practice-choice-text">{choice}</span>
              {/* The fill shows the right one, with no tick beside it (Ane, 10 Dec), and a cross the wrong one that was
                  picked (Ane, 28 Dec: readers took an outline for a hint or a choice). Both are said to a screen reader. */}
              {picked !== null && choice === right && <span class="visually-hidden"> (the right answer)</span>}
              {picked === choice && choice !== right && (
                <>
                  <Icon name="close" class="practice-choice-cross" />
                  <span class="visually-hidden"> (your answer, not right)</span>
                </>
              )}
            </button>
          ))}
        </div>
        <PreviousCard />
        <button ref={next} type="button" class="btn-primary practice-next" disabled={picked === null} onClick={() => picked !== null && onAnswer(picked === right, picked)}>
          Next <kbd>Enter</kbd>
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </div>
    </>
  );
}

/**
 * A Recognise card while its three definitions are looked for: the card as it will be, and the band already in the
 * shape of the three choices and a greyed Next, each choice a grey bar until they come. Before, the card stood in as a
 * recalled card whose button said "Show the definition" and then showed three choices to pick from (R23 tomas-4a);
 * now no button says what it will not do, and nothing in the band moves when the choices come. While it is undecided
 * whether there will be choices at all (use-session-cards.ts), the band keeps its room and shows neither.
 */
function RecogniseWaiting({ children, undecided }: { children: ComponentChildren; undecided: boolean }): JSX.Element {
  return (
    <>
      <div class="practice-card">{children}</div>
      <WaitingBand undecided={undecided} />
    </>
  );
}

/** The band of a card whose choices are looked for. `undecided`: it keeps its room, and only Previous is shown. */
function WaitingBand({ undecided }: { undecided: boolean }): JSX.Element {
  return (
    <>
      <ReasonLine reason={null} />
      <div class={`practice-actions practice-actions-choices${undecided ? ' practice-actions-undecided' : ''}`}>
        <div class="practice-choices practice-choices-waiting" aria-hidden="true">
          {[62, 48, 55].map((width) => (
            <span key={width} class="practice-choice-waiting hl-placeholder">
              <span class="hl-ph-line" style={{ width: `${width}%` }} />
            </span>
          ))}
        </div>
        <span class="visually-hidden" role="status">
          Looking up…
        </span>
        <PreviousCard />
        <button type="button" class="btn-primary practice-next" disabled>
          Next <kbd>Enter</kbd>
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </div>
    </>
  );
}

/**
 * A card whose answer is recalled: the band holds only the button that shows the answer (a tap of the card does the
 * same); once the answer shows in the card, Did not know and Knew it take that button's place, so the reader says how
 * it went only after checking (guidelines round GP4, finding 19). A swipe of the card answers only then too: right
 * Knew it, left Did not know.
 */
function Recall({ hint, front, answer, onAnswer, onShown, asksForWord = false }: Answers & { hint: string; front(shown: boolean): ComponentChildren; answer: ComponentChildren; asksForWord?: boolean }): JSX.Element {
  // Back on the card with Previous: the answer shows, and the button pressed before is marked.
  const given = useContext(GivenAnswerContext);
  const [shown, setShown] = useState(given !== null);
  useHidesAnswer(asksForWord && !shown);
  const swipeCard = useRef<HTMLDivElement>(null);
  useSwipe(swipeCard, (side) => onAnswer(side === 'right'), shown);
  // What was shown comes into view: a long sentence must not leave it below the card's fold, where showing it seemed
  // to do nothing (R22, Ruth). The word back in its sentence at Produce, else the answer under the line.
  useEffect(() => {
    if (!shown) return;
    const card = swipeCard.current;
    const shownPart = (asksForWord && card?.querySelector('.practice-mark')) || card?.querySelector('.practice-answer');
    if (card && shownPart && card.scrollHeight > card.clientHeight) shownPart.scrollIntoView?.({ block: 'nearest' });
  }, [shown]);
  const show = () => {
    if (shown) return;
    setShown(true);
    onShown();
  };
  useCardKeys((key) => {
    if (!shown) {
      // Space, Enter or 1 shows the answer; nothing is graded before it shows.
      if (key === ' ' || key === 'Enter' || key === '1') {
        show();
        return true;
      }
      return false;
    }
    // ← and → (or A and D), as Sort's Not sure and Know it (one key for one action everywhere, Ane 17 Dec); 1 and 2 as before.
    if (isActionKey(key, 'notKnown') || isActionKey(key, 'known') || key === '1' || key === '2') {
      onAnswer(isActionKey(key, 'known') || key === '2');
      return true;
    }
    return false;
  });
  return (
    <>
      {/* A tap anywhere on the card shows the answer. Once it shows, on a touch screen the card is also swiped (story
          SP13), as in Sort: the swipe is bound only then (the ref is set only then). */}
      <div ref={shown ? swipeCard : undefined} class="practice-card practice-swipe" onClick={show}>
        {shown && (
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
        <AnswerRoom shown={shown}>{answer}</AnswerRoom>
      </div>
      {shown ? <AnswerButtons onAnswer={onAnswer} given={given?.knew} /> : <ShowButton hint={hint} onShow={show} />}
    </>
  );
}

export interface WordCardProps extends Answers {
  lang: string;
  word: string;
  level: Level;
  /** The step shown: Recognise only with choices, Choose only with a Choose card, Produce only with a meaning (see PracticeView). */
  step: Step;
  /** At Recognise, still looked up: whether there will be choices is not known yet (CardShown.undecided). */
  undecided?: true | undefined;
  result: LookupResult | null;
  /** The three meanings at Recognise, the three words at Choose. */
  choices: readonly string[] | null;
  right: string | null;
  behind?: BehindChoices | undefined;
  /** At Choose: the card's sentence and answer, or null while they are looked for. */
  choose?: ChooseCard | null;
  findSentence: FindSentence;
  /** The language's name, for the hint at Produce ("Say the Spanish word to yourself"). */
  languageName: string;
  /** Label the card "Word": a session with phrases in it labels each card (round 5). */
  labelled: boolean;
  onSkip(): void;
  onRetry(): void;
  /** The reader picked another of the word's definitions in the Definitions sheet (PD4). */
  onPickDefinition(text: string, picked: DefinitionPicked): void;
}

/** The card of a word whose dictionary entry could not be read: try again, or go on without it. */
function OutOfReach({ word, level, lang, onSkip, onRetry }: Pick<WordCardProps, 'word' | 'level' | 'lang' | 'onSkip' | 'onRetry'>): JSX.Element {
  return (
    <>
      <div class="practice-card">
        <Headword word={word} level={level} lang={lang} />
        <p class="practice-note">Could not reach the dictionary. Check your internet connection, then try again or skip this word.</p>
      </div>
      <div class="practice-actions">
        <PreviousCard />
        <button type="button" class="btn-secondary btn-small practice-retry" onClick={onRetry}>
          Try again
        </button>
        <button type="button" class="btn-primary practice-skip" onClick={onSkip}>
          Skip
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </div>
    </>
  );
}

/** The definition a card asks for the word by, without the word: the saved one, and the partner its sentence prints. */
const askingFor = (word: string, entry: DictionaryEntry, lang: string) => withHidden(wholeMeaning(entry, lang) ?? word, [word, wordOfEntry(entry, word)]);

export function WordCard(props: WordCardProps): JSX.Element {
  const { lang, word, level, step } = props;
  const { text: sentence, searched, wordFound } = useCardSentenceSearch(word, lang, props.findSentence);
  // The sense that fits the sentence comes first already (PracticeView); the translation stands in when the dictionary has nothing.
  const translations = useSentenceTranslations(sentence ? splitAtWord(sentence, lang, (key) => standsFor(key, word, lang)) : null, lang);
  const result = props.result;
  const meant = result?.ok && hasMeanings(result.entry);
  const fromSentence = result !== null && !meant ? wordFromSentence(translations) : null;
  // The definition of the form in the sentence stands beside that form: "on purpose" is apposta, not apporre.
  const printed = result?.ok ? shownSense(result.entry)?.printed : undefined;
  const reading = readingShown(lang, printed ?? word, meant ? result.entry.definitions[0]?.text : undefined);
  // The word's parts come with the answer, never before it, where they would give it away (WP5, study C2).
  const shownParts = useWordParts(lang, word);
  const parts = shownParts && <WordPartsLine parts={shownParts} lang={lang} class="practice-parts" />;
  // Definitions the reader saw being waited for fade in where the grey bars stood (motion round 8, 3C).
  const arrived = useArrivesAfterWait(result === null);
  // The reader's own note on the word comes with the answer (R23 nina-4, jiwoo-10: "nonna = grandmother" was written,
  // and the card said only "No definition found."): in place of a definition when there is none, else under it.
  const note = useWordNote(lang, word);
  // At Produce the gap says which form it asks for, and the answer shows that form in its table (Ane, 10 Dec).
  const askedForm = useAskedForm(lang, word, step === PRODUCE ? sentence : null, result?.ok ? result.entry : null);
  useFixKey();
  /** The button that opens the Definitions sheet for the card's definition, as the card shows it now (PD1, PD2). */
  const checkButton = (wordHidden: boolean, answersShown: boolean, later = false) =>
    result?.ok && (
      <DefinitionCheckButton
        later={later}
        onOpen={() => openDefinitionCheck({ lang, word, entry: result.entry, sentence, wordHidden, answersShown, onPick: props.onPickDefinition })}
      />
    );
  if (result !== null && !result.ok && result.reason !== 'not-found' && !fromSentence) {
    return <OutOfReach word={word} level={level} lang={lang} onSkip={props.onSkip} onRetry={props.onRetry} />;
  }
  const definitions =
    result === null ? <CardPlaceholder /> : meant ? (
      <>
        <CardDefinitions lang={lang} entry={result.entry} hide={[]} />
        {note && <OwnNote note={note} />}
      </>
    ) : note ? (
      <p class="practice-def-main practice-own-note-main">{note}</p>
    ) : fromSentence ? (
      <p class="practice-def-main">
        <FromSentence text={fromSentence} />
      </p>
    ) : (
      <p class="practice-note">{NO_DEFINITION}</p>
    );
  const inSentence = (blank: boolean) =>
    // The word not found in its sentence leaves no gap: the sentence would show the answer, so it comes with it.
    sentence && blank && !wordFound ? null : sentence ? (
      <CardSentence text={sentence} word={word} lang={lang} level={level} blank={blank} hint={step === PRODUCE ? (askedForm?.hint ?? undefined) : undefined} />
    ) : (
      searched && <MissingSentenceLine word={word} lang={lang} level={level} blank={blank} />
    );
  const label = props.labelled && <p class="practice-kind">Word</p>;
  if (step === RECOGNISE && props.choices && props.right) {
    return (
      <PickCard kind={RECOGNISE_PICK} choices={props.choices} right={props.right} behind={props.behind} lang={lang} onAnswer={props.onAnswer} onShown={props.onShown}>
        {(picked) => (
          <>
            {label}
            <div class="practice-meaning-row">
              <Headword word={word} printed={printed} level={level} lang={lang} reading={reading} />
              {/* There before the pick, its room kept and nothing shown, so the card stays still when it comes. */}
              {checkButton(false, true, !picked)}
            </div>
            {inSentence(false)}
          </>
        )}
      </PickCard>
    );
  }
  // Still looked up: the choices are on their way (use-session-cards.ts, cardOf, gives Recognise without them only then).
  if (step === RECOGNISE && result === null) {
    return (
      <RecogniseWaiting undecided={props.undecided === true}>
        {label}
        <Headword word={word} printed={printed} level={level} lang={lang} reading={reading} />
        {inSentence(false)}
      </RecogniseWaiting>
    );
  }
  // A Choose card always looks like one (R21 C): the sentence with its gap leads, the meaning small under it, and the
  // three answers are words side by side, never the meanings' full-width rows of Recognise. While the word is still
  // looked up it waits with the gap, never showing the word it asks for.
  if (step === CHOOSE && result === null) return <ChooseWaiting>{label}</ChooseWaiting>;
  if (step === CHOOSE && result?.ok) {
    // The right word drops into the gap once a word is picked.
    const meaning = <p class="practice-choose-meaning">{askingFor(word, result.entry, lang)}</p>;
    const choose = props.choose ?? null;
    if (!choose || !props.choices || !props.right) return <ChooseWaiting meaning={meaning}>{label}</ChooseWaiting>;
    return (
      <PickCard kind={{ question: 'Which word?', reason: 'Choose a word first', lang }} choices={props.choices} right={props.right} behind={props.behind} lang={lang} onAnswer={props.onAnswer} onShown={props.onShown}>
        {(picked) => (
          <>
            {label}
            <CardSentence text={choose.sentence} word={word} lang={lang} level={level} blank={!picked} printed={choose.answer} />
            <div class="practice-meaning-row">
              {meaning}
              {checkButton(!picked, true)}
            </div>
            <PlacedMessage place="practice-card" itemKey={word} class="practice-card-message" />
          </>
        )}
      </PickCard>
    );
  }
  // A Produce card still looked up waits as a Produce card: the definition's place held, the sentence with its gap, and
  // Show the word where it will be. It fell through to Remember's card, which showed the word it asks for and then
  // turned into Produce under the reader's eyes (Ane, 10 Dec).
  if (step === PRODUCE && result === null) return <ProduceWaiting sentence={inSentence(true)}>{label}</ProduceWaiting>;
  if (step === PRODUCE && result?.ok) {
    // The meaning is the question; the word comes back into its sentence (or, without one, under the line).
    return (
      <Recall
        hint={SHOW_THE_WORD}
        asksForWord
        onAnswer={props.onAnswer}
        onShown={props.onShown}
        front={(shown) => (
          <>
            {label}
            <div class="practice-meaning-row">
              <p class="practice-meaning">{askingFor(word, result.entry, lang)}</p>
              {checkButton(!shown, false)}
            </div>
            {/* Without the word above it, the card says what a fix did under its question. */}
            <PlacedMessage place="practice-card" itemKey={word} class="practice-card-message" />
            {inSentence(!shown)}
            {sentence && (shown || wordFound) && <SentenceHint sentence={sentence} lang={lang} translations={translations} answered={shown} />}
          </>
        )}
        // Back in its sentence the word needs no headword, unless it has a reading to show (FS9) or was not found there.
        answer={
          <>
            {(!wordFound || reading) && <Headword word={word} printed={printed} level={level} lang={lang} reading={reading} message={false} />}
            {parts}
            {/* The tense or grid the gap asked for, the answer picked out: the other forms show what a different person or tense would have been. */}
            {askedForm && (
              <div class="practice-form-card">
                <FormCard found={askedForm.found} printed={askedForm.printed} lang={lang} />
              </div>
            )}
          </>
        }
      />
    );
  }
  return (
    <Recall
      hint={SHOW_THE_DEFINITION}
      onAnswer={props.onAnswer}
      onShown={props.onShown}
      front={(shown) => (
        <>
          {label}
          {/* The reading gives the answer away for a word in kanji: it shows with the meaning (fix story S8). */}
          <Headword word={word} printed={printed} level={level} lang={lang} reading={shown ? reading : undefined} wordClass={shown && result?.ok ? firstWordClass(result.entry) : undefined} />
          {inSentence(false)}
        </>
      )}
      answer={
        <>
          {arrived ? <div class="hl-arrived">{definitions}</div> : definitions}
          {checkButton(false, false)}
          {parts}
        </>
      }
    />
  );
}

/**
 * Produce's one hint (tense-hint round, Ane 10 Dec): under the sentence, a button that shows the whole sentence in
 * English, the word's own words picked out. It tells what the sentence means, never the ending, and grades nothing.
 * T presses it, as T translates the sentence in the word panel. Where this device has no translation ready, the translation line asks as it does elsewhere.
 */
function SentenceHint({ sentence, lang, translations, answered }: { sentence: string; lang: string; translations: SentenceTranslations | null; answered: boolean }): JSX.Element | null {
  const [open, setOpen] = useState(false);
  useCardKeys((key) => {
    // T, as the word panel's Translate the sentence (one key for one action everywhere, Ane 17 Dec).
    if (open || answered || !isActionKey(key, 'translate')) return false;
    setOpen(true);
    return true;
  });
  // A tap on the card shows the answer: the hint's own taps stay with it.
  const keep = (event: Event) => event.stopPropagation();
  // Once the word shows, a hint not asked for has nothing left to help with.
  if (!open && answered) return null;
  if (!open) {
    return (
      <button
        type="button"
        class="btn-secondary btn-small practice-hint-button"
        onClick={(event) => {
          keep(event);
          setOpen(true);
        }}
      >
        Show a hint <kbd>{keyLabel('translate')}</kbd>
      </button>
    );
  }
  if (translations) {
    return (
      <p class="practice-hint" lang={translations.to} dir="auto">
        {pickedOut(translations.whole, translations.own ?? [])}
      </p>
    );
  }
  return (
    <div class="practice-hint" onClick={keep}>
      <PhraseTranslation text={sentence} noun="sentence" language={lang} compact onResize={() => {}} />
    </div>
  );
}

/** The translation with the word's own words picked out: the run of them as one mark, else each where it stands whole. */
export function pickedOut(whole: string, own: readonly string[]): ComponentChildren {
  const words = own.filter((word) => word.trim() !== '').map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (words.length === 0) return whole;
  const run = new RegExp(`(?<![\\p{L}\\p{N}])(${words.join('\\s+')})(?![\\p{L}\\p{N}])`, 'iu');
  const pattern = run.test(whole) ? run : new RegExp(`(?<![\\p{L}\\p{N}])(${words.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  return whole.split(pattern).map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} class="practice-hint-word">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

/** The reader's note on a word (kept under its dictionary form, notes.ts), or null; read again when notes change. */
function useWordNote(lang: string, word: string): string | null {
  void notesVersion.value;
  useEffect(() => {
    void loadNotes(lang);
  }, [lang]);
  const text = notes.get(lang, word)?.trim();
  return text ? text : null;
}

/** A Produce card whose definition is on its way: nothing of the word it asks for shows, and Show the word waits. */
function ProduceWaiting({ sentence, children }: { sentence: ComponentChildren; children: ComponentChildren }): JSX.Element {
  useHidesAnswer(true);
  return (
    <>
      <div class="practice-card">
        {children}
        <div class="practice-meaning-row">
          <p class="practice-meaning hl-placeholder">
            <span class="visually-hidden">Looking up…</span>
            <span class="hl-ph-line" aria-hidden="true" style={{ width: '60%' }} />
          </p>
        </div>
        {sentence}
      </div>
      <div class="practice-actions">
        <PreviousCard />
        <button type="button" class="btn-primary practice-show" disabled>
          {SHOW_THE_WORD}
        </button>
      </div>
    </>
  );
}

/**
 * A Choose card while its sentence and words are looked for: a grey sentence with the gap already in it, and the
 * meaning under it once known; the book beside it already blurred.
 */
function ChooseWaiting({ meaning, children }: { meaning?: ComponentChildren; children: ComponentChildren }): JSX.Element {
  useHidesAnswer(true);
  return (
    <>
      <div class="practice-card">
        {children}
        <p class="practice-sentence practice-choose-waiting hl-placeholder" aria-hidden="true">
          <span class="hl-ph-line" style={{ width: '34%' }} /> <span class="practice-blank" /> <span class="hl-ph-line" style={{ width: '28%' }} />
        </p>
        {meaning}
      </div>
      {/* Without a fair choice of words the card becomes a Produce card, which has one button. */}
      <WaitingBand undecided />
    </>
  );
}

/** The word in its level's mark, answering tap and hold as in the book, and its reading when given. */
/** The card's word; it holds the card's message (what Undo takes back) unless the card says it under its question (`message` false). */
function Headword({ word, printed, level, lang, reading, wordClass, message = true }: { word: string; printed?: string | undefined; level: Level; lang: string; reading?: string | undefined; wordClass?: string | undefined; message?: boolean }): JSX.Element {
  return (
    // Direction from the language, not dir="auto": the word's own PanelWord carries dir="auto", and an auto parent skips
    // a child with its own dir, so it found no letters and fell back to left to right.
    <div class="practice-word book-lang" {...bookText(lang)}>
      {/* In the spelling the word list shows: a German noun with its capital (R23 sam-5: "schwester" here, "Schwester" there). */}
      <PanelWord word={word} level={level} lang={lang}>
        {shownForm(lang, printed ?? word)}
      </PanelWord>
      {reading && <span class="practice-reading"> · <Reading text={reading} /></span>}
      {wordClass && <span class="practice-word-class"> {wordClass}</span>}
      {message && <PlacedMessage place="practice-card" itemKey={word} class="practice-card-message" />}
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
  /** The reader's own note on it. */
  note: string | null;
  /** Where the definition came from, labelled beside it (PD1). */
  source?: DefinitionSource | null;
  /** The saved phrase, for the back of a card with no definition: "No translation yet", Get it and Add a definition (PD7). */
  row?: SavedPhrase | null;
  choices: readonly string[] | null;
  /** Set at Recognise while the definitions to choose from are still read. */
  waiting?: true | undefined;
  /** The right one of `choices`: its definition at Recognise, or the phrase itself when it is practised from a gap. */
  right?: string | null;
  behind?: BehindChoices | undefined;
  languageName: string;
}

/**
 * The words a pattern's Produce card asks for, hidden wherever its definition names them: the own words blanked in
 * this sentence, and the pattern's own words. Not in English, whose words an English definition uses anyway ("to").
 */
function askedWords(lang: string, pieces: readonly SentencePiece[] | null, row: SavedPhrase | null): string[] {
  if (!pieces || !row || !Array.isArray(row.words) || lang.toLowerCase().startsWith('en')) return [];
  const own = row.words.map((word) => word.replace(/^[-〜～]+|[-〜～]+$/gu, '')).filter((word) => /\p{L}/u.test(word));
  return [...new Set([...pieces.filter((piece) => piece.own).map((piece) => piece.text.trim()), ...own])];
}

/** A phrase's definition as the answer: where it is from, the button to check it (`children`), and the reader's own note. */
function PhraseAnswer({ translation, source, note, children }: Pick<PhraseCardProps, 'source' | 'note'> & { translation: string; children: ComponentChildren }): JSX.Element {
  return (
    <>
      <div class="practice-meaning-row">
        <p class="practice-translation">
          {translation}
          {source && <SourceLabel source={source} />}
        </p>
        {children}
      </div>
      {note && <OwnNote note={note} />}
    </>
  );
}

/** A saved phrase's card, labelled "Phrase", with one mark across its words; Produce blanks the whole phrase. */
export function PhraseCard(props: PhraseCardProps): JSX.Element {
  const { lang, text, level, step, translation, sentence } = props;
  // A phrase with no definition is practised from its sentence with a gap (PD7), decided as the card opens: a
  // definition got on its back is for the next time.
  // The phrase is marked or blanked where it stands whole in its sentence (phrase-in-sentence.ts); a grammar pattern's
  // name is never in a sentence, so it is only ever shown in one its words were found in (usePatternSentence).
  const isPattern = Array.isArray(props.row?.words) && isSavedPattern(props.row!);
  const placed = !isPattern && sentence !== null && phrasePlacesIn(sentence, text).length > 0;
  const [gap] = useState(() => !translation && placed);
  const reading = readingOf(text, lang);
  useFixKey();
  // A grammar pattern is practised in a sentence of the open book, its own words marked or blanked (17 Dec).
  const pieces = usePatternSentence(props.row ?? null);
  // At Produce the definition may not name the words asked for ("the word before 的 describes the word after it").
  const hiddenWords = askedWords(lang, pieces, props.row ?? null);
  // Its reading shows wherever the word's would: always at Recognise, once turned over at the other steps (FS9).
  const phrase = (withReading: boolean) => (
    <div class="practice-word book-lang practice-phrase" {...bookText(lang)}>
      {isPattern ? <PhraseName row={{ ...props.row!, text, level }} /> : <LevelMark level={level}>{text}</LevelMark>}
      {withReading && reading && <span class="practice-reading"> · <Reading text={reading} /></span>}
    </div>
  );
  const label = <p class="practice-kind">Phrase</p>;
  /** The button that opens the phrase's definition sheet, to check or fix it, as for a word (PhraseDefinitionSheet). */
  const checkButton = (later = false) => props.row && translation && <DefinitionCheckButton later={later} onOpen={() => props.row && openPhraseDefinitionCheck(props.row)} />;
  // A sentence the phrase or the pattern was not found in is left out: shown whole, it held the answer at Produce (break
  // test, 18 Dec 2026: a pattern whose words the language's analyser was not there to find).
  const inSentence = (blank: boolean) =>
    pieces ? (
      <PatternSentence pieces={pieces} lang={lang} level={level} blank={blank} />
    ) : placed ? <PhraseSentence text={sentence!} phrase={text} lang={lang} level={level} blank={blank} /> : null;
  const recognised = (picked: boolean) => (
    <>
      {label}
      <div class="practice-meaning-row">
        {phrase(true)}
        {checkButton(!picked)}
      </div>
      {inSentence(false)}
    </>
  );
  if (props.waiting) return <RecogniseWaiting undecided={false}>{recognised(false)}</RecogniseWaiting>;
  if (step === RECOGNISE && props.choices && translation) {
    return (
      <PickCard kind={RECOGNISE_PICK} choices={props.choices} right={props.right ?? translation} behind={props.behind} lang={lang} onAnswer={props.onAnswer} onShown={props.onShown}>
        {recognised}
      </PickCard>
    );
  }
  if (step === PRODUCE && translation) {
    return (
      <Recall
        hint={SHOW_THE_PHRASE}
        asksForWord
        onAnswer={props.onAnswer}
        onShown={props.onShown}
        front={(shown) => (
          <>
            {label}
            <div class="practice-meaning-row">
              <p class="practice-meaning">{withHidden(translation, shown ? [] : hiddenWords)}</p>
              {checkButton(!shown)}
            </div>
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
  // One step easier than recalling the gap (R21 D, priya-7): three phrases to pick the one that fills it; once picked,
  // the right one drops into the gap.
  if (gap && step === RECOGNISE && props.choices && props.right) {
    return (
      <PickCard kind={{ question: 'Which phrase?', reason: 'Pick a phrase first', lang }} choices={props.choices} right={props.right} behind={props.behind} lang={lang} onAnswer={props.onAnswer} onShown={props.onShown}>
        {(picked) => (
          <>
            <p class="practice-kind">Phrase: fill in the gap</p>
            {inSentence(!picked)}
          </>
        )}
      </PickCard>
    );
  }
  if (gap) {
    return (
      <Recall
        hint={SHOW_THE_PHRASE}
        asksForWord
        onAnswer={props.onAnswer}
        onShown={props.onShown}
        front={(shown) => (
          <>
            <p class="practice-kind">Phrase: fill in the gap</p>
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
      hint={SHOW_THE_DEFINITION}
      onAnswer={props.onAnswer}
      onShown={props.onShown}
      front={(shown) => (
        <>
          {label}
          {phrase(shown)}
          {inSentence(false)}
        </>
      )}
      answer={
        translation ? (
          <PhraseAnswer translation={translation} source={props.source} note={props.note}>
            {checkButton()}
          </PhraseAnswer>
        ) : (
          missingBack
        )
      }
    />
  );
}
