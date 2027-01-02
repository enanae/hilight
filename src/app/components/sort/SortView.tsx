/**
 * Sort (stories SP2 to SP8), opened from the desk's tray: the start screen, then one sort through its pass to its end. It
 * opens where Practice does (PracticeFrame): beside the book on a computer, over it on a phone. Close works on every
 * screen and keeps a sort left half done (SP8); every level is saved when it is given and shows on the page at once.
 */
import type { JSX, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { knownWhenHarder, replaceShown, roundSize, roundTake, startSort, type Candidate, type Sort, type SourceId } from '../../../pile/pile';
import { normalizeWord } from '../../../text/tokenizer';
import { reader } from '../../book-reader';
import { joinWords } from '../../corrections';
import { bookIdOf } from '../../diary';
import { carryOn, closeSort, draftHere, goOnFromRound, goOnHere, itemsFor, itemsSoon, outcomeNow, readPile, restoreWords, roundAtEnd, saveOutcomes, sort, sortedEarlier, sortSize, sortStraight, sortTitle, startReading, tappedItems } from '../../sort';
import { startSortAhead } from '../../sort-ahead';
import { useSheetRises } from '../../use-sheet-rises';
import { language } from '../../state';
import { PLACE_NAMES } from '../../place-names';
import { opensInColumn } from '../frame/frame-place';
import { PracticeFrame } from '../practice/PracticeFrame';
import { footersMoved } from '../Toasts';
import { GiveLevelCard } from './GiveLevelCard';
import { SortEnd } from './SortEnd';
import { pressFor } from './sort-keys';
import { SortList } from './SortList';
import { SortPass } from './SortPass';
import { SortStart } from './SortStart';

type Sources = { id: SourceId; words: Candidate[] }[];

/**
 * The pile is read before the place opens, so that it rises with its first screen drawn: read in the frames it rose
 * in, it froze the page (840 ms on a slow phone) and popped into place (edge paths, motion finding 2). Opened for the
 * words a tap marked (QM5), it opens at once: those cards do not wait for the pile.
 */
export function SortView(): JSX.Element | null {
  const [sources, setSources] = useState<Sources | null>(null);
  const refresh = () => void readPile().then((found) => setSources(found ?? []), () => setSources([]));
  useEffect(refresh, []);
  // The words of the sort's next cards are looked up while Sort is open, so that each card's definition is there.
  useEffect(startSortAhead, []);
  // Another place opened over Sort (Vocabulary from the word panel, a key) closes it as its own Close does.
  useEffect(() => closeSort, []);
  if (sources === null) return null;
  return <SortPlace sources={sources} refresh={refresh} />;
}

interface PileProps {
  /** The pile's sources and their words, as last read; null until read. */
  sources: Sources | null;
  /** Read the pile again. */
  refresh: () => void;
}

function SortPlace(pile: PileProps): JSX.Element {
  const root = useRef<HTMLDivElement>(null);
  // The focus goes into the sort when it opens, so that its keys (SP12) work at once; only there. Opened by a key, the
  // frame has put it on the first choice already (Modal.tsx), inside the sort, where the keys work too.
  useEffect(() => {
    if (!root.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true });
  }, []);
  return (
    <PracticeFrame title={sortTitle.value} onClose={closeSort} columnClass="sort-column" low>
      <div
        ref={root}
        class="sort"
        tabIndex={-1}
        onKeyDown={(event) => root.current && pressFor(root.current, event)}
        // A click leaves no focus on the button clicked, so that Enter then means the screen's own Enter (Sort N
        // words), not that button again (Lars, Mateus: Enter changed a row). Keys and Tab keep their focus.
        onClick={(event) => {
          if (event.detail > 0 && (event.target as Element).closest('button')) root.current?.focus({ preventScroll: true });
        }}
      >
        <SortScreens {...pile} root={root} />
      </div>
    </PracticeFrame>
  );
}

function SortScreens({ sources, refresh, root }: PileProps & { root: RefObject<HTMLDivElement | null> }): JSX.Element | null {
  const lang = language.value;
  const current = sort.value;
  const [sorting, setSorting] = useState(false);
  const [chosen, setChosen] = useState<SourceId | null>(null);
  useSheetRises(root, sorting ? (current?.step ?? '') : 'start');
  // Chosen once, as the frame is.
  const [inColumn] = useState(opensInColumn);
  // A pressed button the next screen does not have takes the focus with it: it comes back to the sort, for its keys.
  useEffect(() => {
    if (document.activeElement === document.body) document.querySelector<HTMLElement>('.sort')?.focus({ preventScroll: true });
  });
  // "Set levels" while the cards of words a tap marked are shown (QM5, QM6).
  const giving = sorting && current?.source === 'tapped' && current.step !== 'end';
  useEffect(() => {
    sortTitle.value = giving ? 'Set levels' : PLACE_NAMES.sort;
  });
  useEffect(() => () => void (sortTitle.value = PLACE_NAMES.sort), []);
  // Opened straight into a round of "Before you read" (SF4, SF5): it starts as soon as the words are read.
  const [straight, setStraight] = useState(sortStraight.peek());
  useEffect(() => {
    if (!straight || !sources) return;
    const before = sources.find((s) => s.id === 'before');
    if (!before) return setStraight(false);
    void begin('before', before.words.slice(0, roundTake(before, sortSize.peek()))).finally(() => setStraight(false));
  }, [sources]);
  // At the end, the pile is read again, for "Sort 5 more".
  useEffect(() => {
    if (sorting && current?.step === 'end') refresh();
  }, [sorting, current?.step]);
  // Each screen pins its own band: a toast keeps above it (the round's end has two buttons there).
  useLayoutEffect(() => {
    footersMoved.value++;
  }, [current?.step]);

  async function begin(source: SourceId, words: Candidate[]): Promise<void> {
    const book = reader.book.peek();
    if (!book || words.length === 0) return;
    const items = await (source === 'tapped' ? tappedItems : itemsSoon)(book, lang, words);
    sort.value = startSort(lang, bookIdOf(book), source, items);
    setSorting(true);
    // "Sort 5 more" starts at the top, with the word and the first rows in view, not where the end page was scrolled.
    for (let box = document.querySelector('.sort'), up = 0; box && up < 4; box = box.parentElement, up++) box.scrollTop = 0;
    for (const list of document.querySelectorAll('.sort-list, .sort-lap-card')) list.scrollTop = 0;
  }

  if (!sorting || !current) {
    if (!sources || straight) return null;
    const source = sources.find((s) => s.id === chosen)?.id ?? sources[0]?.id ?? null;
    return (
      <SortStart
        sources={sources}
        chosen={source}
        onChoose={setChosen}
        draft={draftHere()}
        onCarryOn={() => {
          carryOn();
          setSorting(true);
        }}
        onBegin={(words) => (source ? begin(source, words) : undefined)}
        onBack={closeSort}
      />
    );
  }

  if (current.step === 'end') return <EndOfSort sort={current} sources={sources} refresh={refresh} begin={begin} onUndone={() => setSorting(false)} />;
  // The words a tap marked have no list beside their cards (study 3A).
  if (current.source === 'tapped') return <GiveLevelCard sort={current} />;
  const pass = <SortPass sort={current} inColumn={inColumn} onLonger={(longer) => void sortLonger(current, longer)} />;
  if (!inColumn) return pass;
  // On a computer the batch is listed beside the card (SP12). Only where the column has room for both: beside the list
  // on an iPad held upright, the card was a strip 70 px wide, one letter a line (R21, stefan-1 and stefan-2).
  return (
    <div class="sort-lap">
      {roomForList() && <SortList sort={current} />}
      <div class="sort-lap-card">{pass}</div>
    </div>
  );
}

interface EndProps extends PileProps {
  sort: Sort;
  begin(source: SourceId, words: Candidate[]): Promise<void>;
  /** The whole round was taken back: the start screen again. */
  onUndone(): void;
}

function EndOfSort({ sort: ended, sources, refresh, begin, onUndone }: EndProps): JSX.Element {
  const lang = ended.language;
  const words = ended.items.map((item) => item.word);
  // A word this sort left Unknown still fits its source; "Sort 5 more" starts with other words.
  const next = (sources?.find((s) => s.id === ended.source)?.words ?? []).filter(({ word }) => !words.includes(word));
  const size = roundSize(ended.source, sortSize.value);
  const atEnd = roundAtEnd.value;
  // As the round ended: the box does not come or go above the list while the reader corrects a level in it.
  const [harder] = useState(() => knownWhenHarder(words.map((word) => outcomeNow(lang, word))));
  return (
    <SortEnd
      {...(ended.source === 'before' && {
        round: {
          harder,
          onStartReading: startReading,
          atEnd: atEnd && { where: atEnd, goOn: atEnd.part === true ? goOnHere() : null, onGoOn: goOnFromRound },
        },
      })}
      sort={ended}
      onChange={(word, outcome) => void saveOutcomes(lang, { [word]: outcome })}
      more={Math.min(size, next.length)}
      earlier={sortedEarlier.value}
      onMore={() => {
        sortedEarlier.value += words.length;
        void begin(ended.source, next.slice(0, size));
      }}
      onBack={closeSort}
      onUndoAll={() => {
        void restoreWords(lang, ended.before, words).then(refresh);
        sort.value = null;
        onUndone();
      }}
    />
  );
}

/**
 * Not a word (SP11): the longer word becomes one word (a correction, with its undo), and takes the piece's place in
 * the pass, with its own sentence and places in the book.
 */
async function sortLonger(current: Sort, longer: string): Promise<void> {
  const book = reader.book.peek();
  if (!book) return;
  const lang = current.language;
  joinWords(lang, longer);
  const word = normalizeWord(longer, lang);
  const [item] = await itemsFor(book, lang, [{ word, met: 0, ahead: 0, looked: 0 }]);
  const now = sort.peek();
  if (!item || !now || now.step !== 'pass' || now.items[now.at]?.word !== current.items[current.at]?.word) return;
  sort.value = replaceShown(now, item);
}

/**
 * Whether Sort's column holds the list and a readable card side by side: the column is min(40rem, 100vw - 22.5rem)
 * wide (panel-frame.css), the list 12.5rem (sort.css), and a card needs about 20rem for its word and sentence.
 */
const LIST_BESIDE_CARD = '(min-width: 55rem)';
function roomForList(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(LIST_BESIDE_CARD).matches;
}
