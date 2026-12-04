/**
 * The batch beside the card on a computer (story SP12, as the laptop study draws it): every word of the sort, the
 * one being sorted outlined, each wearing what it got so far and saying it, or how often it was met. At the check
 * the list is the check: a click on a word switches it between Know it and Not sure.
 */
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { outcomeOf, shownWord, skipName, unsure, type Answer, type Outcome, type Sort } from '../../../pile/pile';
import { UNKNOWN } from '../../../types';
import { LevelMark } from '../LevelMark';
import { outcomeName } from './sort-parts';

const ANSWER_NAMES: Record<Answer, string> = {
  know: 'Know it',
  unsure: 'Not sure',
  name: 'A name',
  skip: 'Not for me',
};

interface Props {
  sort: Sort;
  /** At the check: switch a word between Know it and Not sure. */
  onFlip(index: number): void;
}

export function SortList({ sort, onFlip }: Props): JSX.Element {
  const cards = unsure(sort);
  const current = sort.step === 'pass' ? sort.at : sort.step === 'cards' ? sort.items.indexOf(cards[sort.card]!) : -1;
  const list = useRef<HTMLUListElement>(null);
  // The word being sorted stays in view as the sort goes past the rows shown (Bjørn, Mateus).
  useEffect(() => list.current?.querySelector('li.now')?.scrollIntoView({ block: 'nearest' }), [current]);
  return (
    <ul ref={list} class="sort-list" aria-label="This sort">
      {sort.items.map((item, i) => {
        const given = sort.answers[i];
        const card = given === 'unsure' ? cards.indexOf(item) : -1;
        const chosen: Outcome | undefined = card >= 0 && card < sort.card ? sort.cards[card] : undefined;
        const shown: Outcome = chosen ?? (given ? outcomeOf(given) : { level: UNKNOWN });
        const said = chosen ? outcomeName(chosen) : given === 'skip' ? skipName(sort, item.word) : given ? ANSWER_NAMES[given] : `met ${item.met}`;
        const row = (
          <>
            <ListWord outcome={shown} lang={sort.language}>
              {shownWord(item)}
            </ListWord>
            <span class="sort-list-said">{said}</span>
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
  if (outcome === 'skip') return <span class="sort-list-word sort-outside-word book-lang">{children}</span>;
  if (outcome === 'name') return <span class="sort-list-word sort-name-word book-lang">{children}</span>;
  return (
    <LevelMark level={outcome.level} class="sort-list-word book-lang" lang={lang}>
      {children}
    </LevelMark>
  );
}
