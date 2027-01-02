/**
 * Practice: a short warm-up for the pages ahead, or any of the reader's
 * words (stories P1 to P9, "Practice warm-up: stories").
 *
 * A session starts from the menu (StartChoice: a warm-up for the next pages
 * or any words, and how many) or from a chapter's end (warmUpRequest, which
 * starts it at once). Each word or phrase is shown at its step (StepCard:
 * Recognise, Remember, Choose or Produce) under a row of dots (SessionDots); only the
 * first answer in a session moves its step and its box (schedule.ts); a
 * missed one comes back three cards later, at most twice. The end screen
 * (SessionEnd) says what the session did. With "Let Practice move words between
 * levels" on (the default), a first answer moves the item's level when it
 * crosses a level's starting step (steps.ts, levelAfterAnswer), and the end
 * screen shows each move with a way to put it back; off, the end screen only
 * offers the next level up, for the reader to take.
 *
 * "My phrases" practises the saved phrases alone, all of them that weren't
 * known today, with the same cards and end screen (fix story FS4).
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { whenIdle } from '../../browser-turns';
import { loadParadigms } from '../../forms/paradigms';
import { phraseStore, phrasesVersion } from '../../phrases/store';
import type { FormMet } from '../../practice/form-rotation';
import { keepSession, lastChoice, rememberChoice } from '../../practice/sessions';
import { practicePhrases } from '../../practice/settings';
import { vocabulary } from '../../vocab/vocabulary';
import { packForPractice } from '../analysers';
import { bookWords, cardSentence, formsMet } from '../card-sentence';
import { firstChoice } from '../focus';
import { lastInput } from '../input-modality';
import { closePractice, language, levels, practiceRoundFrom, practiceRoundWords, practiceSource, vocabularyVersion } from '../state';
import { phraseIdOf } from '../../practice/items';
import { useReadyToShow } from '../use-ready-to-show';
import { MIN_WARM_UP, pagesAheadNow, practisedStarts, warmUpItems, warmUpRequest, type PagesAhead } from '../warm-up';
import { ChooseSession } from './practice/ChooseSession';
import { DefinitionsSheet } from './practice/DefinitionsSheet';
import { MakeSession, type MadeSession } from './practice/MakeSession';
import { PhraseDefinitionSheet } from './practice/PhraseDefinitionSheet';
import { PracticeFrame } from './practice/PracticeFrame';
import { PreviousCardAction, PreviousCardName } from './practice/PreviousCard';
import { RoundEnd } from './practice/RoundEnd';
import { SessionCard } from './practice/SessionCard';
import type { Source } from './practice/StartChoice';
import { GivenAnswerContext, useHidesAnswer } from './practice/StepCard';
import type { FindSentence } from './practice/card-parts';
import type { Run } from './practice/run';
import { StartWhenDone } from './practice/StartWhenDone';
import { practiceToday } from '../practice-today';
import { usePracticeItems } from './practice/use-practice-items';
import { useRunShown } from './practice/use-run-shown';
import { usePracticeRun, type NewSession } from './practice/use-practice-run';
import { useSessionCards } from './practice/use-session-cards';
import { CHOOSE_WORDS, PLACE_NAMES } from '../place-names';

interface Props {
  /** The time, injectable for tests. */
  now?: () => number;
  /** Where a card's sentence comes from (src/app/card-sentence.ts), injectable for tests. */
  sentenceFor?: FindSentence;
  /** The open book's words, for Choose's options (src/app/card-sentence.ts), injectable for tests. */
  bookWordsFor?: (language: string) => Promise<readonly string[]>;
  /** The forms of a word met in the chapters read, for Produce's rotating forms (src/app/card-sentence.ts), injectable for tests. */
  formsFor?: (word: string, language: string, warmUpTo?: number) => Promise<readonly FormMet[]>;
}

export function PracticeView({ now = Date.now, sentenceFor = cardSentence, bookWordsFor = bookWords, formsFor = formsMet }: Props) {
  const lang = language.value;
  const config = levels.value;
  vocabularyVersion.value;
  phrasesVersion.value;
  const starts = practisedStarts(config);
  const [request] = useState(() => warmUpRequest.peek()); // a warm-up asked for at a chapter's end starts at once
  // The words of the start page's round (practice-round.ts), taken once: it starts at once with exactly those.
  const [roundWords] = useState(() => (request ? null : practiceRoundWords.peek()));
  const [ahead, setAhead] = useState<PagesAhead | null>(request?.ahead ?? null);
  const [aheadRead, setAheadRead] = useState(request !== null);
  // Opened from Vocab while it lists My phrases: that session is chosen (FS4).
  const [asked] = useState(() => practiceSource.peek());
  // The last choice made here is chosen again (TP4); a first-time reader starts on the warm-up when there is one.
  const [remembered] = useState(() => lastChoice(lang) as Source | null);
  const [source, setChosenSource] = useState<Source>(request ? 'ahead' : roundWords ? 'any' : (asked ?? remembered ?? 'any'));
  /** The reader picks a row: chosen, and remembered for the next time Practice opens (TP4). */
  const setSource = (chosen: Source) => {
    setChosenSource(chosen);
    rememberChoice(lang, chosen);
  };
  // Before a session: the start, everything there is to practise (once today is done, when the start is another page),
  // or Choose words to practise (TP6).
  const [page, setPage] = useState<'start' | 'choose' | 'make'>('start');
  const [begun, setRun] = useState<Run | null>(null);

  const items = usePracticeItems({ lang, config, starts, ahead, now });
  const savedWords = items.saved.map((s) => s.word);
  const cards = useSessionCards({ lang, config, starts, savedWords, allPhrases: items.allPhrases, run: begun, sentenceFor, bookWordsFor, formsFor });
  const startsAtOnce = request !== null || roundWords !== null;
  const round = usePracticeRun({ lang, config, starts, ahead, now, savedWords, dueCountOf: items.dueCountOf, run: begun, setRun, startsAtOnce, cards });
  const run = useRunShown(begun, cards, startsAtOnce);
  const item = run?.session.queue[0];
  // It is shown once it is known what it opens on. On a session: what the first card asks, or the card came at half its
  // height with no button (the iPhone's films of 30 Dec 2026). On its start: the pages ahead, which are read a moment
  // after Practice opens, or their row was put in while it slid up.
  const ready = useReadyToShow(true, item === undefined ? aheadRead && !startsAtOnce : !cards.cardOf(item).undecided);
  const toStart = () => {
    setPage('start');
    round.toStart();
  };

  usePracticeData(lang, bookWordsFor);
  useEffect(() => {
    practiceSource.value = null;
    if (request) return;
    let live = true;
    void pagesAheadNow(lang).finally(() => live && setAheadRead(true)).then((found) => {
      if (!live || !found) return;
      setAhead(found);
      // The warm-up is the first choice only when the pages ahead have enough to practise, as at the chapter end: a new
      // reader who marked three words was offered "Warm up with 1 word" first (first-hour walk, 9 Dec).
      if (remembered === null && warmUpItems(found, levels.peek(), practicePhrases.peek() !== 'off', now()).length >= MIN_WARM_UP) setChosenSource((current) => (current === 'any' ? 'ahead' : current));
    });
    return () => void (live = false);
  }, [lang]);

  // From the start page's round, or a chapter's end with the size chosen there: start at once, before anything is drawn,
  // or the start's own "Choose words" stood beside Close for a picture.
  useLayoutEffect(() => {
    practiceRoundWords.value = null;
    if (roundWords && roundWords.length > 0) round.start({ source: 'any', size: roundWords.length, from: practiceRoundFrom.peek() === 'home' ? 'menu' : 'book', items: roundWords });
    if (!request) return;
    warmUpRequest.value = null;
    round.start({ source: 'ahead', size: request.size, from: 'book', items: request.items ?? items.itemsOf('ahead') });
  }, []);

  const practiceBox = useFocusOnCards(run !== null);
  // The book beside a running session stays hidden to its end, not flashing between cards (Ane, 18 Dec; StepCard).
  useHidesAnswer(run !== null);

  /** Save and start (TP6): kept on the start screen, chosen there, and its size kept as the next one. */
  function startMade(made: MadeSession): void {
    const session = keepSession(lang, made, items.builtIn);
    const chosen: Source = `session:${session.id}`;
    setSource(chosen);
    begin({ source: chosen, size: made.size, items: items.sessionItems(session) });
  }

  /** Start a session from the menu; afterwards Practice opens on its start again. */
  const begin = (session: Omit<NewSession, 'from'>) => round.start({ ...session, from: 'menu' });

  const close = closePractice;
  const done = practiceToday(lang, now()).done;
  const pageBefore = page === 'make' && done ? 'choose' : 'start';
  let body: JSX.Element;
  if (page === 'make' && !run) {
    body = <MakeSession config={config} levels={items.practisedLevels} lists={items.lists} lang={lang} available={(made) => items.sessionItems(made).length} onStart={startMade} />;
  } else if (page === 'start' && done && !run) {
    body = <StartWhenDone lang={lang} now={now} getReady={cards.getReady} onPractise={(words) => begin({ source: 'any', size: words.length, items: words })} onChoose={() => setPage('choose')} />;
  } else if (!run) {
    body = (
      <ChooseSession
        lang={lang}
        config={config}
        now={now}
        ahead={ahead}
        items={items}
        done={done}
        source={source}
        onSource={setSource}
        paused={round.paused}
        onResume={round.resume}
        getReady={cards.getReady}
        onStart={(chosen, size) => begin({ source: chosen, size, items: items.itemsOf(chosen) })}
        onMake={() => setPage('make')}
        onClose={close}
      />
    );
  } else if (item === undefined || phraseGone(lang, item)) {
    body = (
      <RoundEnd
        lang={lang}
        config={config}
        starts={starts}
        run={run}
        ahead={ahead}
        bookEnd={request?.bookEnd === true}
        now={now}
        movesLevels={items.movesLevels}
        itemsOf={items.itemsOf}
        recordOf={items.recordOf}
        pathOf={cards.pathOf}
        onPractiseMore={(more, count) => round.start({ source: run.source, size: count, from: 'menu', items: more })}
        onToStart={toStart}
        onClose={close}
      />
    );
  } else {
    body = <SessionCard lang={lang} config={config} run={run} item={item} cards={cards} onAnswer={round.grade} onSkip={round.skip} />;
  }

  return (
    <PracticeFrame
      title={run?.source === 'ahead' ? 'Warm-up' : page !== 'start' && !run ? CHOOSE_WORDS : PLACE_NAMES.practice}
      onClose={close}
      // At a session's end too, so that the button is where it was on the cards (Ane, 29 Dec, number 22).
      back={run && run.from === 'menu' ? { label: PLACE_NAMES.practice, onBack: toStart } : page !== 'start' && !run ? { label: pageBefore === 'choose' ? CHOOSE_WORDS : PLACE_NAMES.practice, onBack: () => setPage(pageBefore) } : null}
      ready={ready}
    >
      <div ref={practiceBox} class="practice" tabIndex={-1}>
        <PreviousCardAction.Provider value={round.back}>
          <PreviousCardName.Provider value={round.previousName}>
            <GivenAnswerContext.Provider value={round.given}>{body}</GivenAnswerContext.Provider>
          </PreviousCardName.Provider>
        </PreviousCardAction.Provider>
      </div>
      <DefinitionsSheet />
      <PhraseDefinitionSheet />
    </PracticeFrame>
  );
}

/** Whether the item is a phrase removed since the session took it. */
function phraseGone(lang: string, item: string): boolean {
  const id = phraseIdOf(item);
  return id !== null && !phraseStore.get(lang, id);
}

/** What the cards need, read as Practice opens, so that Start finds it ready. */
function usePracticeData(lang: string, bookWordsFor: (language: string) => Promise<readonly string[]>): void {
  useEffect(() => void vocabulary.load(lang), [lang]);
  useEffect(() => void packForPractice(lang), [lang]);
  // Produce's gap names the form it asks for from the form tables: fetched as Practice opens, so its first card has them.
  useEffect(() => void loadParadigms(lang), [lang]);
  useEffect(() => void phraseStore.load(lang).then(() => phrasesVersion.value++), [lang]);
  // The book's sentences and words, read as Practice opens, in slices, so that Start finds them ready instead of
  // reading the whole book after the press (2.6 s to the first card at 4x slower, 18 Dec).
  useEffect(() => void whenIdle().then(() => bookWordsFor(lang)).catch(() => {}), [lang]);
}

/**
 * A session opens with the focus on its cards, not on the close button where the dialog put it, so that Space or
 * Enter turns the first card over and never closes the session (fix story FS8). Returns the ref for the cards' box.
 */
function useFocusOnCards(running: boolean) {
  const practiceBox = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = practiceBox.current;
    if (running && box && !box.contains(document.activeElement)) box.focus({ preventScroll: true });
    // Back from a session to the start with a key (Escape, ‹ Practice): the keys start on the choice again, as on opening.
    else if (!running && box && document.activeElement === box && lastInput() === 'keyboard') firstChoice(box)?.focus({ preventScroll: true });
  }, [running]);
  return practiceBox;
}
