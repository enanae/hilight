/**
 * The first pass (story SP4): one word at a time on a card with its sentence, the next card showing under it. Swipe
 * right or press Know it; swipe left or press Not sure. A name and Not for me are in the row below, 14 px away. The
 * top line shows the last answer and Undo. The next word comes at once, and the pressed button stays where it was.
 */
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Answer, Sort, SortItem } from '../../../pile/pile';
import { Icon } from '../Icon';
import { CardSentence, TopLine, WordHead } from './sort-parts';
import { useSwipe } from './use-swipe';

const ANSWER_NAMES: Record<Answer, string> = { know: 'Know it', unsure: 'Not sure', name: 'A name', skip: 'Not for me' };

/** Whether a finger is the likely pointer: the first card then says which way to swipe. */
const touchFirst = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

interface Props {
  sort: Sort;
  onAnswer(answer: Answer): void;
  onUndo(): void;
}

export function SortPass({ sort, onAnswer, onUndo }: Props): JSX.Element {
  const item = sort.items[sort.at]!;
  const next = sort.items[sort.at + 1];
  const previous = sort.at > 0 ? sort.items[sort.at - 1]! : null;
  const last = previous ? `${previous.word}: ${ANSWER_NAMES[sort.answers[sort.at - 1]!]}` : null;
  const card = useRef<HTMLDivElement>(null);
  useSwipe(card, (side) => onAnswer(side === 'right' ? 'know' : 'unsure'), sort.at);
  return (
    <>
      <div class="sort-body sort-pass">
        <TopLine label={sort.at === 0 && touchFirst() ? 'Swipe right: know it' : ''} count={sort.items.length} done={sort.at} last={last} onUndo={sort.at > 0 ? onUndo : null} />
        <div class="sort-stack">
          {next && <PassCard item={next} lang={sort.language} under />}
          <PassCard key={sort.at} item={item} lang={sort.language} cardRef={card} />
        </div>
      </div>
      <div class="sort-band">
        <div class="sort-answers">
          <button type="button" class="btn-secondary sort-big" onClick={() => onAnswer('unsure')}>
            <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />
            Not sure
          </button>
          <button type="button" class="btn-secondary sort-big" onClick={() => onAnswer('know')}>
            Know it
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </div>
        <div class="sort-answers sort-answers-side">
          <button type="button" class="btn-secondary btn-small" onClick={() => onAnswer('name')}>
            A name
          </button>
          <button type="button" class="btn-secondary btn-small" onClick={() => onAnswer('skip')}>
            Not for me
          </button>
        </div>
      </div>
    </>
  );
}

function PassCard({ item, lang, under = false, cardRef }: { item: SortItem; lang: string; under?: boolean; cardRef?: RefObject<HTMLDivElement | null> }): JSX.Element {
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
