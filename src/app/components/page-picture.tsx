/**
 * The top and the bottom of the reading screen, drawn small in Settings and Help with the screen's own parts and
 * styles (HouseMark.tsx, LevelBar.tsx, bottom-bar-parts.tsx, running-head.css, footline.css). Only room and size are set for the
 * pictures (page-picture.css): colours, shapes and words come from the screen, so they follow it.
 */
import type { ComponentChildren, JSX } from 'preact';
import { KNOWN, UNKNOWN } from '../../types';
import { bottomBarShows, type BottomBarShows } from '../bottom-bar';
import { knownShare } from '../../vocab/coverage';
import { reader } from '../book-reader';
import { titleOf } from '../book-titles';
import { nextLevelOnPath } from '../level-order';
import { shelf } from '../shelf';
import { language } from '../state';
import { topStrip } from '../top-strip';
import { bookDirection, LevelsFace, shownCoverage } from './BookLevels';
import { ChapterOf, HowFar, MenuDots, NameAndPlace, PagesLeft, ShareOfBook } from './bottom-bar-parts';
import { Position } from './Footline';
import { BooksHouse } from './HouseMark';
import { useMediaQuery } from '../use-media';
import { PAGED_SCREEN } from '../vertical-foot';
import { Icon } from './Icon';
import { LevelBar, levelParts, type Part } from './LevelBar';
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
function PageFoot({ title, lang, levels, rtl = false, children }: { title: string; lang?: string; levels?: ComponentChildren; rtl?: boolean; children: ComponentChildren }): JSX.Element {
  return (
    <span class="footline">
      <span class="footline-row" dir={rtl ? 'rtl' : undefined}>
        <span class="footline-contents">
          <NameAndPlace title={title} lang={lang}>
            {children}
          </NameAndPlace>
        </span>
        {levels}
        <span class="footline-menu">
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

/** How much of the book is known, in its place in the bar. */
function LevelsPicture({ known, parts, dir }: { known: number; parts: readonly Part[]; dir?: 'rtl' | 'ltr' }): JSX.Element {
  return (
    <span class="footline-levels">
      <LevelsFace known={known}>
        <LevelBar class="book-strip" parts={parts} dir={dir} />
      </LevelsFace>
    </span>
  );
}

function ExampleLevels(): JSX.Element {
  return <LevelsPicture known={EXAMPLE.known} parts={exampleParts()} />;
}

const EXAMPLE_TITLE = 'Your book';

/** The bottom of a page: two lines of text, and the bottom bar with what it says; `levels`: with how much of the book is known. */
export function BottomBarPicture({ shows, levels = false }: { shows: BottomBarShows; levels?: boolean }): JSX.Element {
  return (
    <span class="page-picture" aria-hidden="true">
      <span class="page-picture-lines" />
      <PageFoot title={EXAMPLE_TITLE} levels={levels && <ExampleLevels />}>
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
      <PageFoot title={title} lang={lang} levels={topStrip.value === 'show' && <ExampleLevels />}>
        <ExamplePlace shows={bottomBarShows.value} />
      </PageFoot>
    </div>
  );
}

/** How much of the open book is known, as its bottom bar shows it. */
function OpenBookLevels(): JSX.Element | null {
  const shown = shownCoverage();
  // As in the bar itself (Footline.tsx): no room beside "Next page".
  const paged = useMediaQuery(PAGED_SCREEN) && reader.vertical?.value === true;
  if (!shown || paged) return null;
  return <LevelsPicture known={knownShare(shown.words)} parts={levelParts(shown.bar)} dir={bookDirection()} />;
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
        levels={topStrip.value === 'show' && (book ? <OpenBookLevels /> : <ExampleLevels />)}
      >
        {book ? <Position /> : <ExamplePlace shows={shows} />}
      </PageFoot>
    </div>
  );
}
