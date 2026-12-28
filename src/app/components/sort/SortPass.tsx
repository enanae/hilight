/**
 * The first pass (story SP4, GR3): one word at a time on a flashcard only as tall as what it holds, the next card's
 * edge showing under it. Swipe right or press Know it; swipe left or press Not sure: while dragged the card tilts and
 * the answer it is heading for shows on its top corner, so it needs no instruction. On a phone Ignore sits beside Close
 * in the bottom band and Undo, named with the last word, at the end of the title row. The next word comes at once, and
 * the pressed button stays where it was.
 */
import { ACTION_KEYS, bothKeys, bothShortcuts, dataKey, keyLabel } from '../../action-keys';
import type { JSX } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { shownWord, skipName, type Answer, type Sort, type SortItem } from '../../../pile/pile';
import { Icon } from '../Icon';
import { CardSentence, Key, longestPiece, TopLine, WordHead } from './sort-parts';
import { longerWord, offersNotAWord } from './not-a-word';
import { useSwipe } from './use-swipe';
import { useCrowded } from './use-crowded';
import { useSteadyHeight } from './use-steady-height';
import { FrameSlot } from '../frame/FrameSlot';

const ANSWER_NAMES: Record<Answer, string> = {
  know: 'Know it',
  unsure: 'Not sure',
  name: 'A name',
  skip: 'Ignore',
};

interface Props {
  sort: Sort;
  onAnswer(answer: Answer): void;
  onUndo(): void;
  /** Not a word (Chinese, Japanese): sort the longer word it was cut from in its place. */
  onLonger(longer: string): void;
  /** Not a word, with no longer word to sort instead: the word is taken out, as Not for me is, and called Not a word. */
  onCut(): void;
}

export function SortPass({ sort, onAnswer, onUndo, onLonger, onCut }: Props): JSX.Element {
  const item = sort.items[sort.at]!;
  const next = sort.items[sort.at + 1];
  const previous = sort.at > 0 ? sort.items[sort.at - 1]! : null;
  const said = sort.answers[sort.at - 1];
  const last = previous && said ? `${shownWord(previous)}: ${said === 'skip' ? skipName(sort, previous.word) : ANSWER_NAMES[said]}` : null;
  const card = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useSteadyHeight(body, 'pass', sort.at);
  const crowded = useCrowded(body, sort.at);
  // The whole room above the answers takes the swipe, not the card alone, whose height follows its sentence.
  useSwipe(card, (side) => onAnswer(side === 'right' ? 'know' : 'unsure'), sort.at, body);
  const cameBack = useCameBack(sort.at);
  const notAWord = offersNotAWord(sort.language);
  // Not a word's sheet, for the word shown: null when shut, undefined while the longer word is looked for.
  const [asking, setAsking] = useState<{ at: number; longer: string | null | undefined } | null>(null);
  const open = asking?.at === sort.at ? asking : null;
  const ask = () => {
    if (open) return setAsking(null);
    const at = sort.at;
    setAsking({ at, longer: undefined });
    void longerWord(item.sentence, item.word, sort.language).then((longer) => setAsking((now) => (now?.at === at ? { at, longer } : now)));
  };
  return (
    <>
      <div ref={body} class={crowded ? 'sort-body sort-pass crowded' : 'sort-body sort-pass'}>
        <TopLine
          label=""
          count={sort.items.length}
          done={sort.at}
          last={last}
          onUndo={sort.at > 0 ? onUndo : null}
        />
        <div class="sort-stack">
          {next && <PassCard item={next} lang={sort.language} under />}
          <PassCard key={sort.at} item={item} lang={sort.language} cardRef={card} cameBack={cameBack} />
          <SortRoom items={sort.items} lang={sort.language} />
        </div>
        {/* The last answer in words, under the card where the eyes are, until the next answer replaces it (motion
            round 7, 2C). Its line is kept when empty, so nothing under it moves on the first answer. */}
        <p class="sort-last" aria-live="polite">
          {last}
        </p>
      </div>
      <div class="sort-band">
        {open && <NotAWordSheet word={item.word} longer={open.longer} onLonger={onLonger} onTakeOut={onCut} />}
        <div class="sort-answers">
          <button type="button" class="btn-secondary sort-big" data-key={dataKey('notKnown')} title={`Press ${bothKeys('notKnown')}`} aria-keyshortcuts={bothShortcuts('notKnown')} onClick={() => onAnswer('unsure')}>
            <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />
            <Key>{keyLabel('notKnown')}</Key>
            Not sure
          </button>
          <button type="button" class="btn-secondary sort-big" data-key={dataKey('known')} title={`Press ${bothKeys('known')}`} aria-keyshortcuts={bothShortcuts('known')} onClick={() => onAnswer('know')}>
            Know it
            <Key>{keyLabel('known')}</Key>
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </div>
        <div class="sort-answers sort-answers-side">
          {/* Beside Close on a phone (GR3), in the thumb's reach; under the answers in the column on a computer. */}
          <FrameSlot name="last-start">
            <button type="button" class="btn btn-secondary sort-side" data-key={dataKey('ignore')} aria-keyshortcuts={ACTION_KEYS.ignore} onClick={() => onAnswer('skip')}>
              Ignore
              <Key>{keyLabel('ignore')}</Key>
            </button>
            {notAWord && (
              <button type="button" class="btn btn-secondary sort-side" aria-expanded={open !== null} onClick={ask}>
                Not a word
              </button>
            )}
          </FrameSlot>
          {/* On a computer the top line gives way to the list, and Undo joins the answers, as the laptop study draws it. */}
          {/* Nothing to undo: gone but keeping its room, as the phone's Undo does, so the answers never move (design check F-11). */}
          <button type="button" class="btn-secondary btn-small sort-undo-lap" hidden={sort.at === 0} onClick={onUndo}>
            Undo
            <Key>{keyLabel('undo')}</Key>
          </button>
        </div>
      </div>
    </>
  );
}

/** True while the card shown was brought back by Undo: the place in the sort went back since the last draw. */
function useCameBack(at: number): boolean {
  const before = useRef(at);
  const cameBack = at < before.current;
  before.current = at;
  return cameBack;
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

function PassCard({
  item,
  lang,
  under = false,
  cardRef,
  cameBack = false,
}: {
  item: SortItem;
  lang: string;
  under?: boolean;
  cardRef?: RefObject<HTMLDivElement | null>;
  /** Brought back by Undo: it fades in where it was (motion round 7, 3C). */
  cameBack?: boolean;
}): JSX.Element {
  const kind = under ? 'sort-card under' : cameBack ? 'sort-card came-back' : 'sort-card';
  return (
    <div ref={cardRef} class={kind} aria-hidden={under || undefined}>
      {!under && (
        <>
          {/* The answer the card is heading for, on the corner it moves towards, in the words and arrow of its button. */}
          <span class="sort-swipe-label sort-swipe-yes" aria-hidden="true">
            Know it
            <Icon name="chevron-right" size={16} />
          </span>
          <span class="sort-swipe-label sort-swipe-no" aria-hidden="true">
            <Icon name="chevron-left" size={16} />
            Not sure
          </span>
        </>
      )}
      <WordHead item={item} lang={lang} live={!under} />
      <CardSentence item={item} lang={lang} />
    </div>
  );
}


/**
 * Beside the list the answers follow the card: every word of the sort is laid out unseen in the card's place, so the
 * card's room is the tallest word's from the first, and the answers never move down under the pointer when a longer
 * sentence comes (R21, daniel-6: 317 to 342 px). Shown only there (sort.css). Drawn once for the sort's words, not at
 * each answer: finding the longest sentence of every word split every sentence into words again, about 100 ms of an
 * answer on a phone slowed 4 times in Finnish (thread "Remove lag from Next and Previous word", 21 Dec 2026).
 */
function SortRoom({ items, lang }: { items: readonly SortItem[]; lang: string }): JSX.Element {
  return useMemo(
    () => (
      <div class="sort-room" aria-hidden="true">
        {items.map((each) => (
          <div key={each.word} class="sort-card sort-room-card">
            <WordHead item={each} lang={lang} />
            {/* The longest sentence a finger along the bar can bring, so that it too fits the room. */}
            <CardSentence item={{ ...each, sentence: longestPiece(each, lang) ?? each.sentence, samples: undefined }} lang={lang} />
          </div>
        ))}
      </div>
    ),
    [items, lang],
  );
}
