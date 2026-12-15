/**
 * An inner page of Settings that can be tried on the reader's own book (story S2, shared parts SP3): the book card
 * pinned at the top, with the Text choices (theme, size, line spacing) or the levels under it. Only settings that can
 * be seen on the book card live here (design rule 3). The card has a fixed height, so nothing under it moves when it
 * changes.
 */
import type { JSX } from 'preact';
import { BookCard } from './BookCard';
import { MarksTab } from './MarksTab';
import { PageTab } from './PageTab';

export function TryOnPage({ tab }: { tab: 'page' | 'marks' }): JSX.Element {
  return (
    <div class="try-on">
      <div class="try-pinned">
        <BookCard />
      </div>
      <div class="try-panel">{tab === 'page' ? <PageTab /> : <MarksTab />}</div>
    </div>
  );
}
