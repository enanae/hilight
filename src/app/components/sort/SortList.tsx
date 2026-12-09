/**
 * The batch beside the card on a computer (story SP12, as the laptop study draws it): every word of the sort, the
 * one being sorted outlined, each wearing what it got so far and saying it, or how often it was met. At the check
 * the list is the check: a click on a word switches it between Know it and Not sure.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../Icon';
import { outcomeAt, outcomeOf, shownWord, skipName, unsure, type Answer, type Outcome, type Sort } from '../../../pile/pile';
import { UNKNOWN, type Level } from '../../../types';
import { LevelMark } from '../LevelMark';
import { AnswerMark } from './SortCheck';
import { outcomeName } from './sort-parts';
import { isRightToLeft } from '../../../text/script';

// After the pass, a Know it answer is named by its level, as everywhere else (R18 Q8).
const ANSWER_NAMES: Record<Answer, string> = {
  know: 'Known',
  unsure: 'Not sure',
  name: 'Ignored',
  skip: 'Ignored',
};

interface Props {
  sort: Sort;
  /** At the check: switch a word between Know it and Not sure. */
  onFlip(index: number): void;
  /** At the check: a level chosen on a word's level strip (design rule 1). */
  onLevel(index: number, level: Level): void;
  /** The short check (SF3): at the check, the Know it words are one row, which opens to them. */
  short?: boolean;
}

export function SortList({ sort, onFlip, onLevel, short = false }: Props): JSX.Element {
  const cards = unsure(sort);
  // The rows folded are those answered Know it when the check opened: a row changed there stays where it is.
  const [folded, setFolded] = useState<ReadonlySet<number>>(new Set());
  const [unfolded, setUnfolded] = useState(false);
  useEffect(() => {
    setUnfolded(false);
    setFolded(new Set(short && sort.step === 'check' ? sort.items.flatMap((_, i) => (sort.answers[i] === 'know' ? [i] : [])) : []));
  }, [sort.step]);
  const current = sort.step === 'pass' ? sort.at : sort.step === 'cards' ? sort.items.indexOf(cards[sort.card]!) : -1;
  const list = useRef<HTMLUListElement>(null);
  // The word being sorted stays in view as the sort goes past the rows shown (Bjørn, Mateus).
  useEffect(() => list.current?.querySelector('li.now')?.scrollIntoView({ block: 'nearest' }), [current]);
  return (
    // A right-to-left book's words run and line up from the right, as Vocabulary's rows do (R23 youssef-15).
    <ul ref={list} class="sort-list" aria-label="Words to sort" dir={isRightToLeft(sort.language) ? 'rtl' : undefined}>
      {folded.size > 0 && (
        <li>
          <button type="button" class="sort-check-fold" aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)}>
            <span dir="ltr">
              {folded.size} {ANSWER_NAMES.know}
            </span>
            <Icon name="chevron-down" class="sort-fold-arrow" />
          </button>
        </li>
      )}
      {sort.items.map((item, i) => {
        if (folded.has(i) && !unfolded) return null;
        const given = sort.answers[i];
        const card = given === 'unsure' ? cards.indexOf(item) : -1;
        const chosen: Outcome | undefined = card >= 0 && card < sort.card ? sort.cards[card] : undefined;
        const shown: Outcome = chosen ?? (sort.step === 'check' ? outcomeAt(sort, i) : given ? outcomeOf(given) : { level: UNKNOWN });
        const said = chosen ? outcomeName(chosen) : given === 'skip' ? skipName(sort, item.word) : given ? ANSWER_NAMES[given] : metShort(item.met);
        const row = (
          <>
            {sort.step === 'check' ? (
              <AnswerMark word={item.word} outcome={shown} lang={sort.language} class="sort-list-word" onLevel={(level) => onLevel(i, level)}>
                {shownWord(item)}
              </AnswerMark>
            ) : (
              <ListWord outcome={shown} lang={sort.language}>
                {shownWord(item)}
              </ListWord>
            )}
            <span class="sort-list-said" dir="ltr">
              {said}
            </span>
          </>
        );
        return (
          <li key={item.word} class={i === current ? 'now' : undefined} aria-current={i === current || undefined}>
            {sort.step === 'check' ? (
              <button type="button" class="sort-list-row" onClick={() => onFlip(i)}>
                {row}
              </button>
            ) : (
              <div class="sort-list-row">{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ListWord({ outcome, lang, children }: { outcome: Outcome; lang: string; children: string }): JSX.Element {
  if (outcome === 'skip' || outcome === 'name') return <span class="sort-list-word sort-ignored-word book-lang">{children}</span>;
  return (
    <LevelMark level={outcome.level} class="sort-list-word book-lang" lang={lang}>
      {children}
    </LevelMark>
  );
}

/** How often a word was met, as its card says it: "Not met yet", "Met once", "Met 6 times". */
function metShort(met: number): string {
  return met === 0 ? 'Not seen yet' : met === 1 ? 'Seen once' : `Seen ${met} times`;
}
