/**
 * The end of a chapter (story Q13), under its last line, as part of the page
 * (nothing pops up over the text): an ornament and "End of chapter II", then
 * two cards in this order, each left out when it has nothing to do:
 *
 * - Mark the rest: "14 words in this chapter are still unknown." with "Mark
 *   them Known" and "Sort them now" under it. Mark them Known asks in the
 *   same card, "Mark 14 words as Known?", with "Mark 14 Known" and "Leave them
 *   unknown" where the two buttons were. Once they are marked, the card says
 *   where to look them over: Sort's "Marked all at once".
 *   Nothing reminds the reader.
 * - The warm-up for the next chapter (story P5): how much of it the reader
 *   knows, the 5, 12 or 20 choice and "Warm up with 5 words" (fewer when fewer wait, story M8). Shown only when
 *   the next chapter has at least MIN_WARM_UP saved words or phrases to practise.
 *
 * - A request waiting for a chapter end (story MA6): the storage note, the backup reminder or the Home Screen invite,
 *   one per chapter end, with its button and Not now.
 * - This reading session as one line with Open (story MA10), at the chapter ends after the first of a reading session,
 *   which shows it in full on top.
 *
 * "Go on to chapter III" follows, from the reader (reader.ts).
 *
 * In two steps (story SP5): first a calm page (the title, "3 words marked this evening", Previous chapter), with a button that
 * says what it opens (moreLabel) just above Go on; pressed, all of the above opens in place above it on a desk-toned sheet
 * and the button goes: nothing needs hiding again before going on (Ane, 17 Dec: "i dunno if we need the hide option
 * here and its instruction is a bit vague"). Go on stays where it was. The first chapter end a reader sees starts open.
 *
 * At the end of the book (story Q14, SP5), "Fin", "End of <title>" and two
 * plain sentences on how much of it the reader knew at its first opening and
 * today; under "Show your words and what’s next", the first page then and today, mark the
 * rest of the last chapter and the Learning words to practise; then "Choose
 * your next book", which opens the start page.
 *
 * It lives inside the book's shadow root (reader.ts places its row), so its
 * look is in book-theme.css.
 */
import { storyEdges, storyLastSection } from './story-range';
import { whileWorking } from './while-working';
import { signal, useSignal, type ReadonlySignal, type Signal } from '@preact/signals';
import { nearScreen } from './near-screen';
import type { ComponentChildren, JSX, RefObject } from 'preact';
import { createContext, Fragment, render } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { displayLevel } from '../levels/config';
import { pickSize, practicePhrases, sessionSize, sizeCells, sizeCount } from '../practice/settings';
import { phraseStore, phrasesVersion, type SavedPhrase } from '../phrases/store';
import { definitionOf } from '../phrases/definition';
import { entriesIn } from '../reader/parts';
import { appText } from '../reader/section-view';
import { sectionNoun, type ChapterEnd } from '../reader/reader';
import { KNOWN, UNKNOWN, type Book, type Level } from '../types';
import { vocabulary } from '../vocab/vocabulary';
import { closeBook } from './open-book';
import { markChapterKnown, type MarkedKnown } from './mark-chapter';
import { reader } from './book-reader';
import { Icon } from './components/Icon';
import { LevelBar, LevelShares, levelParts } from './components/LevelBar';
import { keptHere } from './kept-here';
import { sortBeforeReading, sortedIn, openSort } from './sort';
import { openBookCoverage } from './book-coverage';
import { bookStart, openBookWords } from './book-words';
import { formatCount, startLabel } from './format';
import { offPath } from './level-order';
import { middleLevels } from './known-words';
import { percentOf, shareInSentence, shareText } from '../percent';
import { shelf } from './shelf';
import { storiesLeft } from './reading-tracker';
import { storiesReadSaid } from './starter-books';
import { DefinitionText } from './components/BookPieces';
import { levelSample } from '../levels/sample';
import { shownForm } from '../vocab/shown-forms';
import { offerLabel, wordsNotPractisedToday } from './practice-offer';
import { bookKey, language, levels, messageAt, modal, openPracticeRound, panel, settledVocabularyVersion, undoInPlace, retryInPlace, vocabularyVersion, dismissPlaced } from './state';
import { phraseIdOf } from '../practice/items';
import { MIN_WARM_UP, nextChapter, readinessOf, warmUpItems, warmUpRequest, type PagesAhead } from './warm-up';
import { KnownShareBar } from './components/practice/KnownShareBar';
import { stripOf } from './chapter-strip';
import { titleOf } from './book-titles';
import { reducedMotion } from '../motion';
import { LISTED_WORDS, sittingMarks, sittingsOf, whenSaid, type Sitting } from '../diary/sittings';
import { answer, chapterEndReached, putAway, requestForChapterEnd, waitingRequests, type Request } from './requests';
import { bookIdOf, currentSitting, openDiary, sittings, phrasesOf } from './diary';
import { PanelWord } from './components/vocab/PanelWord';
import { PhraseName } from './components/vocab/PhraseName';
import { dateSaid, daysRead, daysReadSaid, levelsThen } from '../diary/then-levels';
import { firstPageOf, type PagePiece } from './first-page';
import type { StoryEdge } from './book-reading';
import { PanelTapHint } from './components/vocab/PanelTapHint';
import { UndoMarks } from './components/diary/UndoMarks';
import { useRowGloss } from './components/vocab/meaning';
import { undoLabel } from './message-words';
import { formsToAsk, leaveFormsApart, matchFormsAt } from './forms-apart';
import { bookText } from '../text/script';
import { useArrivesAfterWait } from './use-arrives-after-wait';
import { holdPlace } from './keep-under-finger';

/**
 * The book runs to the left (right-to-left text, vertical text): an arrow on the way on points left, as "Go on to … ←"
 * does, and one back points right (R23 youssef-15: an arrow on the way on pointed right in an Arabic book).
 */
const runsLeft = (): boolean => reader.rtl?.value === true || reader.vertical?.value === true;

/** Whether the chapter end drawn is near the screen; always, where no row is watched. */
const NearScreen = createContext<ReadonlySignal<boolean>>(signal(true));

/** How long after a change of levels the words still unmarked are counted again. */
const RECOUNT_MS = 400;

export function createChapterEnd(doc: Document): ChapterEnd {
  // HiLight's own text, in the app's direction and language whatever the book's (appText).
  const row = appText(doc.createElement('div'));
  row.classList.add('hl-chapter-end-row');
  return {
    row,
    show(sectionIndex) {
      render(
        sectionIndex === null ? null : (
          <NearScreen.Provider value={nearScreen(row)}>
            <ChapterEndBlock key={sectionIndex} sectionIndex={sectionIndex} />
          </NearScreen.Provider>
        ),
        row,
      );
    },
    part(box, at) {
      render(
        at === null ? null : (
          <NearScreen.Provider value={nearScreen(box)}>
            <PartEnd key={`${at.sectionIndex}:${at.part}`} {...at} />
          </NearScreen.Provider>
        ),
        box,
      );
    },
  };
}

/**
 * The end of one tale when several share a file (live round, 4 Dec: a book of tales showed one end, after the last):
 * the ornament, "End of" its title, and Mark the rest for its words. The warm-up and This sitting stay at the file's end.
 * Its card keeps its room while the words are counted, so that the text after it does not move.
 */
/**
 * The chapter end's one main button (round B, S1). A question a card asks (Mark them Known?, Undo the marks?) makes
 * its answer the main one; else Warm up or Practise them. The
 * cards count their open questions here, so that the others draw their buttons as ordinary ones meanwhile.
 */
const OpenQuestions = createContext<Signal<number> | null>(null);

/** Counts this card's question as open while it is asked. */
function useQuestion(asking: boolean): void {
  const open = useContext(OpenQuestions);
  useEffect(() => {
    if (!open || !asking) return;
    open.value++;
    return () => void open.value--;
  }, [asking, open]);
}

function PartEnd({ sectionIndex, part, label: heading }: { sectionIndex: number; part: number; label: string | null }): JSX.Element | null {
  const book = reader.book.peek();
  // A tale's heading may end in a full stop ("Una donnina.") or carry a note's mark ("LES TROIS OURS. [1]", Ines,
  // round SF8b), which read wrong inside a sentence.
  const label = heading?.replace(/\s*\[\d+\]/gu, '').replace(/[.:;,]+$/u, '').trim() || null;
  const unmarked = useUnmarked(part);
  if (!book) return null;
  const title = label ? `End of ${label}` : 'End of this part';
  return (
    <section class="hl-chapter-end hl-part-end" aria-label={title}>
      <EndOrnament />
      <p class="hl-end-title">
        {label ? (
          <>
            End of <bdi>{label}</bdi>
          </>
        ) : (
          title
        )}
      </p>
      {unmarked === null ? (
        <MarkRestCard count={null} section={sectionIndex} part={part} where="" />
      ) : (
        <MarkRest unmarked={unmarked} section={sectionIndex} part={part} where={label ? `in ${label}` : 'in this part'} />
      )}
    </section>
  );
}

function ChapterEndBlock({ sectionIndex }: { sectionIndex: number }): JSX.Element | null {
  const lang = language.value;
  const book = reader.book.peek();
  // Undefined while the chapter after this one is looked for; null at the end of the book.
  const [ahead, setAhead] = useState<PagesAhead | null | undefined>(undefined);
  useEffect(() => {
    if (!book) return;
    let live = true;
    void nextChapter(book, lang, sectionIndex).then((found) => live && setAhead(found));
    return () => {
      live = false;
    };
  }, [sectionIndex, lang]);
  const counted = useUnmarked();
  const questions = useSignal(0);
  // Drawn whole once the next chapter is found and the words are counted, and faded in when that took a while: before,
  // the title and the main button came first and the counts and the button under them popped in under them,
  // in a short chapter on screen (launch checklist F4, 20 Dec 2026).
  const waiting = ahead === undefined || counted === null;
  const arrived = useArrivesAfterWait(waiting);
  if (!book || waiting) return null;
  const unmarked = counted;
  // Pages before the story (a title page, a notice) have no chapter end: "End of <book>" stood under them (SP5).
  const edges = storyEdges.value;
  if (edges && edges.start !== 'file' && sectionIndex < edges.start.sectionIndex) return null;
  const noun = sectionNoun(book);
  // The book's end comes after the story's last chapter: credits or a licence may follow, to be read or not (RK3).
  const last = ahead === null || sectionIndex === storyLastSection(reader.sectionLengths.value, storyEdges.value);
  // A book of short stories is read in any order: the end of its last story is not the book's end while most of the
  // others wait ("The End" came after 4 of 29; simulated reader, 27 Dec 2026).
  const left = last ? storiesLeft(book) : null;
  if (last && !left) {
    return (
      <OpenQuestions.Provider value={questions}>
        <BookEnd book={book} sectionIndex={sectionIndex} unmarked={unmarked} noun={noun} arrived={arrived} />
      </OpenQuestions.Provider>
    );
  }
  // A section holding several chapters ends with its last one. A file too long to show at once is shown in parts
  // (epub/long-files.ts): a part that the next one goes on from ends no chapter, so it says which part it was.
  const part = book.partOf?.(sectionIndex) ?? null;
  const partEnd = part && part.number < part.of ? `End of part ${part.number} of ${part.of}` : null;
  const here = partEnd ? null : (entriesIn(book.toc, sectionIndex).at(-1)?.label ?? null);
  return (
    <OpenQuestions.Provider value={questions}>
      <section class={arrived ? 'hl-chapter-end hl-arrived' : 'hl-chapter-end'} aria-label={partEnd ?? (here ? `End of ${here}` : `End of this ${noun}`)}>
        <EndOrnament />
        <p class="hl-end-title">
          {partEnd ?? (here ? (
            <>
              End of <bdi>{here}</bdi>
            </>
          ) : (
            `End of this ${noun}`
          ))}
        </p>
        {left && <p class="hl-end-sub">{storiesReadSaid(left)}</p>}
        <EndSteps
          place={markRestKey(sectionIndex)}
          more={hasMore(sectionIndex, unmarked, ahead)}
          label={moreLabel(sectionIndex, unmarked)}
          lead={
            <>
              <SittingCount />
              <MarkedHere />
              {sectionIndex > 0 && (
                <button type="button" class="hl-end-button hl-end-previous" tabIndex={-1} onClick={whileWorking(() => reader.previousSection())}>
                  <Icon name={runsLeft() ? 'chevron-right' : 'chevron-left'} size={18} />
                  Previous {noun}
                </button>
              )}
            </>
          }
          main={
            left ? (
              <button type="button" class="hl-end-button hl-end-primary" tabIndex={-1} onClick={() => (panel.value = 'toc')}>
                Choose another story
              </button>
            ) : undefined
          }
        >
          <WordsInBook />
          <ThisSitting section={sectionIndex} />
          <MarkRest unmarked={unmarked} section={sectionIndex} where={`in this ${noun}`} />
          <FormsApartCard section={sectionIndex} />
          {/* Go on to … under the chapter end is its main button (R18, Q4): Warm up is one of the others. */}
          {ahead && <WarmUpCard ahead={ahead} main={false} />}
          <RequestCard />
          <ThisSittingLine section={sectionIndex} />
        </EndSteps>
      </section>
    </OpenQuestions.Provider>
  );
}

/**
 * How much of the book the reader knows, in colours and in numbers (Ane, 27 Dec 2026). Its room is kept while the book
 * is counted, as if it had words at every level: with room for Known alone, the shares took a line more a second later, and
 * the top of what the reader had just opened went under the book's name (30 Dec 2026). What is under it stays still when
 * the room was not right. The bar is filled from the left in every book, as the English
 * under it is read, so that each share stands under its own piece. A reader who has marked no word yet does not get it:
 * "0% Known, 100% Unknown" says nothing, and it moved "Go on to …" off a laptop's screen at the first chapter end.
 */
function WordsInBook(): JSX.Element | null {
  vocabularyVersion.value;
  const coverage = openBookCoverage();
  const card = useKeptStillBelow(coverage !== null);
  if (coverage?.total === 0 || !hasMarkedWords(language.value)) return null;
  const parts = levelParts(coverage ?? { total: 100, shares: levels.value.map(({ id }) => ({ level: id, words: 10 })) });
  return (
    <div ref={card} class="hl-end-card hl-words-in-book" role="group" aria-label="Words in this book" style={coverage ? undefined : { visibility: 'hidden' }}>
      <p class="hl-end-head">Words in this book</p>
      <LevelBar parts={parts} dir="ltr" />
      <LevelShares parts={parts} />
    </div>
  );
}

/**
 * The first chapter end the reader saw with its words open (SP5): every other chapter end starts closed; that one keeps
 * opening, so that a reload shows it as it was.
 */
const OPENED_KEY = 'hilight-chapter-end-seen';

function seenOpenBefore(place: string): boolean {
  try {
    const first = localStorage.getItem(OPENED_KEY);
    return first !== null && first !== place;
  } catch {
    return false;
  }
}

function noteSeenOpen(place: string): void {
  try {
    if (localStorage.getItem(OPENED_KEY) === null) localStorage.setItem(OPENED_KEY, place);
  } catch {
    // Private mode: the next chapter end opens again.
  }
}

/**
 * The button says what opens there. "Show your words and what’s next" came up where no words were marked, and readers
 * looked for "Mark them Known" and did not find it behind "what’s next" (interviews, 24 Dec 2026). "Mark the rest" left
 * them asking "as what?", and most thought that the press marked the words (27 Dec 2026).
 */
function moreLabel(section: number, unmarked: number): string {
  const own = showsOwnWords(section) ? sittingNow() : null;
  if (unmarked === 0) return own ? 'Show what you marked' : 'Show more';
  const rest = `the ${unmarked === 1 ? 'unknown word' : `${formatCount(unmarked)} unknown words`}`;
  return own ? `See your ${countSaid(own)} and mark or check ${rest}` : `Mark or check ${rest}`;
}

/** "3 words", "2 phrases" or "3 words and 1 phrase": what the reader marked in the sitting. */
const countSaid = (sitting: Sitting): string => markedCounts(sitting).map(({ n, noun }) => `${formatCount(n)} ${noun}`).join(' and ');

/** Whether what opens there shows words or phrases the reader marked. */
function showsOwnWords(section: number): boolean {
  const sitting = sittingNow();
  return sitting !== null && inFullHere(sitting, section) && markedAnything(sitting);
}

/** Whether the chapter end has anything to show under its button (moreLabel). */
function hasMore(section: number, unmarked: number, ahead: PagesAhead | null): boolean {
  const sitting = sittingNow();
  // The reading session's card, or its one line at a later chapter end (a session with words only looked up has no card).
  if ((sitting && (markedAnything(sitting) || !inFullHere(sitting, section))) || unmarked > 0 || requestForChapterEnd.value) return true;
  if (formsToAsk(language.value).length > 0) return true;
  if (markedHereFor(section) !== null) return true;
  return ahead !== null && warmUpItems(ahead, levels.value, practicePhrases.value !== 'off', Date.now()).length >= MIN_WARM_UP;
}

/** Whether any word of the language has a level. */
function hasMarkedWords(lang: string): boolean {
  for (const _ of vocabulary.eachSaved(lang)) return true;
  return false;
}

/**
 * The chapter end in two steps (story SP5): first a calm page, its lead under the title, with a button that says
 * what it opens above the main button; pressed, what was marked and the offers open in place above it and the button
 * goes, with no way to hide them again (Ane, 17 Dec). The main button stays where it was, so a second tap where the
 * finger was does not go on to the next chapter. The very first chapter end the reader sees starts open.
 */
function EndSteps({ place, lead, more, label, children, main }: { place: string; lead: JSX.Element; more: boolean; label: string; children: ComponentChildren; main?: JSX.Element }): JSX.Element {
  const [open, setOpen] = useState(() => !seenOpenBefore(place));
  const band = useRef<HTMLDivElement>(null);
  const opened = useRef<HTMLDivElement>(null);
  const before = useRef<number | null>(null);
  const shown = open && more;
  // Seen open: what opened came into view (the band can be empty once open, and an empty band is not drawn).
  const seen = useSeen(() => noteSeenOpen(place), shown);
  useLayoutEffect(() => {
    const top = before.current;
    before.current = null;
    const goOn = band.current && goOnAfter(band.current);
    if (top === null || !goOn) return;
    keepAt(goOn, top);
    // What opened grows up from the button: taller than the room above it, its top went under the book's title
    // (Ane, 10 Dec), so its top is brought into view, even though the button then moves down.
    if (opened.current) showTopOf(opened.current);
  }, [open]);
  return (
    <>
      {!shown && <div class="hl-end-lead">{lead}</div>}
      {shown && (
        <div
          ref={(el) => {
            opened.current = el;
            seen.current = el;
          }}
          class="hl-end-open"
        >
          {children}
        </div>
      )}
      <div ref={band} class="hl-end-band">
        {more && !shown && (
          <button
            type="button"
            class="hl-end-button hl-end-toggle"
            tabIndex={-1}
            aria-expanded={false}
            onClick={() => {
              const goOn = band.current && goOnAfter(band.current);
              before.current = goOn ? goOn.getBoundingClientRect().top : null;
              setOpen(true);
            }}
          >
            {label}
          </button>
        )}
        {main}
      </div>
    </>
  );
}

/**
 * What scrolls the end up and down: in vertical text the end's own strip (book-theme.css), else the book's scroller
 * around the book's shadow root.
 */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  const end = element.closest<HTMLElement>('.hl-chapter-end');
  if (end && getComputedStyle(end).overflowY === 'auto') return end;
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host.closest<HTMLElement>('.epub-scroller') : element.closest<HTMLElement>('.epub-scroller');
}

/** The room left above something brought into view at the top of the book's screen. */
const TOP_ROOM = 16;

/** Scroll the book, when the element's top is above the screen, so that its top is in view. */
function showTopOf(element: HTMLElement): void {
  const scroller = scrollerOf(element);
  if (!scroller) return;
  const above = scroller.getBoundingClientRect().top + TOP_ROOM - element.getBoundingClientRect().top;
  if (above > 0) scrollTo(scroller, scroller.scrollTop - above);
}

/**
 * The main button after the band: "Choose your next book" inside it at the book's end; at a chapter end, the reader's
 * "Go on to …" row just after the end (chapter-rows.ts).
 */
function goOnAfter(band: HTMLElement): HTMLElement | null {
  const main = band.querySelector<HTMLElement>(':scope > :not(.hl-end-toggle)');
  if (main) return main;
  const row = band.closest('.hl-chapter-end-row')?.nextElementSibling;
  return row instanceof HTMLElement && !row.hidden ? row : null;
}

/** Scroll the book so that the element is back where its top was (press in place). */
function keepAt(element: HTMLElement, top: number): void {
  const scroller = scrollerOf(element);
  if (!scroller) return;
  scrollTo(scroller, scroller.scrollTop + element.getBoundingClientRect().top - top);
}

/**
 * For a part whose text arrives later: when it does (`arrived`) and the part has another height, what is under it stays
 * where it is on screen, so that a button there is not moved from under a finger. Where the part is in the lower half of the screen or under
 * it, the reader is still at the text above, which stays instead.
 */
function useKeptStillBelow(arrived: boolean): RefObject<HTMLDivElement | null> {
  const part = useRef<HTMLDivElement>(null);
  const height = useRef<number | null>(null);
  useLayoutEffect(() => {
    const element = part.current;
    const scroller = element && scrollerOf(element);
    const before = height.current;
    if (!scroller || before === null) return;
    const screen = scroller.getBoundingClientRect();
    const isReadingTheEnd = element.getBoundingClientRect().top < screen.top + screen.height / 2;
    if (isReadingTheEnd) scrollTo(scroller, scroller.scrollTop + element.offsetHeight - before);
  }, [arrived]);
  // After every drawing, not only the first: the part can be drawn long after the page (with the reader's first mark).
  useLayoutEffect(() => {
    height.current = part.current?.offsetHeight ?? null;
  });
  return part;
}

/**
 * Scroll to a place, never past either end. Safari on the iPhone takes a scroll past the end, where other browsers stop
 * at it: the end's opened part hidden, the button kept under the finger asked for a place the page no longer reached,
 * and the screen showed the space after the book (scroll-range.ts).
 */
function scrollTo(scroller: HTMLElement, top: number): void {
  scroller.scrollTop = Math.min(Math.max(0, top), Math.max(0, scroller.scrollHeight - scroller.clientHeight));
}

/**
 * "3 words and 1 phrase marked this evening", under the chapter end's title while its words are not shown (SP5, step 1). The reading is
 * named as History names it, by the part of the day it began in (R21 B, kasia-14: "this reading session" ran on across
 * a reopen, which did not match the reader's idea of one).
 */
function SittingCount(): JSX.Element | null {
  const sitting = sittingNow();
  if (!sitting) return null;
  const counts = markedCounts(sitting);
  if (counts.length === 0) return null;
  return (
    <p class="hl-end-sub">
      {counts.map(({ n, noun }, i) => (
        <Fragment key={noun}>
          {i > 0 && ' and '}
          <b class="hl-end-count">{formatCount(n)}</b> {noun}
        </Fragment>
      ))}{' '}
      marked {whenSaid(sitting.start)}
    </p>
  );
}

/** At most this many of the marked words stand under the title: two short lines on a phone. */
const WORDS_UNDER_TITLE = 6;

/**
 * The words marked in this reading, the newest first and those now Known last, and a button that practises the others
 * (27 Dec 2026: of three drawings, five of nine simulated readers put the one with the words first).
 */
function MarkedHere(): JSX.Element | null {
  const sitting = sittingNow();
  if (!sitting) return null;
  const { rows, known } = splitKnown(sitting);
  // Nothing but Known words (a chapter's rest marked at once) is no list of words to learn.
  if (rows.length === 0) return null;
  const words = [...rows.reverse(), ...known.reverse()];
  return (
    <>
      <p class="hl-end-words" {...bookText(sitting.language)}>
        {words.slice(0, WORDS_UNDER_TITLE).map((word) => (
          <PanelWord key={word} word={word} level={vocabulary.level(sitting.language, word)} lang={sitting.language} opens>
            {shownForm(sitting.language, word)}
          </PanelWord>
        ))}
        {words.length > WORDS_UNDER_TITLE && (
          <span class="hl-end-words-more" dir="ltr">
            and {formatCount(words.length - WORDS_UNDER_TITLE)} more
          </span>
        )}
      </p>
      <PractiseMarked language={sitting.language} words={rows} />
    </>
  );
}

/** "Practise 7 words": the words marked in this reading. Fewer than MIN_WARM_UP are not worth a round, readers said. */
function PractiseMarked({ language: lang, words }: { language: string; words: readonly string[] }): JSX.Element | null {
  // Read again when Practice closes: words practised today are not offered again.
  modal.value;
  const offer = wordsNotPractisedToday(lang, words);
  if (offer.items.length === 0 || (offer.items.length < MIN_WARM_UP && !offer.leftOver)) return null;
  return (
    <button type="button" class="hl-end-button hl-end-practise" tabIndex={-1} onClick={whileWorking(() => openPracticeRound(offer.items, 'words'))}>
      <Icon name="practice" size={18} />
      {offerLabel(offer)}
    </button>
  );
}

/** How many words and how many phrases the reader marked in the sitting, each with its noun; a kind with none is left out. */
function markedCounts(sitting: Sitting): { n: number; noun: string }[] {
  const words = markedWords(sitting).length;
  const phrases = phrasesOf(sitting).length;
  return [
    { n: words, noun: words === 1 ? 'word' : 'words' },
    { n: phrases, noun: phrases === 1 ? 'phrase' : 'phrases' },
  ].filter(({ n }) => n > 0);
}

/** Whether the reader marked a word or a phrase in the sitting. */
const markedAnything = (sitting: Sitting): boolean => markedCounts(sitting).length > 0;

/** The reading session under way, when it has words or phrases yet. */
function sittingNow(): Sitting | null {
  const id = currentSitting.value;
  vocabularyVersion.value;
  const sitting = id ? sittings.value.find((s) => s.id === id) : undefined;
  return sitting && (sitting.words.length > 0 || (sitting.bulk?.length ?? 0) > 0 || (sitting.phrases?.length ?? 0) > 0) ? sitting : null;
}

/**
 * The chapter end each reading session was first shown in full at (story MA10): that one keeps showing it in full,
 * every later chapter end of the same reading session shows one line.
 */
const shownInFull = new Map<string, number>();

/** Whether this chapter end shows the reading session in full: the first of the session to come into view. */
function inFullHere(sitting: Sitting, section: number): boolean {
  const first = shownInFull.get(sitting.id);
  return first === undefined || first === section;
}

/**
 * Call `seen` once the element comes into view (a chapter end is drawn under the text before it is reached). `shown`:
 * whether the element is drawn now, for one that appears later (watched from then on).
 */
function useSeen(seen: () => void, shown = true): { current: HTMLDivElement | null } {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = element.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      seen();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [shown]);
  return element;
}

/**
 * "This reading session" (stories RD5 and MA10), on top of the chapter end, at the first chapter end of a reading
 * session: where it began, when, and the words marked in it, each answering as in the book; Open in the
 * diary, and Undo the marks from this reading session. Left out when nothing is marked in the reading session yet, and at its
 * later chapter ends, which show ThisSittingLine. `practise`: whether its words can be practised from here.
 */
function ThisSitting({ section, practise = true }: { section: number; practise?: boolean }): JSX.Element | null {
  // After its own "Undo all of these" the card stays while the chapter end is shown, without its words: it says what was
  // done where Undo was, and focus stays there (a card gone with the focused button left focus on <body>). Undone from
  // anywhere else, as with "Undo 50 words" under Mark them Known, it goes with the marks.
  const undoneHere = useRef<Sitting | null>(null);
  const sitting = sittingNow() ?? undoneHere.current;
  const marked = sitting !== null && markedAnything(sitting);
  /** Drawn with words or phrases in this reading session (a new one with none yet has no card). */
  const stays = marked || (sitting !== null && undoneHere.current?.id === sitting.id);
  const seen = useSeen(() => {
    if (sitting && !shownInFull.has(sitting.id)) shownInFull.set(sitting.id, section);
  }, marked);
  if (!sitting || !inFullHere(sitting, section)) return null;
  // Nothing marked yet: no card (a word only looked up is not one the reader marked, R21 lucia-5 and kasia-14).
  if (!stays) return null;
  const { rows, known } = splitKnown(sitting);
  const phrases = phrasesOf(sitting);
  return (
    <div ref={seen} class="hl-this-sitting" role="group" aria-label="What you marked">
      {/* Open in Reading log beside the heading, so that Undo stands alone under the list (story GC1, finding 38). */}
      <div class="hl-end-head-row">
        <p class="hl-end-head">What you marked</p>
        <button type="button" class="hl-end-small-button hl-end-history" tabIndex={-1} onClick={() => openDiary(sitting.id)}>
          Open in Reading log
        </button>
      </div>
      <PanelTapHint />
      {/* A right-to-left book's words run and line up from the right, as Vocabulary's rows do (R23 youssef-15). */}
      <div class="hl-end-list" {...bookText(sitting.language)}>
        {rows.length > 0 && (
          <ul class="hl-end-rows">
            {rows.slice(0, LISTED_WORDS).map((word) => (
              <SittingRow key={word} word={word} level={vocabulary.level(sitting.language, word)} lang={sitting.language} />
            ))}
          </ul>
        )}
        {phrases.length > 0 && (
          <ul class="hl-end-rows">
            {phrases.slice(0, LISTED_WORDS).map((row) => (
              <PhraseRow key={row.id} row={row} lang={sitting.language} />
            ))}
          </ul>
        )}
        {rows.length > LISTED_WORDS && (
          <p class="hl-diary-more">
            <span dir="ltr">and {formatCount(rows.length - LISTED_WORDS)} more</span>
          </p>
        )}
        {/* Known words as they look on the page: plain words on one line, cut at two lines (story GC1, finding 36). */}
        {known.length > 0 && (
          <p class="hl-end-known" aria-label={`${formatCount(known.length)} marked ${levels.value.at(-1)!.name}`}>
            {known.map((word, i) => (
              <Fragment key={word}>
                {i > 0 && ' '}
                <PanelWord word={word} level={KNOWN} lang={sitting.language} opens>
                  {shownForm(sitting.language, word)}
                </PanelWord>
              </Fragment>
            ))}
          </p>
        )}
      </div>
      {practise && <PractiseMarked language={sitting.language} words={rows} />}
      {/* That what was marked is kept, and where (motion round 12, 2B): a tick and "Kept on this iPhone". */}
      <p class="hl-end-kept">
        <Icon name="check" size={18} />
        {keptHere()}
      </p>
      <div class="hl-diary-buttons">
        <UndoMarks key={sitting.id} sitting={sitting} look="book" label="Undo all of these" onAsking={useQuestion} onUndo={(undone) => void (undoneHere.current = undone ? { ...sitting, words: [], bulk: [] } : null)} />
      </div>
    </div>
  );
}

/** The reading session's words split into rows (every level but Known, in the order marked) and the words now Known. */
function splitKnown(sitting: Sitting): { rows: string[]; known: string[] } {
  const config = levels.value;
  const rows: string[] = [];
  const known: string[] = [];
  for (const word of markedWords(sitting)) {
    (displayLevel(config, vocabulary.level(sitting.language, word)) === KNOWN ? known : rows).push(word);
  }
  return { rows, known };
}

/**
 * The words marked in the sitting, each once: those whose level it changed, one by one or all at once, not those only
 * looked up (sittingMarks, as History and its Undo count them). A word marked before its dictionary form was known
 * (schwester, later Schwester) is one word, listed under the form that holds its level now (word panel check, 8 Dec:
 * German nouns were listed and counted twice).
 */
function markedWords(sitting: Sitting): string[] {
  const { oneByOne, allAtOnce } = sittingMarks(sitting, (word) => vocabulary.levelWord(sitting.language, word));
  return [...oneByOne, ...allAtOnce];
}

/** One phrase of the reading session, as its words are listed: the phrase in its mark, its definition at the end. */
function PhraseRow({ row, lang }: { row: SavedPhrase; lang: string }): JSX.Element {
  const definition = definitionOf(row);
  return (
    <li class="hl-end-row">
      <PhraseName row={row} lang={lang} />
      <span class="hl-end-row-gloss" dir="auto">
        {definition?.text}
      </span>
    </li>
  );
}

/**
 * One word of the reading session as a Vocabulary row: the word in its mark, its short definition at the end. Its level
 * comes from the list as a prop: a row that read it itself was skipped when the list was drawn again (Preact Signals
 * skips a component whose props are unchanged), so a word looked up first kept the level it had then (R21 kasia-2).
 */
function SittingRow({ word, level, lang }: { word: string; level: Level; lang: string }): JSX.Element {
  const row = useRef<HTMLLIElement>(null);
  const gloss = useRowGloss(lang, word, row);
  return (
    <li ref={row} class="hl-end-row">
      {/* As Vocabulary shows it: German nouns with their capital (red team 21 Dec, L7: "schwester"). */}
      <PanelWord word={word} level={level} lang={lang} opens>
        {shownForm(lang, word)}
      </PanelWord>
      <span class="hl-end-row-gloss" dir="auto">
        {gloss && <DefinitionText text={gloss} word={word} lang={lang} />}
      </span>
    </li>
  );
}

/**
 * "This evening" and its count of words and phrases marked, with Open (story MA10), just above Go on to …, after the first chapter
 * end: the reading named as History names it (R21 B), the count a plain number beside it as in Vocabulary's days. A
 * reading with words only looked up has no count: a look-up is not a mark (kasia-14).
 */
function ThisSittingLine({ section }: { section: number }): JSX.Element | null {
  const sitting = sittingNow();
  if (!sitting || inFullHere(sitting, section)) return null;
  const counts = markedCounts(sitting);
  const marked = counts.reduce((sum, { n }) => sum + n, 0);
  const when = capitalised(whenSaid(sitting.start));
  // Said in full to a screen reader, by the group: "This evening, 23 words and 1 phrase marked".
  const said = marked > 0 ? `${when}, ${counts.map(({ n, noun }) => `${formatCount(n)} ${noun}`).join(' and ')} marked` : when;
  return (
    <div class="hl-sitting-line" role="group" aria-label={said}>
      <p class="hl-sitting-line-text">{when}</p>
      {marked > 0 && (
        <span class="hl-sitting-line-count" aria-hidden="true">
          {formatCount(marked)}
        </span>
      )}
      <button type="button" class="hl-end-small-button" tabIndex={-1} onClick={() => openDiary(sitting.id)}>
        Open
      </button>
    </div>
  );
}

const capitalised = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * The request waiting for a chapter end (story MA6): its message, its button and Not now. One per chapter end: the one
 * shown when it came into view stays the one this chapter end asks, and another waits for the next chapter end.
 *
 * Answered or put away, the card keeps its room (Ane's press-in-place rule): what came of its button is said in it, as
 * "Saved …" after Back up, and nothing below slides up under the finger that pressed (R21 inspect-5, lucia-6). A button
 * that opens a sheet over the chapter's end leaves no room behind: the reader came back to an empty place there (27 Dec 2026).
 */
function RequestCard(): JSX.Element | null {
  const waiting = requestForChapterEnd.value;
  const [asked, setAsked] = useState<Request | null>(null);
  // The card's height when its button or Not now was pressed; null while it asks.
  const [kept, setKept] = useState<number | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const shown = asked ?? waiting;
  const seen = useSeen(() => {
    chapterEndReached();
    setAsked(requestForChapterEnd.peek());
  });
  const place = (element: HTMLDivElement | null) => {
    card.current = element;
    seen.current = element;
  };
  const keep = () => setKept(card.current?.getBoundingClientRect().height ?? null);
  if (shown && waitingRequests.value.includes(shown)) {
    return (
      <div ref={place} class="hl-end-card hl-request" role="group" aria-label={shown.message}>
        <p class="hl-request-text">{shown.message}</p>
        {shown.detail && <p class="hl-end-legend">{shown.detail}</p>}
        <div class="hl-request-buttons">
          <button
            type="button"
            class="hl-end-small-button"
            tabIndex={-1}
            onClick={() => {
              if (!shown.opensSheet) keep();
              answer(shown, { place: 'request', key: shown.id });
            }}
          >
            {shown.label}
          </button>
          <button
            type="button"
            class="hl-end-small-button"
            tabIndex={-1}
            onClick={() => {
              keep();
              putAway(shown);
            }}
          >
            Not now
          </button>
        </div>
      </div>
    );
  }
  if (shown && kept !== null) {
    const done = messageAt('request', shown.id);
    return (
      <div ref={place} class="hl-end-card hl-request hl-request-done" style={{ minHeight: `${kept}px` }}>
        {done && (
          <div class="placed-message" role={done.error ? 'alert' : 'status'}>
            <p class="hl-request-text">{done.message}</p>
            {done.retry && (
              <button type="button" class="hl-end-small-button" tabIndex={-1} onClick={() => retryInPlace(done)}>
                Try again
              </button>
            )}
            <button type="button" class="hl-message-close" tabIndex={-1} aria-label="Dismiss" title="Dismiss" onClick={() => dismissPlaced(done)}>
              <Icon name="close" size={18} />
            </button>
          </div>
        )}
      </div>
    );
  }
  return <div ref={place} class="hl-request-place" />;
}

/**
 * The words of the chapter's last part (or of the given part) still unmarked, counted again a moment after levels
 * change or a phrase is saved (its words then wear its mark, not their own); null until first counted.
 */
function useUnmarked(part?: number): number | null {
  const version = vocabularyVersion.value;
  const phrases = phrasesVersion.value;
  // Counted again only near the screen (near-screen.ts): a count walks every word of the part.
  const near = useContext(NearScreen).value;
  const [count, setCount] = useState<number | null>(null);
  /** The changes last counted, and whether the end was near when this effect last ran. */
  const counted = useRef<string | null>(null);
  const wasNear = useRef(false);
  useEffect(() => {
    const changes = `${version}:${phrases}`;
    const cameNear = near && !wasNear.current;
    wasNear.current = near;
    if (counted.current === changes) return;
    const first = counted.current === null;
    if (!first && !near) return;
    // At once when the chapter is shown, and when the end comes near after changes made out of sight; a moment after
    // each change made near it.
    const wait = first || cameNear ? 0 : RECOUNT_MS;
    let live = true;
    // Taken as counted only once the count is shown: a count dropped half way (the end came near or went out of sight
    // meanwhile) is made again. Taken before, it was never made again, and a long book's first part end never showed
    // (long-book-memory:aBookKeptInOneFileIsShownInParts, 23 Dec 2026).
    const timer = setTimeout(() => {
      void reader.countSectionUnknown(part ?? true).then((n) => {
        if (!live) return;
        counted.current = changes;
        setCount(n);
      });
    }, wait);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [version, phrases, near]);
  return count;
}

/** Words marked from a round's end in Sort (study R3): the chapter's card then says where to look them over, as here. */
export function noteMarkedAtEnd(section: number, part: number | undefined, marked: MarkedKnown): void {
  markedHere.value = { book: reader.book.peek(), section, part, ...marked };
}

/** The last Mark the rest of this book: its section and the words it marked, for the note in its place. */
const markedHere = signal<({ book: Book | null; section: number; part?: number } & MarkedKnown) | null>(null);

/**
 * The last Mark the rest, when it was this chapter's (or this part's) in the open book; else null. One test for the card
 * and for the button that opens the rest (moreLabel): it asked only the chapter, so a part's Sort round lit it over an empty sheet.
 */
function markedHereFor(section: number, part?: number): MarkedKnown | null {
  const marked = markedHere.value;
  return marked && marked.section === section && marked.part === part && marked.book === reader.book.peek() ? marked : null;
}

/** Mark the rest while words are unmarked; once they are all marked by it, the note of where to look them over. */
function MarkRest({ unmarked, section, part, where }: { unmarked: number; section: number; part?: number; where: string }): JSX.Element | null {
  vocabularyVersion.value;
  if (unmarked > 0) return <MarkRestCard count={unmarked} section={section} part={part} where={where} />;
  const marked = markedHereFor(section, part);
  if (!marked) return null;
  // Just marked: the card says so, with Undo, until the reader's next step (MA4); then the note about Sort.
  const done = messageAt('mark-rest', markRestKey(section, part));
  if (done) {
    return (
      <div class="hl-end-card hl-mark-rest placed-message" role="status">
        <p class="hl-mark-rest-done">{done.message}</p>
        {done.undo && (
          <button type="button" class="hl-end-small-button hl-mark-rest-undo" tabIndex={-1} onClick={() => undoInPlace(done)}>
            {undoLabel(done.message)}
          </button>
        )}
        <button type="button" class="hl-message-close" tabIndex={-1} aria-label="Dismiss" title="Dismiss" onClick={() => dismissPlaced(done)}>
          <Icon name="close" size={18} />
        </button>
      </div>
    );
  }
  return (
    <div class="hl-end-card hl-mark-rest placed-message">
      <p class="hl-mark-rest-done">{marked.count === 1 ? 'You can still check this word.' : `You can still check these ${formatCount(marked.count)} words one by one.`}</p>
      <button type="button" class="hl-end-small-button" tabIndex={-1} onClick={() => openSort(new Set(marked.words), '')}>
        {marked.count === 1 ? 'Check it' : 'Check them'}
      </button>
      {/* Every message can be closed (Ane, 4 Dec; R19). */}
      <button type="button" class="hl-message-close" tabIndex={-1} aria-label="Dismiss" title="Dismiss" onClick={() => (markedHere.value = null)}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

/** How long after Mark Known its Undo is kept where the button was: the marks saved, the cards above counted again. */
const KEEP_UNDO_MS = 1500;

/**
 * Keep the card's Undo where the pressed Mark Known button was (Ane's press-in-place rule): the reading session's card
 * above it grows by the words just marked, so the book is scrolled by as much as the Undo moved, until the reader
 * scrolls or presses again.
 */
function keepUndoUnder(button: HTMLElement): void {
  const scroller = scrollerOf(button);
  if (!scroller) return;
  const root = button.getRootNode() as ParentNode;
  holdPlace({
    scroller,
    top: button.getBoundingClientRect().top,
    find: () => root.querySelector('.hl-mark-rest-undo'),
    forMs: KEEP_UNDO_MS,
    // At the very end of the book's scroll there is no room to scroll by: the chapter end gets that room under it.
    roomIn: (undo) => undo.closest<HTMLElement>('.hl-chapter-end'),
  });
}

/** Which chapter end's card a Mark them Known message belongs in. */
export function markRestKey(section: number, part?: number): string {
  const book = reader.book.peek();
  return `${book ? bookKey(book) : ''}:${section}:${part ?? ''}`;
}

/**
 * "14 words in this chapter are still unknown." and Mark them Known, which asks once in the same card. With no count
 * yet, the same card says it is counting, its button not yet pressable.
 */
function MarkRestCard({ count, section, part, where }: { count: number | null; section: number; part?: number; where: string }): JSX.Element {
  const known = levels.value.at(-1)!.name;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  // The question takes the line's place at the line's height, so that the answers are where the button was.
  const line = useRef<HTMLParagraphElement>(null);
  const [lineHeight, setLineHeight] = useState<number | null>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const mark = useRef<HTMLButtonElement>(null);
  useQuestion(asking);
  const words = count === 1 ? '1 word' : `${formatCount(count ?? 0)} words`;
  // Focus follows the question and its answer, never the card's arrival: shown at the end of a chapter, the card must not
  // take focus from the text or from Contents open beside the page.
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) (asking ? keep : mark).current?.focus({ preventScroll: true });
    shown.current = true;
  }, [asking]);
  const ask = () => {
    setLineHeight(line.current?.getBoundingClientRect().height ?? null);
    setAsking(true);
  };
  return (
    <div class="hl-end-card hl-mark-rest">
      {asking ? (
        <p class="hl-mark-rest-question" role="status" style={lineHeight ? { minHeight: `${lineHeight}px` } : undefined}>
          Mark {words} as {known}?
        </p>
      ) : (
        <p ref={line}>{count === null ? 'Counting the words still unknown…' : `${words} ${where} ${count === 1 ? 'is' : 'are'} still unknown.`}</p>
      )}
      {asking ? (
        // The answer takes the pressed button's place and size; the way back takes Sort them now's place under it (study C1).
        // Its own key: drawn as new buttons, so that a double tap on Mark them Known is not an answer (press-guard.ts).
        <div key="answers" class="hl-end-stack">
          <button
            type="button"
            class="hl-end-button hl-end-primary hl-mark-rest-yes"
            tabIndex={-1}
            disabled={busy}
            onClick={whileWorking(async (event) => {
              setBusy(true);
              // Undo comes where this button is: kept there while the reading session's card above grows (press in place).
              keepUndoUnder(event.currentTarget);
              try {
                const marked = await markChapterKnown(part ?? true, { place: 'mark-rest', key: markRestKey(section, part) });
                if (marked.count > 0) noteMarkedAtEnd(section, part, marked);
              } finally {
                setBusy(false);
                setAsking(false);
              }
            })}
          >
            Mark {formatCount(count ?? 0)} {known}
          </button>
          <button ref={keep} type="button" class="hl-end-button hl-mark-rest-keep" tabIndex={-1} disabled={busy} onClick={() => setAsking(false)}>
            {count === 1 ? 'Leave it unknown' : 'Leave them unknown'}
          </button>
        </div>
      ) : (
        // Two ways on, one under the other (Ane, 10 Dec: "mark them known or sort them now", not "sort them later"): side
        // by side, "Mark them Known" broke onto two lines on a phone. Like Go on, out of the Tab order: K and the
        // vocabulary's menu do the same from the keyboard.
        <div key="choices" class="hl-end-stack">
          <button ref={mark} type="button" class="hl-end-button hl-mark-rest-btn" tabIndex={-1} disabled={count === null} onClick={ask}>
            Mark {count === 1 ? 'it' : 'them'} {known}
          </button>
          <button type="button" class="hl-end-button hl-mark-rest-sort" tabIndex={-1} disabled={count === null} onClick={whileWorking(() => sortTheRest(part, where))}>
            {count === 1 ? 'Check it' : 'Check them one by one'}
          </button>
        </div>
      )}
    </div>
  );
}

/** Sort, on the words of this chapter (or this part) still unknown. */
async function sortTheRest(part: number | undefined, where: string): Promise<void> {
  const only = await reader.unknownWordsIn(part ?? true);
  if (only.size > 0) sortBeforeReading(only, { part: part ?? true, where });
}

/**
 * "These words have forms at different levels" (R21 design A): the words whose forms kept levels of their own, each
 * row the dictionary form then its forms, every one wearing its level and answering a tap as in the book (a level set
 * on any gives them all that level). "Give each the level you set last" matches them all, with Undo in the card; "Leave them
 * as they are" is not asked again. Answered, the card keeps its room, with what came of it and its ×, so that nothing
 * below slides up under the finger (press in place). Nothing of this happens on opening the book.
 */
function FormsApartCard({ section }: { section: number }): JSX.Element | null {
  const lang = language.value;
  vocabularyVersion.value;
  // The words asked about stay in the card while it is shown: a tap that gives one word's forms one level leaves its row.
  // Words found apart later (the language's table of forms read after the chapter's end was drawn) join them.
  const askedSoFar = useRef<{ word: string; forms: string[] }[]>([]);
  const now = formsToAsk(lang);
  const [answered, setAnswered] = useState<{ height: number; left: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const key = `${section}`;
  if (answered === null) for (const group of now) if (!askedSoFar.current.some(({ word }) => word === group.word)) askedSoFar.current = [...askedSoFar.current, group];
  const asked = askedSoFar.current;
  const waiting = now.filter(({ word }) => asked.some((group) => group.word === word));
  useQuestion(answered === null && waiting.length > 0);
  if (asked.length === 0) return null;
  if (answered !== null) {
    const done = messageAt('forms-apart', key);
    const said = answered.left ? { message: 'Their forms keep the levels they have.', undo: undefined } : done;
    return (
      <div ref={card} class="hl-end-card hl-request hl-request-done hl-forms-apart" style={{ minHeight: `${answered.height}px` }}>
        {said && (
          <div class="placed-message" role="status">
            <p class="hl-request-text">{said.message}</p>
            {said.undo && done && (
              <button type="button" class="hl-end-small-button" tabIndex={-1} onClick={() => undoInPlace(done)}>
                {undoLabel(done.message)}
              </button>
            )}
            <button
              type="button"
              class="hl-message-close"
              tabIndex={-1}
              aria-label="Dismiss"
              title="Dismiss"
              onClick={() => (answered.left ? setAnswered({ ...answered, left: false }) : done && dismissPlaced(done))}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        )}
      </div>
    );
  }
  const keep = () => card.current?.getBoundingClientRect().height ?? 0;
  const setLast = waiting.some(({ word, forms }) => [word, ...forms].some((form) => vocabulary.changedAt(lang, form) !== undefined));
  return (
    <div ref={card} class="hl-end-card hl-forms-apart" role="group" aria-label="These words have forms at different levels">
      <p class="hl-forms-apart-head">These words have forms at different levels</p>
      <div class="hl-end-list" {...bookText(lang)}>
        <ul class="hl-end-rows">
          {asked.map(({ word, forms }) => (
            <li key={word} class="hl-end-row hl-forms-apart-row">
              {[word, ...forms].map((form) => (
                <PanelWord key={form} word={form} level={vocabulary.level(lang, form)} lang={lang} opens>
                  {form}
                </PanelWord>
              ))}
            </li>
          ))}
        </ul>
      </div>
      {waiting.length > 0 && (
        <div class="hl-end-stack">
          <button
            type="button"
            class="hl-end-button hl-end-primary hl-forms-apart-match"
            tabIndex={-1}
            disabled={busy}
            onClick={whileWorking(async () => {
              const height = keep();
              setBusy(true);
              try {
                await matchFormsAt(lang, waiting.map(({ word }) => word), { place: 'forms-apart', key });
              } finally {
                setBusy(false);
                setAnswered({ height, left: false });
              }
            })}
          >
            {setLast ? 'Give each the level you set last' : 'Give each the higher level'}
          </button>
          <button
            type="button"
            class="hl-end-button hl-forms-apart-leave"
            tabIndex={-1}
            disabled={busy}
            onClick={() => {
              setAnswered({ height: keep(), left: true });
              leaveFormsApart(lang, waiting.map(({ word }) => word));
            }}
          >
            Leave them as they are
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * "Next: Capítulo III", then one bar with its key in totals ("Aa 54%", and the middle levels' samples with "57%",
 * grey-text story GT1), the same 5 / 12 / 20 / All due choice as Practice's start (R21 D) and Warm up.
 */
/** "12 words", or "9 words and 3 phrases" when saved phrases come too (B2 leftover: phrases were counted as words). */
export function warmUpCount(items: readonly string[]): string {
  const phrases = items.filter((item) => phraseIdOf(item) !== null).length;
  const words = items.length - phrases;
  const named = (n: number, one: string) => `${formatCount(n)} ${n === 1 ? one : `${one}s`}`;
  if (phrases === 0) return named(words, 'word');
  if (words === 0) return named(phrases, 'phrase');
  return `${named(words, 'word')} and ${named(phrases, 'phrase')}`;
}

function WarmUpCard({ ahead, main }: { ahead: PagesAhead; main: boolean }): JSX.Element | null {
  const config = levels.value;
  // Worked out over the next chapter's words: a frame after a mark, so that the mark paints first.
  settledVocabularyVersion.value;
  // Read again when a dialog closes: a warm-up's answers change what the reader knows there (FS7).
  modal.value;
  const now = Date.now();
  const items = warmUpItems(ahead, config, practicePhrases.value !== 'off', now);
  if (items.length < MIN_WARM_UP) return null;
  const size = sessionSize.value;
  const { cells, chosen } = sizeCells(items.length, size);
  const readiness = readinessOf(ahead, config, now);
  const name = ahead.label ?? 'the next chapter';
  return (
    <div class="hl-end-card hl-warmup" role="group" aria-label={`Warm up for ${name}`}>
      {/* Where the warm-up is for, then one bar and its key in totals (grey-text story GT1). */}
      <p class="hl-warmup-next">
        Next: <bdi>{nameInSentence(name)}</bdi>
        {/* A long chapter is counted over its first pages: the bar says so (B2 leftover). */}
        {ahead.firstPages ? `, first ${formatCount(ahead.firstPages)} pages` : ''}
      </p>
      <KnownShareBar readiness={readiness} strip={stripOf(ahead.book, ahead.sectionIndex)} />
      <p class="hl-end-legend">{warmUpCount(items)} to warm up</p>
      <div class="joined-row hl-warmup-sizes" role="group" aria-label="How many words">
        {/* As in Practice's start, numbers as large as the words waiting are greyed out, so the row agrees with the button (GP2). */}
        {cells.map(({ size: n, dimmed }) => (
          <button key={n} type="button" aria-pressed={chosen === n} disabled={dimmed} onClick={() => pickSize(n)}>
            <span class="cell-label">{n === 'all' ? 'All' : n}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        class={`hl-end-button${main ? ' hl-end-primary' : ''} hl-warmup-go`}
        onClick={() => {
          warmUpRequest.value = { ahead, size };
          modal.value = 'practice';
        }}
      >
        {startLabel('Warm up', sizeCount(size, items.length), 'words')}
      </button>
    </div>
  );
}

/** A chapter's name inside a sentence: without a full stop or colon of its own at the end ("Una donnina."). */
function nameInSentence(name: string): string {
  return name.replace(/[.:;,]+$/u, '');
}

/** The end of the book (story Q14), in place of the end of a chapter. */
function BookEnd({ book, sectionIndex, unmarked, noun, arrived }: { book: Book; sectionIndex: number; unmarked: number; noun: string; arrived: boolean }): JSX.Element {
  const lang = language.value;
  // Worked out over the whole book: a frame after a mark, so that the mark paints first.
  settledVocabularyVersion.value;
  phrasesVersion.value;
  modal.value;
  const id = bookKey(book);
  const entry = shelf.value.find((b) => b.id === id);
  const words = openBookWords();
  const now = words ? bookStart(words, lang) : null;
  const ahead = words ? wholeBook(book, lang, sectionIndex, words) : null;
  const config = levels.value;
  const items = ahead ? warmUpItems(ahead, config, practicePhrases.value !== 'off', Date.now()) : [];
  const learning = words ? learningWords(words, lang) : [];
  // "Practise them" practises exactly the words counted, as many as the size chosen takes (sizeCount).
  const practising = sizeCount(sessionSize.value, learning.length);
  // The book's words are offered below, and this reading's are among them: one button (a reader met two, 27 Dec 2026).
  const practisesBook = learning.length > 0 && items.length >= MIN_WARM_UP;
  const from = entry?.start?.known ?? null;
  const area = useEndInView();
  const share = useKeptStillBelow(now !== null);
  return (
    <section class={arrived ? 'hl-chapter-end hl-book-end hl-arrived' : 'hl-chapter-end hl-book-end'} aria-label={`The end of ${titleOf(book)}`}>
      <p class="hl-end-fin">The End</p>
      <EndOrnament />
      <p class="hl-end-title">
        End of <bdi>{titleOf(book)}</bdi>
      </p>
      {/* Below the title, a darker end with two light cards on it (story GE1, Ane's A and B): how much of the book's
          text is Known now and when the reader began, as a bar, then its first lines then and today. */}
      <div ref={area} class="hl-book-end-area">
        {/* Its room is kept while the book is counted: the buttons under it jumped down as it came (30 Dec 2026). */}
        <div ref={share} style={now ? undefined : { visibility: 'hidden' }}>
          <BookKnownBar start={from} now={now?.known ?? 0} since={entry?.firstOpenedAt ?? null} />
        </div>
        <FirstPageThenToday book={book} since={entry?.firstOpenedAt ?? null} />
        <EndSteps
          place={markRestKey(sectionIndex)}
          more
          label="Show your words and what’s next"
          lead={<></>}
          main={
            <button type="button" class="hl-end-button hl-end-primary hl-end-next-book" tabIndex={-1} onClick={() => closeBook()}>
              Choose your next book
            </button>
          }
        >
          {/* The days the book was read on, and the way back to its first page (story PG7). */}
          <DaysRead book={book} />
          <button type="button" class="hl-end-small-button hl-first-page-again" tabIndex={-1} onClick={whileWorking(() => readFirstPageAgain(storyEdges.peek()?.start ?? null))}>
            Read its first page again
          </button>
          {now && entry?.start && <HowMarked {...markedSince(book, lang, words!, Math.max(0, now.marked - entry.start.marked))} phrases={phrasesFrom(book, lang)} />}
          <ThisSitting section={sectionIndex} practise={!practisesBook} />
          <MarkRest unmarked={unmarked} section={sectionIndex} where={book.sectionCount === 1 ? 'in this book' : `in the last ${noun}`} />
          {practisesBook && ahead ? (
            <div class="hl-end-card hl-book-practise">
              <p>
                {wordsAtMiddleLevels(learning.length, middleLevels(levels.value, offPath.value).map((level) => level.name))}
              </p>
              <button
                type="button"
                class="hl-end-button"
                onClick={() => {
                  warmUpRequest.value = { ahead, size: sessionSize.value, items: learning, bookEnd: true };
                  modal.value = 'practice';
                }}
              >
                {practising < learning.length ? `Practise ${formatCount(practising)} of them` : 'Practise them'}
              </button>
            </div>
          ) : null}
        </EndSteps>
      </div>
    </section>
  );
}

/** Marks the document while the book's darker end is on screen, so that the footline below takes its tone (GE1). */
/**
 * The ❦ at a chapter's, part's or book's end is set onto the page as it comes into view (motion round 10 done wide,
 * 9 Dec: the printer's ornament; it was the one card no reader in either group put last, and it uses the same motion
 * as a new chapter's title). It waits unseen until a tenth of the screen above its foot, then comes in larger, turned
 * a little and faded, and settles over --dur-notice (book-theme.css, .hl-end-ornament-set). Everything else at the end
 * is simply there. With reduced motion, or without IntersectionObserver, it is simply there too.
 */
function EndOrnament(): JSX.Element {
  const ornament = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = ornament.current;
    if (!el || reducedMotion() || typeof IntersectionObserver === 'undefined') return;
    el.classList.add('hl-end-ornament-unseen');
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        el.classList.replace('hl-end-ornament-unseen', 'hl-end-ornament-set');
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <p ref={ornament} class="hl-end-ornament" aria-hidden="true">
      ❦
    </p>
  );
}

function useEndInView(): { current: HTMLDivElement | null } {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = element.current;
    const root = document.documentElement;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => root.toggleAttribute('data-book-end-in-view', entries.some((entry) => entry.isIntersecting)));
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.removeAttribute('data-book-end-in-view');
    };
  }, []);
  return element;
}

/**
 * How much of the book's text the reader marked Known, as the Vocabulary bar (story GE1, option A): "41%" large with
 * "of this book's text you marked Known", the bar with its Known part in ink and the rest underlined-word lilac, a
 * mark where it stood when the reader began with "12% on 4 October" ("12% when you began" when that day is not known), and a key of "Aa" samples: plain for Known,
 * underlined for the rest. No mark and no "when you began" when the start is not known or the same.
 */
export function BookKnownBar({ start, now, since = null }: { start: number | null; now: number; since?: number | null }): JSX.Element {
  const known = levels.value.at(-1)!.name;
  const began = start !== null && shareText(start) !== shareText(now) ? start : null;
  return (
    <div class="hl-book-end-card hl-book-known" role="group" aria-label={knownSaid(start, now, known)}>
      <p class="hl-book-known-head" aria-hidden="true">
        <span class="hl-book-known-percent">{shareText(now)}</span>
        <span class="hl-book-known-what">of the text in this book you marked {known}</span>
      </p>
      <div class="hl-book-known-bar" aria-hidden="true">
        <i style={{ width: `${percentOf(now)}%` }} />
        {began !== null && <b class="hl-book-known-began" style={{ insetInlineStart: `${percentOf(began)}%` }} />}
      </div>
      {began !== null && (
        <p class="hl-book-known-then" aria-hidden="true">
          {/* Dated, as Vocabulary says it (R21 B): "12% on 4 October". */}
          {shareText(began)} {since === null ? 'when you began' : `on ${dateSaid(since)}`}
        </p>
      )}
      <p class="hl-book-known-key" aria-hidden="true">
        <span>
          <span class="hl-book-known-sample">{levelSample(language.value)}</span> {known}
        </span>
        <span>
          <span class="hl-book-known-sample level-mark" data-level={UNKNOWN}>
            {levelSample(language.value)}
          </span>{' '}
          {/* As Vocabulary's bar says it: Learning words are in this part too. */}
          {`Not ${known} yet`}
        </span>
      </p>
    </div>
  );
}

/**
 * The share of the book known at its first opening and now, in two plain sentences (SP5, in place of the dumbbell):
 * "When you began, 12% of the text in this book was marked Known. Today, 41% is marked Known." Only today's when the start is not
 * known or the same.
 */
export function knownSaid(start: number | null, now: number, known = 'Known'): string {
  // The last level by the reader's own name, as the bar draws it (promise N-reading-10).
  if (start === null || shareText(start) === shareText(now)) return `You marked ${shareInSentence(now)} of the text in this book ${known}.`;
  return `When you began, ${shareInSentence(start)} of the text in this book was marked ${known}. Today, ${shareInSentence(now)} is marked ${known}.`;
}

/**
 * "You read it on 14 days, between 4 September and 2 December." (story PG7), from the diary's sittings of this book;
 * nothing when the diary has none.
 */
function DaysRead({ book }: { book: Book }): JSX.Element | null {
  const read = daysRead(sittings.value, language.value, bookIdOf(book));
  return read ? <p class="hl-end-days">{daysReadSaid(read)}</p> : null;
}

/** Fewer words than this differ between the two first pages, and they are left out: two same pages read as a reproach. */
const MIN_CHANGED_WORDS = 5;

/**
 * The first lines of the story twice (stories PG7, GE1): "When you began", each word in the level it had at the book's
 * first opening (rebuilt from the diary, diary/then-levels.ts), and "Today", in its level now, as one light card on
 * the book's darker end. Left out unless at least MIN_CHANGED_WORDS words differ.
 */
function FirstPageThenToday({ book, since }: { book: Book; since: number | null }): JSX.Element | null {
  const lang = language.value;
  const edges = storyEdges.value;
  settledVocabularyVersion.value;
  const [page, setPage] = useState<PagePiece[] | null>(null);
  useEffect(() => {
    let live = true;
    void firstPageOf(book, lang, edges?.start ?? null).then((pieces) => live && setPage(pieces), () => live && setPage([]));
    return () => {
      live = false;
    };
  }, [book, lang, edges?.start]);
  const config = levels.value;
  const bookSittings = sittingsOf(sittings.value, lang, bookIdOf(book));
  const opened = since ?? bookSittings.at(-1)?.start ?? null;
  if (!page || page.length === 0 || opened === null) return null;
  const today = (word: string) => displayLevel(config, vocabulary.level(lang, word));
  const then = levelsThen(sittings.value, lang, opened, page.flatMap((p) => (p.word ? [p.word] : [])), today);
  const thenOf = (word: string) => displayLevel(config, then.get(word) ?? today(word));
  const changed = page.filter((p) => p.word && thenOf(p.word) !== today(p.word)).length;
  if (changed < MIN_CHANGED_WORDS) return null;
  const column = (heading: string, levelOf: (word: string) => Level) => (
    <div class="hl-first-page-column">
      <p class="hl-first-page-head">{heading}</p>
      <p class="hl-first-page-text" lang={lang} dir="auto">
        {page.map((piece, i) =>
          piece.word ? (
            <PanelWord key={i} word={piece.word} level={levelOf(piece.word)} lang={lang} opens>
              {piece.text}
            </PanelWord>
          ) : (
            piece.text
          ),
        )}
      </p>
    </div>
  );
  // The bar's key above says what the marks are, so no key here; each set of first lines stops at three lines (GE1).
  return (
    <div class="hl-book-end-card hl-first-page" role="group" aria-label="The first lines, when you began and today">
      {column('When you began', thenOf)}
      {column('Today', today)}
    </div>
  );
}

/** Open the story's first page, keeping the place left at the book's end, with the way back (story PG7). */
function readFirstPageAgain(edge: StoryEdge | null): Promise<void> {
  const place = !edge || edge === 'file' ? { sectionIndex: 0, scrollFraction: 0 } : { sectionIndex: edge.sectionIndex, scrollFraction: edge.share, textOffset: edge.textOffset };
  // Loaded when used: back-to-place.ts watches the reader from its first import, which this module comes before.
  return import('./back-to-place').then(({ goKeepingPlace }) => goKeepingPlace(() => reader.returnTo(place)));
}

/**
 * "How the words were marked" (story PG7): a small button under the dumbbell that opens, below it, the line on the
 * words marked while reading and all at once, with Hide. The first page stays on screen.
 */
function HowMarked(props: { marked: number; bulk: number; phrases: number }): JSX.Element | null {
  const [open, setOpen] = useState(false);
  const line = whileReadingLine(props.marked, props.bulk, props.phrases);
  if (!line) return null;
  return open ? (
    <div class="hl-end-card hl-how-marked">
      <p class="hl-end-legend">{line}</p>
      <button type="button" class="hl-end-small-button" tabIndex={-1} onClick={() => setOpen(false)}>
        Hide
      </button>
    </div>
  ) : (
    <button type="button" class="hl-end-small-button hl-how-marked-open" tabIndex={-1} aria-expanded="false" onClick={() => setOpen(true)}>
      How the words were marked
    </button>
  );
}

/**
 * "You marked 8 words and saved 2 phrases while you read it, and marked 793 words Known with “Mark them Known”." Words marked all at once
 * are not counted as marked while reading (Bjørn, Priya: "I didn't read 793 of them"), but said apart.
 */
function whileReadingLine(marked: number, bulk: number, phrases: number): string | null {
  const byHand = Math.max(0, marked - bulk);
  const count = (n: number) => (n === 1 ? '1 word' : `${formatCount(n)} words`);
  const words = byHand === 0 ? null : `marked ${count(byHand)}`;
  const saved = phrases === 0 ? null : `saved ${phrases === 1 ? '1 phrase' : `${formatCount(phrases)} phrases`}`;
  const all = bulk === 0 ? null : `marked ${count(bulk)} Known with “Mark them Known”`;
  if (!words && !saved && !all) return null;
  const read = words || saved ? `${[words, saved].filter(Boolean).join(' and ')} while you read it` : null;
  return `You ${[read, all].filter(Boolean).join(', and ')}.`;
}

/**
 * The book's words given a level since its first opening, split into those the reader marked one by one (on the page,
 * in a panel or in Sort) and the rest, marked all at once. Counted over the same words, the book's own, so that the two
 * add up (Lars, 5 Dec: "1,114 marked while you read it, and 400 with Mark the rest known" after 80 by hand and 1,219
 * at once; a bulk note then kept only its first 400 words, and counted them by their dictionary form).
 */
function markedSince(book: Book, lang: string, words: ReadonlyMap<string, number>, marked: number): { marked: number; bulk: number } {
  const config = levels.value;
  const bookSittings = sittingsOf(sittings.value, lang, bookIdOf(book));
  // Sittings kept before 10 Dec note a bulk mark's changes among their words too: the words in its bulk notes were not
  // marked one by one.
  const atOnce = new Set(bookSittings.flatMap((sitting) => (sitting.bulk ?? []).flatMap((mark) => mark.words)));
  const byHand = new Set<string>(sortedIn(lang));
  for (const sitting of bookSittings) for (const w of sitting.words) if (w.to !== undefined && !atOnce.has(w.word)) byHand.add(w.word);
  let hand = 0;
  for (const key of words.keys()) {
    if (displayLevel(config, vocabulary.level(lang, key)) === UNKNOWN) continue;
    if (byHand.has(key) || byHand.has(vocabulary.levelWord(lang, key))) hand++;
  }
  hand = Math.min(hand, marked);
  return { marked, bulk: marked - hand };
}

/** The phrases saved from this book. */
function phrasesFrom(book: Book, lang: string): number {
  return phraseStore.list(lang).filter((p) => p.book === book.title).length;
}

/**
 * "12 words from this book are Learning.", or with more than one middle level "12 words from this book are Learning or
 * Familiar.": the count takes words at every middle level, so the line names them all (promise C-027).
 */
export function wordsAtMiddleLevels(count: number, names: readonly string[]): string {
  const levelsSaid = names.length <= 1 ? (names[0] ?? 'Learning') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
  return `${count === 1 ? '1 word' : `${formatCount(count)} words`} from this book ${count === 1 ? 'is' : 'are'} ${levelsSaid}.`;
}

/**
 * The book's different saved words at one of the reader's own levels (between unknown and known, on the path), the
 * ones the book uses most first: the words "N words from this book are Learning" (or "Learning or Familiar") counts and "Practise them" practises.
 */
function learningWords(words: ReadonlyMap<string, number>, lang: string): string[] {
  const config = levels.value;
  const off = offPath.value;
  const saved = new Map<string, number>();
  for (const [key, count] of words) {
    const level = displayLevel(config, vocabulary.level(lang, key));
    if (level === UNKNOWN || level === KNOWN || off.has(level)) continue;
    const word = vocabulary.levelWord(lang, key);
    saved.set(word, (saved.get(word) ?? 0) + count);
  }
  return [...saved].sort((a, b) => b[1] - a[1]).map(([word]) => word);
}

/** The whole book as pages to practise for: its words, and the phrases saved from it. */
function wholeBook(book: Book, lang: string, sectionIndex: number, words: ReadonlyMap<string, number>): PagesAhead {
  const phrases = new Map(phraseStore.list(lang).filter((p) => p.book === book.title).map((p) => [p.id, 1]));
  return { book, language: lang, sectionIndex, label: book.title, kind: 'next', pages: null, scan: { words: new Map(words), phrases } };
}
