/**
 * The batch beside the card on a computer (story SP12, as the laptop study draws it): every word of the sort, the one
 * being sorted outlined, each wearing the level it has now and saying it, or how often it was met until it is sorted.
 */
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { skipName, type Sort } from '../../../pile/pile';
import { outcomeNow } from '../../sort';
import { vocabularyVersion } from '../../state';
import { scrollWithin } from '../../scroll-within';
import { isRightToLeft } from '../../../languages/writing';
import { outcomeName, SortedWord } from './sort-parts';

export function SortList({ sort }: { sort: Sort }): JSX.Element {
  void vocabularyVersion.value;
  const list = useRef<HTMLUListElement>(null);
  // The word being sorted stays in view as the sort goes past the rows shown (Bjørn, Mateus). Only the list scrolls:
  // scrollIntoView also scrolled the column around it, which moved the answers under the pointer by 2 to 16 px.
  useEffect(() => {
    const row = list.current?.querySelector('li.now');
    if (list.current && row) scrollWithin(list.current, row);
  }, [sort.at]);
  return (
    // A right-to-left book's words run and line up from the right, as Vocabulary's rows do (R23 youssef-15).
    <ul ref={list} class="sort-list" aria-label="Words to sort" dir={isRightToLeft(sort.language) ? 'rtl' : undefined}>
      {sort.items.map((item, i) => (
        <li key={item.word} class={i === sort.at ? 'now' : undefined} aria-current={i === sort.at || undefined}>
          <div class="sort-list-row">
            <SortedWord item={item} lang={sort.language} class="sort-list-word" />
            <span class="sort-list-said" dir="ltr">
              {i < sort.at ? outcomeName(outcomeNow(sort.language, item.word), skipName(sort, item.word)) : metShort(item.met)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** How often a word was met: "Not seen yet", "Seen once", "Seen 6 times". */
function metShort(met: number): string {
  return met === 0 ? 'Not seen yet' : met === 1 ? 'Seen once' : `Seen ${met} times`;
}
