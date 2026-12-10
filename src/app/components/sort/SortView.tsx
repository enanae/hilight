/**
 * Sort (stories SP2 to SP8), opened from the desk's tray: the start screen, then one sort through its pass, its
 * check, its Not sure cards and its end. It opens where Practice does (PracticeFrame): beside the book on a computer,
 * over it on a phone. Close works on every screen and keeps a sort left half done (SP8); every level saved shows on
 * the page at once.
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  answer,
  changeAnswer,
  chooseLevelAtCheck,
  changeAtEnd,
  chooseCard,
  cutOut,
  gettingHarder,
  roundSize,
  roundTake,
  saveCheck,
  startSort,
  startLevelCards,
  sameOutcome,
  unsure,
  replaceItem,
  undo,
  type Answer,
  type Before,
  type Candidate,
  type Outcome,
  type Sort,
  type SourceId,
} from '../../../pile/pile';
import { normalizeWord } from '../../../text/tokenizer';
import { isNotForMe } from '../../../vocab/not-for-me';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader } from '../../actions';
import { isNameKey, joinWords } from '../../corrections';
import { bookIdOf } from '../../diary';
import { beforeOf, levelsFromEnd, sortTitle, tappedItems, closeSort, draftHere, itemsFor, readPile, restoreWords, saveOutcomes, sort, sortSize, itemsSoon, sortStraight, startReading, roundAtEnd, goOnHere, goOnFromRound, sortedEarlier } from '../../sort';
import { footersMoved } from '../Toasts';
import { language } from '../../state';
import { PracticeFrame, practiceInColumn } from '../practice/PracticeFrame';
import { SortList } from './SortList';
import { SortCard } from './SortCard';
import { GiveLevelCard, GiveLevelsDone } from './GiveLevelCard';
import { pressFor } from './sort-keys';
import { SortCheck } from './SortCheck';
import { SortEnd } from './SortEnd';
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
  if (sources === null && levelsFromEnd.peek() === null) return null;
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
  // The focus goes into the sort when it opens, so that its keys (SP12) work at once; only there.
  useEffect(() => root.current?.focus({ preventScroll: true }), []);
  return (
    <PracticeFrame title={sortTitle.value} onClose={closeSort} columnClass="sort-column" low>
      <div
        ref={root}
        class="sort"
        tabIndex={-1}
        onKeyDown={(event) => root.current && pressFor(root.current, event)}
        // A click leaves no focus on the button clicked, so that Enter then means the screen's own Enter (Save, Sort N
        // words), not that button again (Lars, Mateus: Enter changed a row). Keys and Tab keep their focus.
        onClick={(event) => {
          if (event.detail > 0 && (event.target as Element).closest('button')) root.current?.focus({ preventScroll: true });
        }}
      >
        <SortScreens {...pile} />
      </div>
    </PracticeFrame>
  );
}

function SortScreens({ sources, refresh }: PileProps): JSX.Element | null {
  const lang = language.value;
  const current = sort.value;
  const [sorting, setSorting] = useState(false);
  const [chosen, setChosen] = useState<SourceId | null>(null);
  // On a computer the batch is listed beside the card (SP12); chosen once, as the frame is. Only where the column
  // has room for both: beside the list on an iPad held upright, the card was a strip 70 px wide, one letter a line,
  // and its answers moved with every word (R21, stefan-1 and stefan-2). There it is the card alone, as on a phone.
  const [wide] = useState(() => practiceInColumn() && roomForList());
  // A pressed button the next screen does not have takes the focus with it: it comes back to the sort, for its keys.
  useEffect(() => {
    if (document.activeElement === document.body) document.querySelector<HTMLElement>('.sort')?.focus({ preventScroll: true });
  });
  // Opened from a chapter's end for the words a tap marked there (QM5): straight to their cards.
  const [fromEnd] = useState(levelsFromEnd.peek());
  useEffect(() => {
    if (fromEnd) void begin('tapped', fromEnd.map((word) => ({ word, met: 0, ahead: 0, looked: 0 })));
  }, []);
  // "Give levels" while the cards of words a tap marked are shown (QM5, QM6).
  const giving = sorting && current?.source === 'tapped' && current.step !== 'end';
  useEffect(() => {
    sortTitle.value = giving || (fromEnd !== null && current?.step === 'end') ? 'Give levels' : 'Sort words';
  });
  useEffect(() => () => void (sortTitle.value = 'Sort words'), []);
  // Opened straight into a round of "Before you read" (SF4, SF5): it starts as soon as the words are read.
  const [straight, setStraight] = useState(sortStraight.peek());
  useEffect(() => {
    if (!straight || !sources) return;
    const before = sources.find((s) => s.id === 'before');
    if (!before) return setStraight(false);
    void begin('before', before.words.slice(0, roundTake(before, sortSize.peek()))).finally(() => setStraight(false));
  }, [sources]);
  // At the end, the pile is read again, for "Sort 6 more".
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
    if (source === 'tapped') {
      const items = await tappedItems(book, lang, words);
      sort.value = startLevelCards(lang, bookIdOf(book), items, Object.fromEntries(items.map(({ word }) => [word, beforeOf(lang, word)])));
    } else {
      sort.value = startSort(lang, bookIdOf(book), source, await itemsSoon(book, lang, words));
    }
    setSorting(true);
    // "Sort 6 more" starts at the top, with the word and the first rows in view, not where the end page was scrolled.
    for (let box = document.querySelector('.sort'), up = 0; box && up < 4; box = box.parentElement, up++) box.scrollTop = 0;
    for (const list of document.querySelectorAll('.sort-list, .sort-lap-card')) list.scrollTop = 0;
  }

  if (!sorting || !current) {
    if (!sources || straight || fromEnd) return null;
    const source = sources.find((s) => s.id === chosen)?.id ?? sources[0]?.id ?? null;
    return (
      <SortStart
        sources={sources}
        chosen={source}
        onChoose={setChosen}
        draft={draftHere()}
        onCarryOn={() => setSorting(true)}
        onBegin={(words) => (source ? begin(source, words) : undefined)}
        onBack={closeSort}
      />
    );
  }

  const set = (next: typeof current) => (sort.value = next);
  const onUndo = () => {
    const { sort: back, restore } = undo(current);
    set(back);
    if (restore.length > 0) void restoreWords(lang, current.before, restore);
  };

  const screen = sortScreen(current);
  // The words a tap marked have no list beside their cards (study 3A).
  if (!wide || current.step === 'end' || current.source === 'tapped') return screen;
  return (
    <div class="sort-lap">
      <SortList
        sort={current}
        short={current.source === 'before'}
        onFlip={(i) => set(changeAnswer(current, i, current.answers[i] === 'know' ? 'unsure' : 'know'))}
        onLevel={(i, level) => set(chooseLevelAtCheck(current, i, level))}
      />
      <div class="sort-lap-card">{screen}</div>
    </div>
  );

  function sortScreen(current: NonNullable<typeof sort.value>): JSX.Element {
    switch (current.step) {
      case 'pass':
        return <SortPass sort={current} onAnswer={(a: Answer) => set(answer(current, a))} onUndo={onUndo} onLonger={(longer) => void sortLonger(current, longer)} onCut={() => set(cutOut(current))} />;
      case 'check':
        return (
          <SortCheck
            sort={current}
            compact={wide}
            short={current.source === 'before'}
            onChange={(i, a) => set(changeAnswer(current, i, a))}
            onLevel={(i, level) => set(chooseLevelAtCheck(current, i, level))}
            onUndo={onUndo}
            onSave={() => {
              const before: Record<string, Before> = Object.fromEntries(current.items.map(({ word }) => [word, beforeOf(lang, word)]));
              const saved = saveCheck(current, before);
              set(saved.sort);
              void saveOutcomes(lang, saved.save);
            }}
          />
        );
      case 'cards':
        if (current.source === 'tapped') {
          const giveCard = (outcome: Outcome, save: boolean) => {
            const chosenCard = chooseCard(current, outcome);
            if (!chosenCard) return;
            set(chosenCard.sort);
            if (save) void saveOutcomes(lang, { [chosenCard.word]: outcome });
          };
          const word = unsure(current)[current.card]?.word ?? '';
          return (
            <GiveLevelCard
              sort={current}
              onLevel={(level) => giveCard({ level }, true)}
              // Not now leaves the word as it is: still at the level the tap gave, still waiting (QM5).
              onNotNow={() => giveCard({ level: vocabulary.level(lang, word) }, false)}
            />
          );
        }
        return (
          <SortCard
            sort={current}
            onUndo={onUndo}
            onChoose={(outcome) => {
              const chosenCard = chooseCard(current, outcome);
              if (!chosenCard) return;
              set(chosenCard.sort);
              void saveOutcomes(lang, { [chosenCard.word]: outcome });
            }}
          />
        );
      case 'end': {
        if (fromEnd) {
          const given = current.items.filter(({ word }) => current.saved[word] && !sameOutcome(current.saved[word]!, { level: current.before[word]?.level ?? 0 })).length;
          return <GiveLevelsDone given={given} total={current.items.length} onBack={closeSort} />;
        }
        // A word this sort left Unknown still fits its source; "Sort 6 more" starts with other words.
        const justSorted = new Set(current.items.map((i) => i.word));
        const next = (sources?.find((s) => s.id === current.source)?.words ?? []).filter((w) => !justSorted.has(w.word));
        const size = roundSize(current.source, sortSize.value);
        return (
          <SortEnd
            {...(current.source === 'before' && {
              round: {
                harder: gettingHarder(current),
                onStartReading: startReading,
                atEnd: roundAtEnd.value && { where: roundAtEnd.value, goOn: roundAtEnd.value.part === true ? goOnHere() : null, onGoOn: goOnFromRound },
              },
            })}
            sort={current}
            now={(word) => outcomeNow(lang, word)}
            onChange={(word, outcome) => {
              set(changeAtEnd(current, word, outcome));
              void saveOutcomes(lang, { [word]: outcome });
            }}
            more={Math.min(size, next.length)}
            earlier={sortedEarlier.value}
            onMore={() => {
              sortedEarlier.value += current.items.length;
              void begin(current.source, next.slice(0, size));
            }}
            onBack={closeSort}
            onUndoAll={() => {
              void restoreWords(
                lang,
                current.before,
                current.items.map((i) => i.word),
              ).then(refresh);
              sort.value = null;
              setSorting(false);
            }}
          />
        );
      }
    }
  }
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
  const readTo = item.readTo ?? 0;
  const met = item.places.filter((p) => p <= readTo).length;
  sort.value = replaceItem(now, now.at, { ...item, met, ahead: item.places.length - met });
}

/**
 * Whether Sort's column holds the list and a readable card side by side: the column is min(40rem, 100vw - 22.5rem)
 * wide (panel-frame.css), the list 12.5rem (sort.css), and a card needs about 20rem for its word and sentence.
 */
const LIST_BESIDE_CARD = '(min-width: 55rem)';
function roomForList(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(LIST_BESIDE_CARD).matches;
}

/** Where a word is now: Not for me, a name, or its level. */
function outcomeNow(lang: string, word: string): Outcome {
  if (isNotForMe(lang, word)) return 'skip';
  if (isNameKey(lang, word)) return 'name';
  return { level: vocabulary.level(lang, word) };
}
