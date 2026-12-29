/**
 * What the bottom bar is made of, without the open book: its name over how far the reader is, in words, "64% known",
 * and ⋯. Footline.tsx fills them from the book, and Settings draws them with example numbers, so a change
 * to the bar changes its pictures in Settings too.
 */
import type { ComponentChildren, JSX } from 'preact';
import { shareText } from '../../percent';
import { pagesLeftText } from '../chapter-place';
import { formatCount } from '../format';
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
      <b>{shareText(share)}</b> of the book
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

/** The book's name: the book's own text, read in its language. */
export function BookName({ title, lang, id }: { title: string; lang?: string; id?: string }): JSX.Element {
  return (
    <span id={id} class="footline-name">
      <bdi lang={lang}>{title}</bdi>
    </span>
  );
}

/** The name where it cannot be pressed: it keeps the place of the button that opens Contents (Footline.tsx). */
export function StillName(book: { title: string; lang?: string; id?: string }): JSX.Element {
  return (
    <span class="footline-contents">
      <BookName {...book} />
    </span>
  );
}

/** The book's name over how far the reader is in it: `children` is the second line. */
export function NameAndPlace({ name, children }: { name: JSX.Element; children?: ComponentChildren }): JSX.Element {
  return (
    <span class="footline-book">
      {name}
      <span class="footline-under-name">{children}</span>
    </span>
  );
}

/** "64% known", under the bar of levels (LevelBar.tsx). */
export function KnownWords({ known }: { known: number }): JSX.Element {
  return (
    <span class="footline-known" dir="ltr">
      <b>{shareText(known)}</b> known
    </span>
  );
}

/** ⋯, at the bar's end. */
export function MenuDots(): JSX.Element {
  return <Icon name="more" class="footline-end-icon" />;
}
