/**
 * What the bottom bar is made of, without the open book: its name over how far the reader is, in words, "64% known",
 * and ⋯. Footline.tsx fills them from the book, and Settings draws them with example numbers, so a change
 * to the bar changes its pictures in Settings too.
 */
import type { ComponentChildren, JSX } from 'preact';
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

/** The book's name, over how far the reader is in it: `children` is the second line. */
export function NameAndPlace({ title, lang, id, children }: { title: string; lang?: string; id?: string; children?: ComponentChildren }): JSX.Element {
  return (
    <span class="footline-book">
      {/* The book's own text, read in its language. */}
      <span id={id} class="footline-name">
        <bdi lang={lang}>{title}</bdi>
      </span>
      <span class="footline-under-name">{children}</span>
    </span>
  );
}

/** "64% known". The bar of levels beside it is the book's strip (BookStrip.tsx). */
export function KnownWords({ known, arrived = false }: { known: number; arrived?: boolean }): JSX.Element {
  return (
    <span class={arrived ? 'footline-words hl-arrived' : 'footline-words'}>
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
