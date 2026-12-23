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
import { isActionKey, keyOf } from '../action-keys';
import { firstChoice } from '../focus';
import { lastInput } from '../input-modality';
import { loadParadigms } from '../../forms/paradigms';
import type { ComponentProps, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cachedEntry, peekDefinition, sourceOf } from '../../dictionary/definition-memory';
import { lookupWord } from '../../dictionary/lookup';
import { withCompoundEntry } from '../../dictionary/compound-entry';
import { displayLevel, type LevelConfig } from '../../levels/config';
import { type Readiness } from '../../practice/ahead';
import { placeRight, shortMeaning, threeChoices, wholeMeaning } from '../../practice/choices';
import { practiceDefinition, practiceGloss } from '../../practice/phrase-definition';
import { echoesWord, entryClass, ofClass, PHRASE_CLASS, type ClassedOption, type WordClass } from '../../practice/word-class';
import { choosesIn } from '../../practice/choose';
import { answerAtStep, answerCard, answeredToday, counts, dueParts, isReturn, knownToday, readyForKnown, skipCard, startSession, type PracticeRecord, type Session } from '../../practice/schedule';
import { practiceMovesLevels, practicePhrases, sessionSize, sizeAfterTimeAway, sizeCells, sizeCount, type PracticeSize } from '../../practice/settings';
import { ALL_STEPS, CHOOSE, PRODUCE, RECOGNISE, REMEMBER, WITHOUT_CHOOSE, levelAfterAnswer, stepAfter, stepNow, suggestion, type Step } from '../../practice/steps';
import { PHRASE_PRACTICE_KEY, prune, records, restoreRecord, saveRecord, type RecordsKey } from '../../practice/store';
import { forgetPaused, keepPaused, pausedRun, progressOf, type PausedRun } from '../../practice/paused';
import { phraseStore, phrasesVersion, type SavedPhrase } from '../../phrases/store';
import { isSavedPattern } from '../../phrases/chunks';
import { phrasePlacesIn } from '../../practice/phrase-in-sentence';
import { answerShown, practiceAnswered, practiceRoundDone } from '../../sound/feedback';
import { type DictionaryEntry, type Level, type LookupResult } from '../../types';
import { standsFor } from '../../vocab/stands-for';
import { entryFittingSentence, entryForSentence, entryWithPick, splitAtWord } from '../sentence-help';
import { forgetPick, pickedSense, pickSense } from '../sense-picks';
import { vocabulary } from '../../vocab/vocabulary';
import { shownForm } from '../../vocab/shown-forms';
import { reader } from '../book-reader';
import { bookWords, cardSentence, formIn, formsMet } from '../card-sentence';
import { whenIdle } from '../../browser-turns';
import { nextForm, withFormAnswer, type FormMet } from '../../practice/form-rotation';
import { findChooseCard, type ChooseCard } from '../choose-card';
import { formatCount } from '../format';
import { isRightToLeft } from '../../text/script';
import { language, languageName, levels, modal, practiceRoundWords, practiceSource, sayInPlace, vocabularyVersion } from '../state';
import { MIN_WARM_UP, itemsAhead, pagesAheadNow, phraseIdOf, phraseItem, practisedStarts, readinessOf, scopeOf, warmUpItems, warmUpRequest, type PagesAhead } from '../warm-up';
import { PracticeFrame } from './practice/PracticeFrame';
import { usePracticeItems } from './practice/use-practice-items';
import { PreviousCardAction, PreviousCardName } from './practice/PreviousCard';
import type { FindSentence } from './practice/card-parts';
import { SessionDots, type Dot } from './practice/SessionDots';
import { SessionEnd, type EndRow } from './practice/SessionEnd';
import { stripOf } from '../chapter-strip';
import { StartChoice, type OwnRow, type Source } from './practice/StartChoice';
import { MakeSession, type MadeSession } from './practice/MakeSession';
import { SessionName } from './practice/SessionName';
import { BUILT_IN_ID, keepSession, lastChoice, rememberChoice, removeSession } from '../../practice/sessions';
import { sessionName } from '../../practice/session-words';
import { LevelMark } from './LevelMark';
import { GivenAnswerContext, PhraseCard, WordCard, useHidesAnswer, type GivenAnswer } from './practice/StepCard';
import { DefinitionsSheet, type DefinitionPicked } from './practice/DefinitionsSheet';
import { PhraseDefinitionSheet } from './practice/PhraseDefinitionSheet';
import { NothingSaved } from './practice/NothingSaved';
import { definitionOf } from '../../phrases/definition';
import { forms } from '../../phrases/forms';

/** Whether the word's meaning a card would ask by, short or whole, is only the word itself (as printed or saved). */
function echoesItself(lang: string, target: string, entry: DictionaryEntry): boolean {
  const meanings = [shortMeaning(entry), wholeMeaning(entry)].filter((m): m is string => m !== null);
  return meanings.some((meaning) => echoesWord(meaning, target) || echoesWord(meaning, shownForm(lang, target)));
}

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

/** A session under way, and what the end screen needs from it. */
interface Run {
  session: Session;
  source: Source;
  /** Where it was started: a chapter's end, or the menu. */
  from: 'book' | 'menu';
  /** Each item's level when the session took it. */
  levels: Map<string, Level>;
  /** The step each answered card was shown at, in the order of session.log. */
  shownSteps: Step[];
  /** Each item's first answer: the step it was given at. */
  firstSteps: Map<string, Step>;
  /** What the reader knew of the pages ahead when it started, when there are pages ahead. */
  before: Readiness | null;
  /** The items whose level an answer moved (levelAfterAnswer), and the level it moved them to. */
  moved: Map<string, Level>;
}

/** A step of the session that Previous takes back: the run before it, and the record its answer replaced. */
interface Undo {
  run: Run;
  record: { item: string; key: RecordsKey | undefined; before: PracticeRecord | undefined } | null;
  /** The level the answer moved the item from, to put back. */
  level?: Level;
  /** How the card was answered, shown again when Previous goes back to it; none after a skip. */
  given?: GivenAnswer;
}

/** How many other saved words' cached meanings are read as wrong choices for Recognise: a fresh sample of the whole saved list each session (FS11). */
const POOL_WORDS = 80;

/**
 * How many of the open book's own words are read from this device's dictionary cache as more wrong choices: a new
 * reader with only a few saved words of a kind still gets Recognise, from words the book has and the dictionary
 * gave while reading (fetch-ahead caches the words on the pages read).
 */
const BOOK_POOL_WORDS = 200;

/** How many more "Practise 5 more" takes at a session's end (R21 D): a short break's worth. */
const MORE_SIZE = 5;

/** How long a card waits for its sentence's translation to choose the sense; after that it uses the dictionary's order. */
const FIT_WAIT_MS = 1500;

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

/**
 * The words of the start page's round (practice-round.ts), taken once: the session starts at once with exactly those
 * words, as a warm-up asked for from a chapter's end does. Null when Practice was opened another way.
 */
function useStartPageRound(warmingUp: boolean, begin: (words: readonly string[]) => void): readonly string[] | null {
  const [words] = useState(() => (warmingUp ? null : practiceRoundWords.peek()));
  useEffect(() => {
    practiceRoundWords.value = null;
    if (words && words.length > 0) begin(words);
  }, []);
  return words;
}

export function PracticeView({ now = Date.now, sentenceFor = cardSentence, bookWordsFor = bookWords, formsFor = formsMet }: Props) {
  const lang = language.value;
  const config = levels.value;
  vocabularyVersion.value;
  phrasesVersion.value;
  const starts = practisedStarts(config);
  const [request] = useState(() => warmUpRequest.peek()); // a warm-up asked for at a chapter's end starts at once
  const roundWords = useStartPageRound(request !== null, (words) => start('any', words.length, 'menu', words));
  const [ahead, setAhead] = useState<PagesAhead | null>(request?.ahead ?? null);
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
  // Make a session (TP6): its page, over the start screen.
  const [making, setMaking] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  // A session left halfway in this language, offered on the start screen (R16 P1); not when a warm-up was asked for.
  const [paused, setPaused] = useState<PausedRun | null>(() => (request || roundWords ? null : pausedRun(lang, now())));
  // What Previous takes back, the last answer or skip first.
  const [undos, setUndos] = useState<readonly Undo[]>([]);
  // The answer of the card Previous went back to, shown on it until it is answered again (Ane, 10 Dec).
  const [given, setGiven] = useState<GivenAnswer | null>(null);
  // Changes after each stored answer, so that what depends on the records is read again.
  const [, setAnswers] = useState(0); // Drawn again after each stored answer: the records change in place.
  const lookups = useRef(new Map<string, LookupResult | null>());
  // A warm-up's section: its cards' sentences may come from the pages it is for when the pages read have none (card-sentence.ts).
  const warmUpTo = useRef<number | undefined>(undefined);
  /** A card's sentence: from the pages read, or a warm-up's pages, never from further on (Ane, 10 Dec). */
  const findSentence: FindSentence = (word, language, signal) => sentenceFor(word, language, signal, warmUpTo.current);
  // Each word's Produce sentence this session, and the form of the word it asks for (form-rotation.ts): chosen once,
  // so that a card shown again in the session asks for the same form.
  const produceSentences = useRef(new Map<string, Promise<string | null>>());
  const askedForms = useRef(new Map<string, string>());
  /**
   * A Produce card's sentence: once the word has been answered right at Produce, a sentence with the form its turn has
   * come for, among the forms met in the chapters read (Ane, 10 Dec); before that, the card's usual sentence.
   */
  const findProduceSentence: FindSentence = (word, language) => {
    const kept = produceSentences.current.get(word);
    if (kept) return kept;
    // Not tied to one card's search: the choice is kept for the session, whatever happens to the card that asked.
    const signal = new AbortController().signal;
    const record = records(language)[vocabulary.levelWord(language, word)];
    const chosen = formsFor(word, language, warmUpTo.current)
      .catch(() => [])
      .then(async (met) => {
        const next = nextForm(met, record);
        const sentence = next ? next.sentence : await Promise.resolve(sentenceFor(word, language, signal, warmUpTo.current)).catch(() => null);
        const form = next?.form ?? (sentence && formIn(sentence, word, language));
        if (form) askedForms.current.set(word, form);
        return sentence;
      });
    produceSentences.current.set(word, chosen);
    return chosen;
  };
  /** Words whose picked definition waits for their card to move on (pickDefinition). */
  const heldPicks = useRef(new Set<string>());
  const pool = useRef<ClassedOption[]>([]);
  // The wrong choices still being read from this device: a Recognise card short of choices waits for them.
  const poolReading = useRef(0);
  // Each word's Choose card once found (null: none is fair, the card goes to Produce), or 'looking'.
  const chooseCards = useRef(new Map<string, ChooseCard | null | 'looking'>());
  const chooseSearch = useRef(new AbortController());
  useEffect(() => () => chooseSearch.current.abort(), []);
  const [, setLooked] = useState(0);

  useEffect(() => void vocabulary.load(lang), [lang]);
  // Produce's gap names the form it asks for from the form tables: fetched as Practice opens, so its first card has them.
  useEffect(() => void loadParadigms(lang), [lang]);
  useEffect(() => void phraseStore.load(lang).then(() => phrasesVersion.value++), [lang]);
  // The book's sentences and words, read as Practice opens, in slices, so that Start finds them ready instead of
  // reading the whole book after the press (2.6 s to the first card at 4x slower, 18 Dec).
  useEffect(() => void whenIdle().then(() => bookWordsFor(lang)).catch(() => {}), [lang]);
  useEffect(() => {
    practiceSource.value = null;
    if (request) return;
    let live = true;
    void pagesAheadNow(lang).then((found) => {
      if (!live || !found) return;
      setAhead(found);
      // The warm-up is the first choice only when the pages ahead have enough to practise, as at the chapter end: a new
      // reader who marked three words was offered "Warm up with 1 word" first (first-hour walk, 9 Dec).
      if (remembered === null && warmUpItems(found, levels.peek(), practicePhrases.peek() !== 'off', now()).length >= MIN_WARM_UP) setChosenSource((current) => (current === 'any' ? 'ahead' : current));
    });
    return () => {
      live = false;
    };
  }, [lang]);

  const { saved, allPhrases, withPhrases, levelOfWord, wordRecords, phraseRecords, recordOf, movesLevels, practisedPhrases, missedItems, practisedLevels, builtIn, lists, sessionOf, sessionItems, itemsOf, kept } = usePracticeItems({ lang, config, starts, ahead, now });

  /**
   * A session of the chosen source, as many items as the size chosen (5, 12, 20 or all of them) takes (R21 D), the
   * warm-up too; `items`, when given, are the items to take ("Practise 5 more" passes the ones still due).
   */
  /** How many of `items` are due (rule 9, dueParts): the rest of Words due today were never practised. */
  function dueCountOf(items: readonly string[]): number {
    return dueParts(items, recordOf, now()).due.length;
  }

  /** When the longest-waiting of the due items among `items` fell due. */
  function oldestDueOf(items: readonly string[]): number | null {
    let oldest: number | null = null;
    for (const item of dueParts(items, recordOf, now()).due) {
      const due = recordOf(item)!.due;
      if (oldest === null || due < oldest) oldest = due;
    }
    return oldest;
  }

  function start(chosen: Source = source, size: PracticeSize | number = sessionSize.value, from: 'book' | 'menu' = 'menu', items: readonly string[] = itemsOf(chosen)): void {
    // A new session takes the place of one left halfway.
    forgetPaused(lang);
    setPaused(null);
    const words = new Set(saved.map((s) => s.word));
    if (words.size > 0) prune(lang, words);
    const phrases = new Set(allPhrases.map((p) => p.id));
    if (phrases.size > 0) prune(lang, phrases, PHRASE_PRACTICE_KEY);
    lookups.current.clear();
    forgetChooseCards();
    produceSentences.current.clear();
    askedForms.current.clear();
    setUndos([]);
    warmUpTo.current = chosen === 'ahead' && ahead ? ahead.sectionIndex : undefined;
    // "All due" takes the items due, never those not practised yet (R22 lucia-1); a number takes that many.
    const due = chosen === 'any' ? dueCountOf(items) : items.length;
    const session = startSession(items, typeof size === 'number' ? sizeCount(size, items.length) : sizeCells(items.length, size, due).count);
    const itemLevels = new Map(session.queue.map((item) => [item, levelOfItem(item)]));
    setRun({ session, source: chosen, from, levels: itemLevels, shownSteps: [], firstSteps: new Map(), before: ahead ? readinessOf(ahead, config, now()) : null, moved: new Map() });
    lookAll(session.queue);
  }

  /** Go on with the session left halfway, from its next card; items no longer saved are left out. */
  function resume(kept: PausedRun): void {
    const stillSaved = (item: string) => {
      const id = phraseIdOf(item);
      return id !== null ? phraseStore.get(lang, id) !== undefined : vocabulary.level(lang, vocabulary.levelWord(lang, item)) !== 0 || saved.some((s) => s.word === item);
    };
    const session = { ...kept.session, queue: kept.session.queue.filter(stillSaved) };
    setPaused(null);
    lookups.current.clear();
    forgetChooseCards();
    produceSentences.current.clear();
    askedForms.current.clear();
    setUndos([]);
    warmUpTo.current = kept.source === 'ahead' && ahead ? ahead.sectionIndex : undefined;
    setRun({
      session,
      source: kept.source as Source,
      from: kept.from,
      levels: new Map(kept.levels as [string, Level][]),
      shownSteps: kept.shownSteps as Step[],
      firstSteps: new Map(kept.firstSteps as [string, Step][]),
      before: (kept.before as Readiness | null) ?? null,
      moved: new Map((kept.moved ?? []) as [string, Level][]),
    });
    lookAll(session.queue);
  }

  // Each answer keeps the session, so that closing practice or the page leaves it to go on with; its end forgets it.
  useEffect(() => {
    if (!run) return;
    if (run.session.queue.length === 0) return forgetPaused(lang);
    if (run.session.log.length === 0) return;
    keepPaused(lang, {
      session: run.session,
      source: run.source,
      from: run.from,
      levels: [...run.levels],
      shownSteps: run.shownSteps,
      firstSteps: [...run.firstSteps],
      before: run.before,
      moved: [...run.moved],
      at: now(),
    });
  }, [run]);

  // From a chapter's end: start at once, with the size chosen there.
  useEffect(() => {
    if (!request) return;
    warmUpRequest.value = null;
    start('ahead', request.size, 'book', request.items ?? itemsOf('ahead'));
  }, []);

  function levelOfItem(item: string): Level {
    const id = phraseIdOf(item);
    if (id === null) return levelOfWord(item);
    return displayLevel(config, phraseStore.get(lang, id)?.level ?? 0);
  }

  // Every word of the session is looked up when it starts, the first one in the foreground; the meanings of
  // other saved words already kept on this device are read too, as wrong choices at Recognise.
  function lookAll(items: readonly string[]): void {
    const words = items.filter((item) => phraseIdOf(item) === null);
    words.forEach((word, i) => look(word, false, i > 0));
    const savedWords = saved.map((s) => s.word);
    const others = shuffled(savedWords.filter((word) => !words.includes(word))).slice(0, POOL_WORDS);
    pool.current = [];
    poolReading.current = 0;
    readIntoPool(others);
    // The book's own words, the reader's saved ones apart, as more wrong choices of each kind (Ane, 10 Dec).
    const taken = new Set([...savedWords, ...words]);
    poolReading.current++;
    void Promise.resolve(bookWordsFor(lang))
      .then((book) => readIntoPool(shuffled(book.filter((word) => !taken.has(word))).slice(0, BOOK_POOL_WORDS)))
      .catch(() => {})
      .finally(poolReadDone);
  }

  /** Each word's definition kept on this device, with its word class, into the pool of wrong choices. */
  function readIntoPool(words: readonly string[]): void {
    const { source: dictionary } = sourceOf(lang);
    for (const word of words) {
      const entry = peekDefinition(lang, word);
      const meaning = entry && shortMeaning(entry);
      if (meaning) pool.current.push({ text: meaning, wordClass: entryClass(entry) });
      else if (!entry) {
        poolReading.current++;
        void cachedEntry(lang, word, dictionary)
          .then((cached) => {
            const found = cached && shortMeaning(cached);
            if (found) pool.current.push({ text: found, wordClass: entryClass(cached) });
          })
          .catch(() => {})
          .finally(poolReadDone);
      }
    }
  }

  /** One read into the pool done: once all are, a Recognise card waiting for its choices is drawn again. */
  function poolReadDone(): void {
    poolReading.current = Math.max(0, poolReading.current - 1);
    if (poolReading.current === 0) setLooked((n) => n + 1);
  }

  function forgetChooseCards(): void {
    chooseSearch.current.abort();
    chooseSearch.current = new AbortController();
    chooseCards.current.clear();
  }

  /** The word's Choose card: found, null when none is fair, or 'looking' while it is being looked for. */
  function chooseCardOf(word: string, entry: LookupResult | null | undefined): ChooseCard | null | 'looking' {
    const known = chooseCards.current.get(word);
    if (known !== undefined) return known;
    chooseCards.current.set(word, 'looking');
    const signal = chooseSearch.current.signal;
    const needs = { own: saved.map((s) => s.word), bookWords: bookWordsFor, findSentence, entry: entry?.ok ? entry.entry : null, signal };
    void findChooseCard(word, lang, needs)
      .catch(() => null)
      .then((found) => {
        if (signal.aborted) return;
        chooseCards.current.set(word, found);
        setLooked((n) => n + 1);
      });
    return 'looking';
  }

  function look(word: string, fresh = false, background = false): void {
    if (!fresh && lookups.current.has(word)) return;
    // Not the entry kept on this device at once: the card waits for the sense that fits its sentence, so that its
    // right answer does not change under the reader.
    lookups.current.set(word, null);
    setLooked((n) => n + 1);
    void lookupWord(lang, word, { fresh, background })
      // A compound without an entry of its own is practised by its parts' meanings ("country + road").
      .then((result) => withCompoundEntry(word, result))
      // The reader's own pick (from the word panel, or this card's Definitions sheet) goes before the sentence's fit.
      .then(async (result) => (result.ok ? { ...result, entry: entryWithPick(await fittedToCardSentence(word, result.entry), pickedSense(lang, word)) } : result))
      .then((result) => {
        lookups.current.set(word, result);
        setLooked((n) => n + 1);
      });
  }

  /**
   * The entry with the sense that fits the card's sentence first, so that every step asks and checks that sense:
   * Recognise's right answer, Choose, Produce and the definitions shown (的 in its sentence is the particle).
   */
  async function fittedToCardSentence(word: string, entry: DictionaryEntry): Promise<DictionaryEntry> {
    const sentence = await Promise.resolve(findSentence(word, lang, chooseSearch.current.signal)).catch(() => null);
    if (!sentence) return entry;
    const matches = (key: string) => standsFor(key, word, lang);
    const fitted = entryForSentence(entry, sentence, lang, matches);
    // The card does not wait long for it: the translation goes on in the background, for this word's next card. Until
    // then the sentence's own words choose where they can (我得走 asks 得 as "must", break test 18 Dec 2026).
    const byContext = entryFittingSentence(entry, null, splitAtWord(sentence, lang, matches)?.wordClass);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<DictionaryEntry>((resolve) => (timer = setTimeout(() => resolve(byContext), FIT_WAIT_MS)));
    return Promise.race([fitted, late]).finally(() => clearTimeout(timer));
  }

  const session = run?.session;
  const item = session?.queue[0];

  /** A printed word's dictionary form in this language, as far as this device knows it: tells a phrase's examples. */
  const formOfHere = (word: string) => forms.formOf(lang, word);

  /** The meanings of the round's cards other than `own`, with their classes: wrong choices only when nothing else is left (FS11). */
  function roundOptionsBesides(own: string): ClassedOption[] {
    const fromWords = [...lookups.current.entries()].flatMap(([word, result]): ClassedOption[] => {
      const meaning = word !== own && result?.ok ? shortMeaning(result.entry) : null;
      return meaning && result?.ok ? [{ text: meaning, wordClass: entryClass(result.entry) }] : [];
    });
    const fromPhrases = [...(run?.levels.keys() ?? [])].flatMap((target): ClassedOption[] => {
      const id = phraseIdOf(target);
      const translation = id !== null && target !== own ? practiceGloss(phraseStore.get(lang, id), formOfHere) : null;
      return translation ? [{ text: translation, wordClass: PHRASE_CLASS }] : [];
    });
    return [...fromWords, ...fromPhrases];
  }

  const roundMeaningsBesides = (own: string) => new Set(roundOptionsBesides(own).map((o) => o.text));

  /**
   * Wrong meanings for an item of class `wanted` whose meaning is `answer`: other saved words' meanings and the phrases'
   * translations, the round's own last; only those of the item's own kind (a noun's beside a noun, a phrase's beside a
   * phrase), none nearly the same as the answer, and none naming a letter or a symbol (Ane, 10 Dec).
   */
  function meaningsBesides(own: string, wanted: WordClass | null, answer: readonly string[]): string[] {
    const fromPhrases = allPhrases.flatMap((p): ClassedOption[] => {
      const definition = practiceGloss(p, formOfHere);
      return definition && phraseItem(p.id) !== own ? [{ text: definition, wordClass: PHRASE_CLASS }] : [];
    });
    return ofClass(wanted, [...pool.current, ...fromPhrases, ...roundOptionsBesides(own)], answer);
  }

  /** The three phrases offered for a gap phrase's gap: its own and two other saved phrases, or null with too few. */
  function gapChoices(id: string, target: string): { choices: string[]; right: string } | null {
    const row = phraseStore.get(lang, id);
    if (!row?.sentence || isSavedPattern(row) || phrasePlacesIn(row.sentence, row.text).length === 0) return null;
    // Not a grammar pattern's name: "ir a + infinitive" or "要……了" beside set phrases is no phrase that fills a gap.
    const others = allPhrases.filter((p) => p.id !== id && !isSavedPattern(p)).map((p) => p.text);
    const choices = threeChoices(row.text, others, target, new Set(), shownBefore(target));
    return choices ? { choices, right: row.text } : null;
  }

  /** How often the card was shown earlier in the session: a card that comes back shuffles its choices (FS11). */
  const shownBefore = (target: string) => session?.log.filter((entry) => entry.item === target).length ?? 0;

  /** The step an item is practised at now (steps.ts), before what the card can show is taken into account. */
  function stepOf(target: string): Step {
    const id = phraseIdOf(target);
    const level = levelOfItem(target);
    const start = starts.get(level);
    const first = start === undefined || start === 'off' ? RECOGNISE : start;
    if (id !== null) return stepNow(phraseRecords[id], level, first);
    return stepNow(wordRecords[vocabulary.levelWord(lang, target)], level, first);
  }

  /**
   * The steps an item climbs: a phrase, and a word in a language Choose can't serve yet, go from Remember straight to
   * Produce (stories CH3, CH4).
   */
  function pathOf(target: string): readonly Step[] {
    return phraseIdOf(target) === null && choosesIn(lang) ? ALL_STEPS : WITHOUT_CHOOSE;
  }

  /**
   * The card's step and choices as shown: Recognise needs three meanings; Choose a meaning and a fair Choose card
   * (while one is looked for, the card waits; without one it is Produce); Produce a meaning; else Remember.
   */
  function cardOf(target: string): CardShown {
    let step = stepOf(target);
    const id = phraseIdOf(target);
    const meaning = id !== null ? practiceGloss(phraseStore.get(lang, id), formOfHere) : (() => {
      const result = lookups.current.get(target);
      return result?.ok ? shortMeaning(result.entry) : null;
    })();
    const result = id === null ? lookups.current.get(target) : undefined;
    if (id === null && result === null) return { step, choices: null, right: null }; // still looking up
    // A word whose definition is only itself ("for": "for") is not asked by that definition: Remember shows its senses.
    if (id === null && result?.ok && echoesItself(lang, target, result.entry)) return { step: REMEMBER, choices: null, right: null };
    if (step === RECOGNISE) {
      const wanted = id !== null ? PHRASE_CLASS : result?.ok ? entryClass(result.entry) : null;
      // Every sense of the word, not only the one shown: a wrong option must mean none of them.
      const senses = result?.ok ? [...result.entry.definitions, ...(result.entry.lemmaDefinitions ?? [])].filter((d) => !d.formOf).map((d) => d.text) : [];
      const choices = meaning ? threeChoices(meaning, meaningsBesides(target, wanted, [meaning, ...senses]), target, roundMeaningsBesides(target), shownBefore(target)) : null;
      if (choices) return { step, choices, right: meaning };
      // Too few wrong choices of its kind so far, while more are read from this device: the card waits for them.
      if (id === null && meaning && poolReading.current > 0) return { step, choices: null, right: null, waiting: true };
      // A phrase with no definition is practised from its sentence's gap (PD7): at Recognise, one step easier than
      // recalling it, the gap comes with three of the reader's phrases to pick from (R21 D, priya-7).
      const gap = id !== null ? gapChoices(id, target) : null;
      return gap ? { step, choices: gap.choices, right: gap.right } : { step: REMEMBER, choices: null, right: null };
    }
    if (step === CHOOSE) {
      const found = id === null && meaning && pathOf(target).includes(CHOOSE) ? chooseCardOf(target, result) : null;
      if (found === 'looking') return { step, choices: null, right: null, choose: null };
      if (found) return { step, choices: placeRight(found.answer, found.others, target, shownBefore(target)), right: found.answer, choose: found };
      step = PRODUCE;
    }
    if (step === PRODUCE && !meaning && !(result?.ok ?? false)) return { step: REMEMBER, choices: null, right: null };
    return { step, choices: null, right: null };
  }

  const card = item !== undefined ? cardOf(item) : null;

  function grade(correct: boolean, picked?: string): void {
    if (!run || !session || item === undefined) return;
    const shownStep = card?.step ?? RECOGNISE;
    const firstSteps = new Map(run.firstSteps);
    const moved = new Map(run.moved);
    let record: Undo['record'] = null;
    let levelBefore: Level | undefined;
    if (counts(session)) {
      const id = phraseIdOf(item);
      const level = levelOfItem(item);
      const { step: next, passed } = stepAfter(shownStep, correct, pathOf(item));
      // The word's level may have moved to its dictionary form since the session started (a lookup found it to
      // be a form of another, and moveRecords moved its record): the answer goes where the level is now.
      const target = id ?? vocabulary.levelWord(lang, item);
      const key = id !== null ? PHRASE_PRACTICE_KEY : undefined;
      const before = records(lang, key)[target];
      const answered = answerAtStep(before, correct, now(), next, level, passed);
      // A word's answer at Produce is kept for the form it asked for, which picks the next form (form-rotation.ts).
      const form = id === null && shownStep === PRODUCE ? askedForms.current.get(item) : undefined;
      const after = form ? withFormAnswer(answered, before, form, correct) : answered;
      // The answer moves the level (Ane, 10 Dec), and the record keeps the step under the new level.
      const to = practiceMovesLevels.peek() ? levelAfterAnswer(config, starts, level, next, correct, passed && readyForKnown(after)) : null;
      saveRecord(lang, target, to === null ? after : { ...after, level: to }, key);
      record = { item: target, key, before };
      if (to !== null) {
        levelBefore = level;
        moved.set(item, to);
        void storeLevel(item, to);
      }
      firstSteps.set(item, shownStep);
      setAnswers((n) => n + 1);
    }
    practiceAnswered(correct);
    moveOn({ ...run, session: answerCard(session, correct), shownSteps: [...run.shownSteps, shownStep], firstSteps, moved }, { run, record, given: { knew: correct, ...(picked !== undefined && { picked }) }, ...(levelBefore !== undefined && { level: levelBefore }) });
  }

  function skip(): void {
    if (!run || !session || item === undefined) return;
    moveOn({ ...run, session: skipCard(session) }, { run, record: null });
  }

  /**
   * ‹ Practice, while a card is shown: back to Practice's start, to go on practising (Ane, 10 Dec: Close there took her
   * out of Practice). The session is kept, as on closing, and the start offers to go on with it. Only for a session
   * started there: a warm-up started from a chapter's end keeps Close, back to the book it came from (Ane, 10 Dec).
   */
  function toStart(): void {
    setRun(null);
    setUndos([]);
    setGiven(null);
    setPaused(pausedRun(lang, now()));
  }

  /** The word or phrase of the card Previous goes back to, as the reader sees it; null on the first card. */
  function previousName(): string | null {
    const item = undos.at(-1)?.run.session.queue[0];
    if (item === undefined) return null;
    const id = phraseIdOf(item);
    return id !== null ? (phraseStore.get(lang, id)?.text ?? null) : shownForm(lang, item);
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
      setAnswers((n) => n + 1);
    }
    const item = last.run.session.queue[0];
    if (last.level !== undefined && item !== undefined) void storeLevel(item, last.level);
    setUndos(undos.slice(0, -1));
    setGiven(last.given ?? null);
    setRun(last.run);
  }

  /** The next card, or the round's end, marked here inside the reader's tap (an iPhone vibrates only inside one). */
  /**
   * The reader picked the definition the word is practised with, in the card's Definitions sheet (story PD4): kept as
   * the word panel keeps it, and asked at once where the card only shows it (Produce, Remember). A card with answers to
   * pick from keeps its answers, and the next card of the word asks the pick (heldPicks). Undo puts back the pick and
   * the entry as they were.
   */
  function pickDefinition(word: string, text: string, { answersShown, wordHidden }: DefinitionPicked): void {
    const before = pickedSense(lang, word);
    const entryBefore = lookups.current.get(word);
    pickSense(lang, word, text);
    if (answersShown) heldPicks.current.add(word);
    else usePick(word);
    // Before Produce shows the word, the message must not name it.
    const said = wordHidden ? 'Practice now uses this definition.' : `Practice now uses this definition for ${shownForm(lang, word)}.`;
    sayInPlace('practice-card', word, said, async () => {
      if (before === null) forgetPick(lang, word);
      else pickSense(lang, word, before);
      heldPicks.current.delete(word);
      lookups.current.set(word, entryBefore ?? null);
      setLooked((n) => n + 1);
    });
  }

  /** The word's entry with the reader's pick first, from now on. */
  function usePick(word: string): void {
    const result = lookups.current.get(word);
    if (!result?.ok) return;
    lookups.current.set(word, { ...result, entry: entryWithPick(result.entry, pickedSense(lang, word)) });
    setLooked((n) => n + 1);
  }

  function moveOn(after: Run, undo: Undo): void {
    for (const word of heldPicks.current) usePick(word);
    heldPicks.current.clear();
    setUndos([...undos, undo]);
    setGiven(null);
    setRun(after);
    if (after.session.queue.length === 0 && after.session.answered.length > 0) practiceRoundDone();
  }

  // The warm-up is offered only when the pages ahead have words to practise (GP1); else any of the reader's words.
  const warmUpOffered = !run && ahead !== null && itemsOf('ahead').length > 0;
  const missedOffered = !run && missedItems().length > 0;
  const ownGone = (source.startsWith('session:') && sessionOf(source.slice('session:'.length)) === null) || (source.startsWith('list:') && !lists.some((list) => `list:${list.id}` === source));
  const shownSource: Source = (source === 'ahead' && !warmUpOffered) || (source === 'missed' && !missedOffered) || ownGone ? 'any' : source;
  const shownItems = run ? [] : itemsOf(shownSource);
  const available = shownItems.length;
  // Of them, the ones due (the rest never practised): said before Start, and what "All due" takes (R22 lucia-1).
  const dueShown = shownSource === 'any' ? dueCountOf(shownItems) : available;
  // The size the start screen shows: a first round of 5 after time away, for Words due today (sizeAfterTimeAway).
  const startSize = (chosen: Source): PracticeSize => (chosen === 'any' ? sizeAfterTimeAway(sessionSize.value, oldestDueOf(itemsOf(chosen))) : sessionSize.value);
  // Enter on the start screen presses Start: StartChoice's useEnterStarts (fix story S13).

  // A session opens with the focus on its cards, not on the close button where the dialog put it, so that Space or
  // Enter turns the first card over and never closes the session (fix story FS8).
  const practiceBox = useRef<HTMLDivElement>(null);
  const running = run !== null;
  // The book beside a running session stays hidden to its end, not flashing between cards (Ane, 18 Dec; StepCard).
  useHidesAnswer(running);
  useLayoutEffect(() => {
    const box = practiceBox.current;
    if (running && box && !box.contains(document.activeElement)) box.focus({ preventScroll: true });
    // Back from a session to the start with a key (Escape, ‹ Practice): the keys start on the choice again, as on opening.
    else if (!running && box && document.activeElement === box && lastInput() === 'keyboard') firstChoice(box)?.focus({ preventScroll: true });
  }, [running]);

  // Previous, at the start of the answer band (PreviousCard), goes back one card at a time and takes its answer back.
  // No message line names each answer (Ane, 10 Dec): the session's dots show how each card went.
  const canGoBack = run !== null && undos.length > 0;

  // P goes back to the previous card, as P goes to the previous word in the word panel (one key for one action
  // everywhere, Ane 17 Dec); Backspace too, as before.
  useEffect(() => {
    if (!canGoBack) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.key !== 'Backspace' && !isActionKey(keyOf(event), 'previous')) || event.ctrlKey || event.metaKey || event.altKey) return;
      if ((event.target as Element | null)?.closest('input, select, textarea')) return;
      event.preventDefault();
      back();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const close = () => (modal.value = null);
  let body: JSX.Element;
  if (making && !run) {
    body = <MakeSession config={config} levels={practisedLevels} lists={lists} lang={lang} available={(made) => sessionItems(made).length} onStart={startMade} />;
  } else if (!run || !session) {
    body =
      saved.length + allPhrases.length === 0 ? (
        <NothingSaved lang={lang} onClose={close} />
      ) : (
        <StartChoice
          lang={lang}
          source={shownSource}
          onSource={setSource}
          ahead={warmUpOffered && ahead ? aheadSummary(ahead, config, now()) : null}
          missed={missedOffered}
          mixesPhrases={withPhrases && allPhrases.length > 0}
          phrases={{ saved: allPhrases.length, knewToday: practisedPhrases.filter((p) => knownToday(phraseRecords[p.id], now())).length, reason: source === 'phrases' ? phrasesEmptyReason() : null }}
          available={available}
          due={dueShown}
          languageName={languageName(lang)}
          oldestDue={shownSource === 'any' ? oldestDueOf(shownItems) : null}
          own={ownRows()}
          onMake={practisedLevels.length > 0 ? () => setMaking(true) : undefined}
          onRemove={shownSource.startsWith('session:') && shownSource !== `session:${BUILT_IN_ID}` ? () => removeKept(shownSource.slice('session:'.length)) : null}
          onStart={() => start(shownSource, startSize(shownSource))}
          paused={paused && { ...progressOf(paused), source: paused.source as Source }}
          onResume={() => paused && resume(paused)}
        />
      );
  } else if (item === undefined || (phraseIdOf(item) !== null && !phraseStore.get(lang, phraseIdOf(item)!))) {
    body = endOf(run);
  } else {
    body = (
      <>
        <SessionDots dots={dotsOf(run)} rtl={isRightToLeft(lang)} />
        {cardFor(item, run)}
      </>
    );
  }

  /** The reader's own rows on the start screen (TP4): the built-in session with its first words, those they kept, then each list. */
  function ownRows(): OwnRow[] {
    const rows: OwnRow[] = [];
    if (builtIn) {
      const first = itemsOf(`session:${BUILT_IN_ID}`).filter((item) => phraseIdOf(item) === null);
      rows.push({
        value: `session:${BUILT_IN_ID}`,
        label: <SessionName pieces={sessionName(builtIn.words, builtIn.first)} config={config} lang={lang} />,
        // Its first four words in their highlight, so the reader sees what it will give (TP5).
        detail:
          first.length > 0 ? (
            <span class="practice-source-samples book-lang" lang={lang} aria-hidden="true">
              {first.slice(0, 4).map((word) => (
                <LevelMark key={word} level={levelOfWord(word)}>
                  {shownForm(lang, word)}
                </LevelMark>
              ))}
              {first.length > 4 && <span class="practice-source-more">…</span>}
            </span>
          ) : undefined,
      });
    }
    for (const one of kept) rows.push({ value: `session:${one.id}`, label: <SessionName pieces={sessionName(one.words, one.first)} config={config} lang={lang} /> });
    for (const list of lists) rows.push({ value: `list:${list.id}`, label: list.name, detail: <span class="practice-source-detail">Your list</span> });
    return rows;
  }

  /** Take a kept session off the start screen (TP6); the start screen goes back to the words due. */
  function removeKept(id: string): void {
    removeSession(lang, id);
    setSource('any');
  }

  /** Start and keep this session (TP6): kept on the start screen, chosen there, and its size kept as the next one. */
  function startMade(made: MadeSession): void {
    const session = keepSession(lang, made, builtIn);
    const chosen: Source = `session:${session.id}`;
    setSource(chosen);
    setMaking(false);
    start(chosen, made.size, 'menu', sessionItems(session));
  }

  /** Why My phrases has nothing to practise (FS4): none saved, all known today, or none at a practised level. */
  function phrasesEmptyReason(): string {
    if (allPhrases.length === 0) return `You have no saved phrases in ${languageName(lang)} yet.`;
    const today = practisedPhrases.filter((p) => knownToday(phraseRecords[p.id], now())).length;
    if (today > 0 && today === practisedPhrases.length) return today === 1 ? 'You knew your saved phrase today.' : `You knew all ${formatCount(today)} of your saved phrases today.`;
    return 'Your saved phrases are at levels that are not practised.';
  }

  function cardFor(target: string, current: Run): JSX.Element {
    const key = `${target}:${current.session.shown}`;
    const id = phraseIdOf(target);
    const shown = card!;
    if (id !== null) {
      const row = phraseStore.get(lang, id)!;
      return (
        <PhraseCard
          key={key}
          lang={row.language}
          text={row.text}
          level={displayLevel(config, row.level)}
          step={shown.step}
          translation={practiceDefinition(row, formOfHere)}
          source={definitionOf(row)?.source ?? null}
          row={row}
          sentence={row.sentence}
          note={row.note ?? null}
          choices={shown.choices}
          right={shown.right}
          languageName={languageName(lang)}
          onAnswer={grade}
          onShown={answerShown}
        />
      );
    }
    return (
      <WordCard
        key={key}
        lang={lang}
        word={target}
        level={levelOfWord(target)}
        step={shown.step}
        result={shown.waiting ? null : (lookups.current.get(target) ?? null)}
        choices={shown.choices}
        right={shown.right}
        choose={shown.choose ?? null}
        findSentence={shown.step === PRODUCE ? findProduceSentence : findSentence}
        languageName={languageName(lang)}
        labelled={withPhraseCards(current)}
        onAnswer={grade}
        onShown={answerShown}
        onSkip={skip}
        onRetry={() => look(target, true)}
        onPickDefinition={(text, picked) => pickDefinition(target, text, picked)}
      />
    );
  }

  /** Whether the session holds a phrase: its cards are labelled Word and Phrase, and its key names the two (round 5). */
  function withPhraseCards(current: Run): boolean {
    return [...current.levels.keys()].some((target) => phraseIdOf(target) !== null);
  }

  function dotsOf(current: Run): Dot[] {
    const { session: s } = current;
    const seen = new Set<string>();
    const done: Dot[] = s.log.map((entry, i) => {
      const again = seen.has(entry.item);
      seen.add(entry.item);
      return { step: current.shownSteps[i] ?? RECOGNISE, phrase: phraseIdOf(entry.item) !== null, state: entry.correct ? 'done' : 'missed', again };
    });
    const ahead: Dot[] = s.queue.map((target, i) => ({
      step: i === 0 && card ? card.step : cardOf(target).step,
      phrase: phraseIdOf(target) !== null,
      state: i === 0 ? 'now' : 'ahead',
      again: isReturn(s, i),
    }));
    return [...done, ...ahead];
  }

  /**
   * What "Practise 5 more" would take after `current` (R21 D): the items of the same source that are due (rule 9,
   * dueParts: never one not practised yet) and were not answered today nor in this session, so that a word missed today
   * waits for another day and "Nothing more due today" can come true. My phrases lists phrases not yet due too; those
   * are left out here.
   */
  function moreAfter(current: Run): string[] {
    const waiting = itemsOf(current.source).filter((item) => !current.session.answered.includes(item) && !answeredToday(recordOf(item), now()));
    return dueParts(waiting, recordOf, now()).due;
  }

  function endOf(current: Run): JSX.Element {
    const apartForms = new Set(vocabulary.apart(lang).flatMap((group) => group.forms));
    const rows: EndRow[] = current.session.answered.flatMap((target): EndRow[] => {
      const before = current.firstSteps.get(target);
      if (before === undefined) return [];
      const correct = !current.session.missed.includes(target);
      const id = phraseIdOf(target);
      const level = current.levels.get(target) ?? levelOfItem(target);
      const { step, passed } = stepAfter(before, correct, pathOf(target));
      // Known is offered once the word has passed Produce in a few sessions, so spaced repetition runs its course.
      const record = id !== null ? records(lang, PHRASE_PRACTICE_KEY)[id] : records(lang)[vocabulary.levelWord(lang, target)];
      // Moved by the answer (levelAfterAnswer), or else offered for the reader to take.
      const moved = current.moved.get(target) ?? null;
      const offer = correct && moved === null && !movesLevels ? (suggestion(config, starts, level, step, passed && readyForKnown(record))?.to ?? null) : null;
      // A form kept apart from its dictionary form is named as it is: its level is its own (R22 hana-5).
      const text = id !== null ? (phraseStore.get(lang, id)?.text ?? id) : apartForms.has(target) ? target : vocabulary.levelWord(lang, target);
      return [{ item: target, phrase: id !== null, text, lang, level, before, after: step, passed, correct, offer, moved }];
    });
    // The pages ahead before and after: for a warm-up, and for any session that practised words found there (FS7).
    // A session that did not start from the pages ahead names the book, as the reader did not choose those pages.
    const there = ahead && itemsAhead(ahead);
    const touchedAhead = there !== null && (current.source === 'ahead' || current.session.answered.some((target) => there.has(target)));
    const warmUp = current.before && ahead && touchedAhead ? { before: current.before, after: readinessOf(ahead, config, now()) } : null;
    const aheadDone = current.source === 'ahead' && ahead;
    // A warm-up for the pages ahead goes on into them. Any other session offers 5 more of the same while there are
    // some (R21 D); when there are none, it says so and ends with the frame's Close alone (CF9).
    const more = aheadDone ? [] : moreAfter(current);
    const moreCount = Math.min(MORE_SIZE, more.length);
    const atBookEnd = aheadDone && request?.bookEnd === true;
    const doneLabel = endButtonLabel(aheadDone ? (atBookEnd ? 'book-end' : current.from) : null, Boolean(ahead?.label), moreCount);
    const nothingDue = !aheadDone && moreCount === 0 && (current.source === 'any' || current.source === 'phrases');
    return (
      <SessionEnd
        rows={rows}
        summary={`You practised ${answeredText(current.session.answered)}. You got ${formatCount(current.session.answered.length - current.session.missed.length)} right and missed ${formatCount(current.session.missed.length)}.`}
        title={!atBookEnd && aheadDone && current.from === 'book' && ahead.label ? `Ready for ${ahead.label}` : nothingDue ? 'Nothing more due today' : 'Done for now'}
        scope={ahead ? `${scopeOf(ahead)}${current.source === 'ahead' ? '' : ` of ${ahead.book.title}`}` : ''}
        warmUp={warmUp}
        wordsIn={warmUp ? null : lang}
        doneLabel={doneLabel}
        onDone={() => {
          if (!aheadDone) return start(current.source, moreCount, 'menu', more);
          close();
          if (!atBookEnd && current.from === 'book' && reader.book.peek() === ahead.book) void reader.goTo({ sectionIndex: ahead.sectionIndex, fragment: null });
        }}
        onMore={
          aheadDone
            ? () => {
                setRun(null);
                setUndos([]);
              }
            : undefined
        }
        onLevel={(row, level) => void setItemLevel(row, level)}
      />
    );
  }

  /** The reader's choice on the end screen: the item's level, and its record's level, so that its step stays. */
  async function setItemLevel(row: EndRow, level: Level): Promise<void> {
    const id = phraseIdOf(row.item);
    if (id !== null) keepStep(lang, id, level, PHRASE_PRACTICE_KEY);
    else keepStep(lang, vocabulary.levelWord(lang, row.item), level);
    await storeLevel(row.item, level);
  }

  /** The item's level in the book: a phrase's, or a word's under the word its level belongs to. */
  async function storeLevel(item: string, level: Level): Promise<void> {
    const id = phraseIdOf(item);
    if (id !== null) {
      const phrase = phraseStore.get(lang, id);
      if (phrase) await phraseStore.put({ ...phrase, level: level as SavedPhrase['level'] });
      return;
    }
    await vocabulary.set(lang, [{ word: vocabulary.levelWord(lang, item), level }]);
  }

  return (
    <PracticeFrame
      title={run?.source === 'ahead' ? 'Warm-up' : making && !run ? 'Make a session' : 'Practice'}
      onClose={close}
      // At a session's end too (18 Dec): ‹ Practice stays above Close, so the end's buttons stand where the cards' did.
      back={run && run.from === 'menu' ? { label: 'Practice', onBack: toStart } : making && !run ? { label: 'Practice', onBack: () => setMaking(false) } : null}
    >
      <div ref={practiceBox} class="practice" tabIndex={-1}>
        <PreviousCardAction.Provider value={canGoBack ? back : null}>
          <PreviousCardName.Provider value={previousName()}>
            <GivenAnswerContext.Provider value={given}>{body}</GivenAnswerContext.Provider>
          </PreviousCardName.Provider>
        </PreviousCardAction.Provider>
      </div>
      <DefinitionsSheet />
      <PhraseDefinitionSheet />
    </PracticeFrame>
  );
}

/** A card as shown: its step, and at Recognise and Choose its three choices and the right one. */
interface CardShown {
  step: Step;
  choices: string[] | null;
  right: string | null;
  /** At Choose: the card's sentence and answer, or null while it is looked for. */
  choose?: ChooseCard | null;
  /** At Recognise: its wrong choices are still read from this device, so the card waits for them. */
  waiting?: true;
}

/** A copy of `items` in a new random order. */
function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/** A level the reader chose on the end screen keeps the step the session reached (a mark in the book starts it again). */
function keepStep(lang: string, item: string, level: Level, key?: RecordsKey): void {
  const record: PracticeRecord | undefined = (key ? records(lang, key) : records(lang))[item];
  if (record) saveRecord(lang, item, { ...record, level }, ...(key ? [key] : []));
}

/** The warm-up choice on the start screen: the book, which pages, and what the reader knows there. */
function aheadSummary(ahead: PagesAhead, config: LevelConfig, now: number): ComponentProps<typeof StartChoice>['ahead'] {
  return { title: ahead.book.title, scope: scopeOf(ahead), readiness: readinessOf(ahead, config, now), strip: stripOf(ahead.book, ahead.sectionIndex) };
}

/** What was practised, by kind: "3 words", "2 phrases" or "3 words and 2 phrases". */
export function answeredText(items: readonly string[]): string {
  const count = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`;
  const phrases = items.filter((item) => phraseIdOf(item) !== null).length;
  const words = items.length - phrases;
  const parts: string[] = [];
  if (words > 0 || items.length === 0) parts.push(count(words, 'word', 'words'));
  if (phrases > 0) parts.push(count(phrases, 'phrase', 'phrases'));
  return parts.join(' and ');
}
