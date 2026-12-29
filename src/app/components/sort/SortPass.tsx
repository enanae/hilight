/**
 * The pass (story SP4, GR3; design 19 of "Not sure", Ane, 28 Dec 2026): one word at a time on a flashcard only as tall as
 * what it holds, the next card's edge showing under it. The levels are there from the start: one press gives the word its
 * level, saved at once, and the next word comes. The word just answered stands above the card with its definition, so
 * that every word is learned from, also one answered in a hurry. A reader who wants the definition first asks for it.
 *
 * A swipe to the right is Known and one to the left is Unknown, each named on the card's corner while it is dragged. On a
 * phone Ignore sits beside Close in the bottom band and Undo, named with the last word, at the end of the title row. The
 * levels stay where they were from word to word, and when the definition is shown: on a phone its button stands above the
 * levels and the card grows upwards, and in the column beside the book the button stands beside the word, where the
 * definition then comes.
 */
import { ACTION_KEYS, dataKey, keyLabel } from '../../action-keys';
import type { JSX } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { shownWord, type Sort, type SortItem } from '../../../pile/pile';
import { KNOWN, UNKNOWN } from '../../../types';
import { answerWord, cutWordOut, undoAnswer } from '../../sort';
import { FrameSlot } from '../frame/FrameSlot';
import { Icon } from '../Icon';
import { LevelBand } from '../word-panel/LevelBand';
import { longerWord, offersNotAWord } from './not-a-word';
import { SortCard } from './SortCard';
import { Key, outcomeSaid, ShortDefinition, SortedWord, TopLine } from './sort-parts';
import { useCrowded } from './use-crowded';
import { useSteadyHeight } from './use-steady-height';
import { useSwipe } from './use-swipe';

interface Props {
  sort: Sort;
  /** In the column beside the book, on a computer or an iPad: the levels follow the card, and the button for the definition stands on it. */
  inColumn: boolean;
  /** Not a word (Chinese, Japanese): sort the longer word it was cut from in its place. */
  onLonger(longer: string): void;
}

export function SortPass({ sort, inColumn, onLonger }: Props): JSX.Element {
  const { at, items, language: lang } = sort;
  const item = items[at]!;
  const last = items[at - 1];
  const given = last ? outcomeSaid(sort, last.word) : '';
  const card = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // The word whose definition was asked for: each card starts without it.
  const [shownFor, setShownFor] = useState<string | null>(null);
  const shown = shownFor === item.word;
  // A card grows with its definition, and the next one does not keep that height.
  useSteadyHeight(body, shown ? `shown ${at}` : 'pass', at);
  const crowded = useCrowded(body, at);
  // The whole room above the answers takes the swipe, not the card alone, whose height follows its sentence.
  useSwipe(card, (side) => answerWord({ level: side === 'right' ? KNOWN : UNKNOWN }), at, body);
  const cameBack = useCameBack(at);
  const showButton = (
    <button
      type="button"
      class={`btn-secondary sort-show ${inColumn ? 'btn-small' : 'sort-wide'}`}
      data-key={dataKey('show')}
      aria-keyshortcuts={ACTION_KEYS.show}
      onClick={() => setShownFor(shown ? null : item.word)}
    >
      {shown ? 'Hide the definition' : 'Show the definition'}
      <Key>{keyLabel('show')}</Key>
    </button>
  );
  return (
    <>
      <div ref={body} class={crowded ? 'sort-body sort-pass crowded' : 'sort-body sort-pass'}>
        <TopLine count={items.length} done={at} last={last ? `${shownWord(last)}: ${given}` : null} onUndo={undoAnswer} />
        {last && <LastWord key={last.word} item={last} lang={lang} given={given} />}
        <div class="sort-stack">
          {at + 1 < items.length && <div class="sort-card under" aria-hidden="true" />}
          <SortCard key={item.word} item={item} lang={lang} cardRef={card} shown={shown} showButton={inColumn ? showButton : null} cameBack={cameBack} />
        </div>
      </div>
      <div class={inColumn ? 'sort-beside' : 'sort-band'}>
        {!inColumn && showButton}
        {/* No `key`: two quick presses on a level answer two words (press-guard.ts), and a reader at the keyboard keeps the focus. */}
        <LevelBand current={null} label={`Level of ${item.word}`} asks onChoose={(level) => answerWord({ level })} />
        <SideAnswers key={item.word} item={item} lang={lang} onLonger={onLonger} />
      </div>
    </>
  );
}

/** The word just answered, wearing its level, with its definition and the level's name, as a row of the list at the end: above the card, until the next answer replaces it. */
function LastWord({ item, lang, given }: { item: SortItem; lang: string; given: string }): JSX.Element {
  return (
    <p class="sort-last" aria-live="polite">
      <SortedWord item={item} lang={lang} class="sort-last-word" />
      <ShortDefinition item={item} lang={lang} class="sort-last-definition" />
      <span class="sort-last-level">{given}</span>
    </p>
  );
}

/** Ignore and, in Chinese and Japanese, Not a word: beside Close on a phone (GR3), in the thumb's reach; under the levels in the column on a computer. */
function SideAnswers({ item, lang, onLonger }: { item: SortItem; lang: string; onLonger(longer: string): void }): JSX.Element {
  // Not a word's sheet: null when shut, with the longer word undefined while it is looked for.
  const [asking, setAsking] = useState<{ longer: string | null | undefined } | null>(null);
  const ask = () => {
    if (asking) return setAsking(null);
    setAsking({ longer: undefined });
    void longerWord(item.sentence, item.word, lang).then((longer) => setAsking((now) => now && { longer }));
  };
  return (
    <>
      {asking && <NotAWordSheet word={item.word} longer={asking.longer} onLonger={onLonger} onTakeOut={cutWordOut} />}
      <div class="sort-side-answers">
        <FrameSlot name="last-start">
          <button type="button" class="btn btn-secondary sort-side" data-key={dataKey('ignore')} aria-keyshortcuts={ACTION_KEYS.ignore} onClick={() => answerWord('skip')}>
            Ignore
            <Key>{keyLabel('ignore')}</Key>
          </button>
          {offersNotAWord(lang) && (
            <button type="button" class="btn btn-secondary sort-side" aria-expanded={asking !== null} onClick={ask}>
              Not a word
            </button>
          )}
        </FrameSlot>
      </div>
    </>
  );
}

/** Whether the card shown was brought back by Undo: the place in the sort went back. Kept until the place changes, however often the card is drawn again. */
function useCameBack(at: number): boolean {
  const shown = useRef({ at, cameBack: false });
  if (shown.current.at !== at) shown.current = { at, cameBack: at < shown.current.at };
  return shown.current.cameBack;
}

/** "好意 looks like part of a longer word": the longer word to sort instead, when the dictionary knows one, or take it out. */
function NotAWordSheet({ word, longer, onLonger, onTakeOut }: { word: string; longer: string | null | undefined; onLonger(longer: string): void; onTakeOut(): void }): JSX.Element {
  return (
    <div class="sort-box sort-not-a-word" role="group" aria-label="Not a word">
      <p class="sort-heading book-lang">{word} looks like part of a longer word</p>
      {longer === undefined && <p class="sort-note">Looking for the longer word…</p>}
      {longer && (
        <p class="sort-note">
          Is it part of <b class="book-lang">{longer}</b>?
        </p>
      )}
      <div class="sort-not-a-word-actions">
        {longer && (
          <button type="button" class="btn-primary sort-wide" onClick={() => onLonger(longer)}>
            Sort {longer} instead
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        )}
        <button type="button" class="btn-secondary sort-wide" onClick={onTakeOut}>
          Ignore {word} in every book
        </button>
      </div>
    </div>
  );
}
