/** The row in the Reading log that opens one of the reader's hardest pages again. Nothing is shown when there is none. */
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { hardestSittings } from '../../../diary/earlier-page';
import type { Sitting } from '../../../diary/sittings';
import { bookText } from '../../../text/script';
import { hasItsBook, pageAfter, readingAgain } from '../../earlier-page';
import { shelf } from '../../shelf';
import { Icon } from '../Icon';
import { WhyThisPage } from './WhyThisPage';
import { useAnswer } from '../../use-answer';

export function EarlierPageRow({ sittings }: { sittings: readonly Sitting[] }): JSX.Element | null {
  const hardest = useMemo(() => hardestSittings(sittings, Date.now()).filter(hasItsBook), [sittings, shelf.value]);
  const page = useAnswer({ about: [], again: [hardest], isLong: true, ask: () => pageAfter(hardest, null) });
  if (hardest.length === 0 || page === null) return null;
  return (
    <section class="diary-earlier" aria-labelledby="diary-earlier-title" aria-busy={page === undefined}>
      <h3 id="diary-earlier-title" class="diary-day-head">
        Read an earlier page again
      </h3>
      {/* While the page is looked for in the book, its room is kept, so that the days under it do not move. */}
      {page === undefined ? (
        <div class="diary-earlier-row" />
      ) : (
        <button type="button" class="diary-earlier-row" onClick={() => (readingAgain.value = { page, sittings: hardest })}>
          <span>
            <span class="diary-earlier-line book-lang" {...bookText(page.sitting.language)}>
              {page.firstSentence}
            </span>
            <WhyThisPage sitting={page.sitting} />
          </span>
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      )}
    </section>
  );
}
