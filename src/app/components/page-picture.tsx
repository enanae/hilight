/**
 * The top and the bottom of the reading screen, drawn small in Settings and Help with the screen's own parts and
 * styles (HouseMark.tsx, BookStrip.tsx, bottom-bar-parts.tsx, running-head.css, footline.css). Only room and size are set for the
 * pictures (page-picture.css): colours, shapes and words come from the screen, so they follow it.
 */
import type { ComponentChildren, JSX } from 'preact';
import { KNOWN, UNKNOWN } from '../../types';
import { bottomBarKnown, bottomBarShows, type BottomBarShows } from '../bottom-bar';
import { openBookStripCoverage } from '../book-coverage';
import { reader } from '../book-reader';
import { titleOf } from '../book-titles';
import { nextLevelOnPath } from '../level-order';
import { shelf } from '../shelf';
import { language } from '../state';
import { topStrip } from '../top-strip';
import { StripBar, stripParts, type Part } from './BookStrip';
import { ChapterOf, HowFar, KnownWords, MenuDots, NameAndPlace, PagesLeft, ShareOfBook } from './bottom-bar-parts';
import { KnownShare, Position } from './Footline';
import { BooksHouse } from './HouseMark';
import { Icon } from './Icon';
import { houseHues } from './RunningHead';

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

/** The colours of the example shelf's books. */
const EXAMPLE_HUES = [28, 205, 140];

/** The top of the page: the house with the reader's books. */
function PageHead({ hues = EXAMPLE_HUES }: { hues?: readonly number[] }): JSX.Element {
  return (
    <span class="running-head">
      <span class="running-head-title">
        <BooksHouse hues={hues} />
        <Icon name="chevron-down" class="running-head-caret" />
      </span>
    </span>
  );
}

/** The bottom bar: the book's name over the reader's place (`children`), then what else is asked for, and ⋯. */
function PageFoot({ title, lang, known, strip, rtl = false, children }: { title: string; lang?: string; known?: ComponentChildren; strip?: ComponentChildren; rtl?: boolean; children: ComponentChildren }): JSX.Element {
  return (
    <span class="footline">
      <span class="footline-row" dir={rtl ? 'rtl' : undefined}>
        <span class="footline-contents">
          <NameAndPlace title={title} lang={lang}>
            {children}
          </NameAndPlace>
        </span>
        <span class="footline-menu">
          {known}
          {strip}
          <span class="footline-end">
            <MenuDots />
          </span>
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
  return <KnownWords known={EXAMPLE.known} />;
}

function ExampleStrip(): JSX.Element {
  return <StripPicture parts={exampleParts()} />;
}

/** The strip in its place in the bar, with nothing under a pointer. */
function StripPicture({ parts, dir }: { parts: readonly Part[]; dir?: 'rtl' | 'ltr' }): JSX.Element {
  return (
    <span class="book-strip-place">
      <StripBar class="book-strip" parts={parts} dir={dir} />
    </span>
  );
}

const EXAMPLE_TITLE = 'Your book';

/** The bottom of a page: two lines of text, and the bottom bar with what it says; `known` and `strip`: with how much of the book is known, in a number and in colours. */
export function BottomBarPicture({ shows, known = false, strip = false }: { shows: BottomBarShows; known?: boolean; strip?: boolean }): JSX.Element {
  return (
    <span class="page-picture" aria-hidden="true">
      <span class="page-picture-lines" />
      <PageFoot title={EXAMPLE_TITLE} known={known && <ExampleKnown />} strip={strip && <ExampleStrip />}>
        <ExamplePlace shows={shows} />
      </PageFoot>
    </span>
  );
}

/** A whole reading screen with an example book: its page is `children`, its bottom shows what the reader has chosen. */
export function ScreenPicture({ title, lang, children }: { title: string; lang: string; children: ComponentChildren }): JSX.Element {
  return (
    <div class="page-picture page-picture-whole" aria-hidden="true">
      <PageHead />
      <div class="page-picture-text" lang={lang}>
        {children}
      </div>
      <PageFoot title={title} lang={lang} known={bottomBarKnown.value === 'show' && <ExampleKnown />} strip={topStrip.value === 'show' && <ExampleStrip />}>
        <ExamplePlace shows={bottomBarShows.value} />
      </PageFoot>
    </div>
  );
}

/** The open book's strip, once its words are counted. */
function OpenBookStrip(): JSX.Element | null {
  const coverage = openBookStripCoverage();
  if (coverage === null || coverage.total === 0) return null;
  const fromRight = reader.vertical?.value === true || reader.rtl.value;
  return <StripPicture parts={stripParts(coverage)} dir={fromRight ? 'rtl' : 'ltr'} />;
}

/** The top of the reading screen as it is now, with the reader's own books in the house; an example without a book. */
export function OpenBookHead(): JSX.Element {
  const book = reader.book.value;
  return (
    <div class="page-picture-edge" aria-hidden="true">
      <PageHead hues={book ? houseHues(shelf.value, titleOf(book)) : undefined} />
    </div>
  );
}

/** The open book's bottom bar as the reading screen shows it now, with its name; an example without a book. */
export function OpenBookFoot({ shows }: { shows: BottomBarShows }): JSX.Element {
  const book = reader.book.value;
  return (
    <div class="page-picture-edge" aria-hidden="true">
      <PageFoot
        title={book ? titleOf(book) : EXAMPLE_TITLE}
        lang={book ? language.value : undefined}
        rtl={book !== null && reader.rtl.value}
        known={bottomBarKnown.value === 'show' && (book ? <KnownShare /> : <ExampleKnown />)}
        strip={topStrip.value === 'show' && (book ? <OpenBookStrip /> : <ExampleStrip />)}
      >
        {book ? <Position /> : <ExamplePlace shows={shows} />}
      </PageFoot>
    </div>
  );
}
