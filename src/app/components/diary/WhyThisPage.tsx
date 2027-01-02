import type { JSX } from 'preact';
import { shownTitle } from '../../book-titles';
import type { Sitting } from '../../../diary/sittings';
import { dateSaid } from '../../../diary/then-levels';

/** How the page was chosen, and when it was read. Not "one of your hardest pages": readers asked who had decided that. */
export function WhyThisPage({ sitting }: { sitting: Sitting }): JSX.Element {
  return (
    <span class="diary-earlier-why">
      This was one of the pages in <bdi>{shownTitle(sitting.book, sitting.title)}</bdi> where you looked up the most words. You read it on {dateSaid(sitting.start).replace(' ', '\u00a0')}.
    </span>
  );
}
