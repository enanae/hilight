/**
 * What the bottom bar is made of, without the open book: how far the reader is, in words, the bar of levels beside
 * "64% known", and ⋯. Footline.tsx fills them from the book, and Settings draws them with example numbers, so a change
 * to the bar changes its pictures in Settings too.
 */
import type { JSX } from 'preact';
import type { Level } from '../../types';
import { percentText } from '../../percent';
import { pagesLeftText } from '../chapter-place';
import { formatCount } from '../format';
import { readShareText } from '../shelf';
import { Icon } from './Icon';

/** "2 pages left in this chapter". */
export function PagesLeft({ pages }: { pages: number }): JSX.Element {
  // "Less than a page left in this chapter" does not fit beside "64% known" on a phone: on the last page it says so.
  if (pages < 1) {
    return (
      <>
        <b>Last page</b> of this chapter
      </>
    );
  }
  return (
    <>
      <b>{pagesLeftText(pages)}</b> in this chapter
    </>
  );
}

/** "34% of the book". */
export function ShareOfBook({ share }: { share: number }): JSX.Element {
  return (
    <>
      <b>{readShareText(share)}</b> of the book
    </>
  );
}

/** "Chapter 3 of 12". */
export function ChapterOf({ at, of }: { at: number; of: number }): JSX.Element {
  return (
    <>
      Chapter {formatCount(at)} of {formatCount(of)}
    </>
  );
}

/** The app's own words about how far the reader is: left to right, also in a right-to-left book's line. */
export function HowFar({ children }: { children: JSX.Element }): JSX.Element {
  return (
    <span class="footline-how" dir="ltr">
      {children}
    </span>
  );
}

/** One level's part of the small bar: `size` is its share or its count of words, whichever all the parts use. */
export interface LevelPart {
  level: Level;
  size: number;
}

/** The small bar of levels, Known first, and "64% known" beside it. In vertical text the bar fills from the right. */
export function KnownWords({ parts, known, fromRight = false, arrived = false }: { parts: readonly LevelPart[]; known: number; fromRight?: boolean; arrived?: boolean }): JSX.Element {
  return (
    <span class={arrived ? 'footline-words hl-arrived' : 'footline-words'}>
      <span class="footline-bar" aria-hidden="true" dir={fromRight ? 'rtl' : undefined}>
        {parts.map(({ level, size }) => (size > 0 ? <i key={level} data-level={level} style={{ flexGrow: size }} /> : null))}
      </span>
      <span class="footline-known" dir="ltr">
        <bdi dir="ltr">{percentText(known)}</bdi> known
      </span>
    </span>
  );
}

/** ⋯, at the bar's end. */
export function MenuDots(): JSX.Element {
  return <Icon name="more" class="footline-end-icon" />;
}
