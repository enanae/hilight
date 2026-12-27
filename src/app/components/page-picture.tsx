/**
 * The top and the bottom of the reading screen, drawn small in Settings and Help with the screen's own parts and
 * styles (BookStrip.tsx, bottom-bar-parts.tsx, running-head.css, footline.css). Only room and size are set for the
 * pictures (page-picture.css): colours, shapes and words come from the screen, so they follow it.
 */
import type { ComponentChildren, JSX } from 'preact';
import { KNOWN, UNKNOWN } from '../../types';
import { bottomBarKnown, bottomBarShows, type BottomBarShows } from '../bottom-bar';
import { openBookStripCoverage } from '../book-coverage';
import { reader } from '../book-reader';
import { titleOf } from '../book-titles';
import { nextLevelOnPath } from '../level-order';
import { language } from '../state';
import { topStrip } from '../top-strip';
import { StripBar, stripParts, type Part } from './BookStrip';
import { ChapterOf, HowFar, KnownWords, MenuDots, PagesLeft, ShareOfBook, type LevelPart } from './bottom-bar-parts';
import { KnownShare, Position } from './Footline';
import { Icon } from './Icon';

/** The example book's words: how much is Known, and how much is at the first level a mark gives. */
const EXAMPLE = { known: 0.64, marked: 0.08 };

function exampleParts(): Part[] {
  const first = nextLevelOnPath(UNKNOWN);
  const known: Part = { level: KNOWN, share: EXAMPLE.known };
  return first === KNOWN ? [known] : [known, { level: first, share: EXAMPLE.marked }];
}

/** What each choice of "Bottom bar shows" puts in the bar, with example numbers. */
const EXAMPLE_PLACES: Record<BottomBarShows, JSX.Element> = {
  'pages-left': <PagesLeft pages={2} />,
  book: <ShareOfBook share={0.34} />,
  'chapter-of': <ChapterOf at={3} of={12} />,
  // With no number the bar still names the chapter (Footline.tsx): the cell draws a chapter's name, not an empty bar (F-016).
  none: <>The Letter</>,
};

/** The top of the page: the book's name, and the strip of its words under it. */
function PageHead({ strip, children }: { strip: JSX.Element | null | false; children: ComponentChildren }): JSX.Element {
  return (
    <span class={strip === false ? 'running-head' : 'running-head with-strip'}>
      {strip}
      <span class="running-head-title">
        {children}
        <Icon name="chevron-down" class="running-head-caret" />
      </span>
    </span>
  );
}

function PageFoot({ children }: { children: ComponentChildren }): JSX.Element {
  return (
    <span class="footline">
      <span class="footline-row">
        {children}
        <span class="footline-end">
          <MenuDots />
        </span>
      </span>
    </span>
  );
}

function ExamplePlace({ shows }: { shows: BottomBarShows }): JSX.Element {
  return (
    <span class="footline-place">
      <HowFar>{EXAMPLE_PLACES[shows]}</HowFar>
    </span>
  );
}

function ExampleKnown(): JSX.Element {
  const parts = exampleParts();
  const unknown: LevelPart = { level: UNKNOWN, size: 1 - parts.reduce((sum, part) => sum + part.share, 0) };
  return <KnownWords parts={[...parts.map(({ level, share }) => ({ level, size: share })), unknown]} known={EXAMPLE.known} />;
}

/** The bottom of a page: two lines of text, and the bottom bar with what it says; `known`: with how much of the book is known. */
export function BottomBarPicture({ shows, known = false }: { shows: BottomBarShows; known?: boolean }): JSX.Element {
  return (
    <span class="page-picture" aria-hidden="true">
      <span class="page-picture-lines" />
      <PageFoot>
        <ExamplePlace shows={shows} />
        {known && <ExampleKnown />}
      </PageFoot>
    </span>
  );
}

/** The top of a page with the strip of the book's words. */
export function TopStripPicture(): JSX.Element {
  return (
    <span class="page-picture" aria-hidden="true">
      <PageHead strip={<StripBar class="book-strip" parts={exampleParts()} />}>
        <span class="running-head-name">Your book</span>
      </PageHead>
      <span class="page-picture-lines" />
    </span>
  );
}

/** A whole reading screen with an example book: its page is `children`, its top and bottom show what the reader has chosen. */
export function ScreenPicture({ title, lang, children }: { title: string; lang: string; children: ComponentChildren }): JSX.Element {
  return (
    <div class="page-picture page-picture-whole" aria-hidden="true">
      <PageHead strip={topStrip.value === 'show' && <StripBar class="book-strip" parts={exampleParts()} />}>
        <span class="running-head-name" lang={lang}>
          {title}
        </span>
      </PageHead>
      <div class="page-picture-text" lang={lang}>
        {children}
      </div>
      <PageFoot>
        <ExamplePlace shows={bottomBarShows.value} />
        {bottomBarKnown.value === 'show' && <ExampleKnown />}
      </PageFoot>
    </div>
  );
}

/** The open book's strip, once its words are counted. */
function OpenBookStrip(): JSX.Element | null {
  const coverage = openBookStripCoverage();
  if (coverage === null || coverage.total === 0) return null;
  const fromRight = reader.vertical?.value === true || reader.rtl.value;
  return <StripBar class="book-strip" parts={stripParts(coverage)} dir={fromRight ? 'rtl' : 'ltr'} />;
}

/** The open book's top as the reading screen shows it now, with its name; an example without a book. */
export function OpenBookHead(): JSX.Element {
  const book = reader.book.value;
  const strip = topStrip.value === 'show' && (book ? <OpenBookStrip /> : <StripBar class="book-strip" parts={exampleParts()} />);
  return (
    <div class="page-picture-edge" aria-hidden="true">
      <PageHead strip={strip}>
        <span class="running-head-name" lang={book ? language.value : undefined} dir="auto">
          {book ? titleOf(book) : 'Your book'}
        </span>
      </PageHead>
    </div>
  );
}

/** The open book's bottom bar as the reading screen shows it now; an example without a book. */
export function OpenBookFoot({ shows }: { shows: BottomBarShows }): JSX.Element {
  const book = reader.book.value;
  return (
    <div class="page-picture-edge" aria-hidden="true">
      <PageFoot>
        {book ? <Position /> : <ExamplePlace shows={shows} />}
        {bottomBarKnown.value === 'show' && (book ? <KnownShare /> : <ExampleKnown />)}
      </PageFoot>
    </div>
  );
}
