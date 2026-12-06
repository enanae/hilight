/**
 * The first pass (story SP4): one word at a time on a card with its sentence, the next card showing under it. Swipe
 * right or press Know it; swipe left or press Not sure. A name and Not for me are in the row below, 14 px away. The
 * top line shows the last answer and Undo. The next word comes at once, and the pressed button stays where it was.
 */
import type { JSX } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { skipName, type Answer, type Sort, type SortItem } from '../../../pile/pile';
import { Icon } from '../Icon';
import { CardSentence, Key, TopLine, WordHead } from './sort-parts';
import { longerWord, offersNotAWord } from './not-a-word';
import { useSwipe } from './use-swipe';
import { useSteadyHeight } from './use-steady-height';

const ANSWER_NAMES: Record<Answer, string> = {
  know: 'Know it',
  unsure: 'Not sure',
  name: 'A name',
  skip: 'Not for me',
};

/** Whether a finger is the likely pointer: the first card then says which way to swipe. */
const touchFirst = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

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
  const last = previous && said ? `${previous.word}: ${said === 'skip' ? skipName(sort, previous.word) : ANSWER_NAMES[said]}` : null;
  const card = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useSteadyHeight(body, 'pass', sort.at);
  useSwipe(card, (side) => onAnswer(side === 'right' ? 'know' : 'unsure'), sort.at);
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
      <div ref={body} class="sort-body sort-pass">
        <TopLine
          label={sort.at === 0 && touchFirst() ? 'Swipe right: know it' : ''}
          count={sort.items.length}
          done={sort.at}
          last={last}
          onUndo={sort.at > 0 ? onUndo : null}
        />
        <div class="sort-stack">
          {next && <PassCard item={next} lang={sort.language} under />}
          <PassCard key={sort.at} item={item} lang={sort.language} cardRef={card} />
        </div>
      </div>
      <div class="sort-band">
        {open && <NotAWordSheet word={item.word} longer={open.longer} onLonger={onLonger} onTakeOut={onCut} />}
        <div class="sort-answers">
          <button type="button" class="btn-secondary sort-big" data-key="ArrowLeft" aria-keyshortcuts="ArrowLeft" onClick={() => onAnswer('unsure')}>
            <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />
            <Key>←</Key>
            Not sure
          </button>
          <button type="button" class="btn-secondary sort-big" data-key="ArrowRight" aria-keyshortcuts="ArrowRight" onClick={() => onAnswer('know')}>
            Know it
            <Key>→</Key>
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </div>
        <div class="sort-answers sort-answers-side">
          <button type="button" class="btn-secondary btn-small" data-key="n" aria-keyshortcuts="N" onClick={() => onAnswer('name')}>
            A name
            <Key>N</Key>
          </button>
          <button type="button" class="btn-secondary btn-small" data-key="x" aria-keyshortcuts="X" onClick={() => onAnswer('skip')}>
            Not for me
            <Key>X</Key>
          </button>
          {/* On a computer the top line gives way to the list, and Undo joins the answers, as the laptop study draws it. */}
          <button type="button" class="btn-secondary btn-small sort-undo-lap" disabled={sort.at === 0} onClick={onUndo}>
            Undo
            <Key>Z</Key>
          </button>
          {notAWord && (
            <button type="button" class="btn-secondary btn-small" aria-expanded={open !== null} onClick={ask}>
              Not a word
            </button>
          )}
        </div>
      </div>
    </>
  );
}

/** "好意 looks cut from a longer word": the longer word to sort instead, when the dictionary knows one, or take it out. */
function NotAWordSheet({ word, longer, onLonger, onTakeOut }: { word: string; longer: string | null | undefined; onLonger(longer: string): void; onTakeOut(): void }): JSX.Element {
  return (
    <div class="sort-box sort-not-a-word" role="group" aria-label="Not a word">
      <p class="sort-heading book-lang">{word} looks cut from a longer word</p>
      {longer === undefined && <p class="sort-note">Looking for it…</p>}
      {longer && (
        <p class="sort-note">
          Part of <b class="book-lang">{longer}</b>?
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
          Just take {word} out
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
}: {
  item: SortItem;
  lang: string;
  under?: boolean;
  cardRef?: RefObject<HTMLDivElement | null>;
}): JSX.Element {
  return (
    <div ref={cardRef} class={under ? 'sort-card under' : 'sort-card'} aria-hidden={under || undefined}>
      {!under && (
        <>
          <span class="sort-swipe-label sort-swipe-yes" aria-hidden="true">
            Know it
          </span>
          <span class="sort-swipe-label sort-swipe-no" aria-hidden="true">
            Not sure
          </span>
        </>
      )}
      <WordHead item={item} />
      <CardSentence item={item} lang={lang} />
    </div>
  );
}
