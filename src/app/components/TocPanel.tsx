import type { JSX } from 'preact';
import { whileWorking } from '../while-working';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { reader } from '../book-reader';
import { useFocusReturn } from '../focus';
import { useComesInFirstTime } from '../comes-in';
import { placeProgress } from '../reader-place';
import { chosenEntry, contentsStaysOpen, goBack, jumpTo, keptPlace, placeName } from '../back-to-place';
import { choosingEdge } from '../book-as-read';
import { readingOf, updateReading } from '../book-reading';
import { entryAtKey } from '../book-chapters';
import { levelStartingAt } from '../starter-books';
import { charsPerPage, measuredChapters, pagesLeftOnScreen, pagesLeftText, sectionPages, shownSpan } from '../chapter-place';
import { entryFacts, pathTo, type EntryFacts } from '../contents';
import { openStory } from '../story-range';
import { percentOf } from '../../percent';
import { language, panel } from '../state';
import type { Book, BookLocation, TocItem } from '../../types';
import { formatCount } from '../format';
import { Icon } from './Icon';
import { columnPlace } from './frame/frame-place';
import { FrameHandle, FrameLastRow } from './frame/FrameParts';
import { useBackCloses } from '../back-closes';
import { usePullUp, useSwipeDownToClose } from '../use-swipes';
import { scrollWithin } from '../scroll-within';
import { CHAPTER_WORDS } from '../../text/chapter-words';
import { useKeptInView } from './use-kept-in-view';
import { PLACE_NAMES } from '../place-names';

/** A table of contents with at most this many entries, nested ones included, opens fully expanded. */
const SMALL_TOC = 60;

/**
 * The book's contents as a plain grouped list (open points P3, Ane 7 Dec): each entry's name, with its length in pages
 * (or "Read") in grey at the row's end, and the one the reader is in shaded, with a thin bar for how far in they are. Choosing an
 * entry goes there and closes the panel, and the slip offers the way back to the place left (back-to-place.ts). An
 * entry's children are rendered only while it is expanded; opening the panel expands the branch that holds the
 * current section.
 */
export function TocPanel() {
  // On a computer Contents is at one side of the book and the other places at the other (column-side.css): it goes while
  // one of them is open, so that the book has room, and comes back after it.
  const open = panel.value === 'toc' && columnPlace.value === null;
  const book = reader.book.value;
  const toc = book?.toc ?? [];
  // The entry last chosen here, or gone back to: several entries can share a section, and this tells them apart.
  const chosen = chosenEntry.value;
  const section = reader.sectionIndex.value;
  const foundPath = pathTo(toc, section, chosen?.toc === toc ? chosen.path : null, reader.partFragment.value);
  // A section no entry points into belongs to the entry before it, unless that entry's section has no text (a cover):
  // a cover's entry is not where the reader is when the next file (a blurb, say) is shown.
  const behind = useCoverBehind(book, toc, foundPath, section);
  const currentPath = behind ? null : foundPath;
  const currentKey = currentPath?.join('/') ?? null;

  // Keyed by the toc, so another book starts from its own initial state.
  const [tree, setTree] = useState<{ toc: TocItem[]; expanded: ReadonlySet<string> }>({ toc: [], expanded: new Set() });
  const expanded = tree.toc === toc ? tree.expanded : initiallyExpanded(toc);
  const list = useRef<HTMLUListElement>(null);
  const scrollPending = useRef(false);
  const panelElement = useRef<HTMLDivElement>(null);
  // The first opening comes in as later ones do.
  useComesInFirstTime(open, panelElement);
  // Opening moves focus to the entry of the chapter on screen, else the first entry (with a book open the panel has no
  // close button of its own, story DD2; the slider is not first, as letter keys typed on it would not reach the
  // shortcuts); closing returns it to the button that opened the panel.
  // The phone's back closes it (CF8).
  useBackCloses(open, () => (panel.value = null));
  // Swipe down closes it, following the finger (CF7).
  useSwipeDownToClose(panelElement, () => (panel.value = null));
  // Pulled up from its handle, a long Contents takes the full height (GR1).
  usePullUp(panelElement, open);
  // In a long contents the branch that holds the chapter on screen is opened by the effect below, a render later: the
  // entry is focused once it is there, not the book's first row (R23 daniel-8).
  const focusHere = useRef(false);
  const hereLink = (root: HTMLElement | null) => root?.querySelector<HTMLElement>('.toc-link[aria-current="true"]') ?? null;
  useFocusReturn(open, panelElement, (root) => {
    const here = hereLink(root);
    focusHere.current = here === null && currentPath !== null;
    return here ?? root.querySelector<HTMLElement>('.toc-link');
  });
  useLayoutEffect(() => {
    if (!focusHere.current) return;
    const root = panelElement.current;
    const here = hereLink(root);
    if (!open || !here || !root) return;
    focusHere.current = false;
    // Only while focus is still where opening put it: a key pressed since moved it on.
    if (document.activeElement === root.querySelector('.toc-link')) here.focus({ preventScroll: true });
  });

  useLayoutEffect(() => {
    if (!open || !currentPath) return;
    const branch = currentPath.slice(0, -1).map((_, i) => currentPath.slice(0, i + 1).join('/'));
    setTree({ toc, expanded: new Set([...expanded, ...branch]) });
    scrollPending.current = true;
  }, [open, currentKey, toc]);

  // Choosing where the story starts or ends lasts while Contents is open.
  useEffect(() => {
    if (!open) choosingEdge.value = null;
  }, [open]);

  // Waits for the render that shows the expanded branch.
  useEffect(() => {
    if (!scrollPending.current) return;
    const entry = list.current?.querySelector('[aria-current="true"]');
    if (!list.current || !entry) return;
    scrollPending.current = false;
    scrollWithin(list.current, entry, { centre: true });
  });
  useKeptInView(list, '[aria-current="true"]', open);

  const toggle = (key: string) => {
    const next = new Set(expanded);
    if (!next.delete(key)) next.add(key);
    setTree({ toc, expanded: next });
  };

  // After a jump (W4, frame 3B) the entry left keeps its mark as the reader's place (reader-place.ts), the one looked at
  // gets a blue edge, and Back to my place sits at the top: wider than a phone, where Contents stays open, and on a
  // phone when it is opened again.
  const kept = keptPlace.value;
  const placeKey = kept ? ((kept.path ?? pathTo(toc, kept.place.sectionIndex, null))?.join('/') ?? null) : currentKey;
  const lookingKey = kept && currentKey !== placeKey ? currentKey : null;
  // Closed, Contents keeps the facts it last worked out, and does not read the reader's place: read, every frame of a
  // scroll drew the closed panel again and measured the whole chapter's text (thread "Find why dragging feels laggy").
  const lastFacts = useRef<Map<string, EntryFacts> | null>(null);
  const workOutFacts = () => {
    const worked = entryFacts(toc, reader.sectionLengths.value, {
      currentKey: placeKey,
      progress: placeProgress.value,
      read: new Set(readingOf(book).read),
      story: openStory.value,
      // Chapters that share the file on screen are measured there, after a jump too: measured only before it, the
      // story's first chapter was found among the title pages and the chapters' numbers changed (R23 daniel-8).
      shown: shownSpan(),
      charsPerPage: charsPerPage(),
      // A chapter shown is counted in the screens it filled, as the bottom bar counted them there.
      pagesOf: sectionPages,
    });
    // The pages left in the chapter on screen, as the bottom bar counts them.
    const placeFacts = !kept && placeKey ? worked.get(placeKey) : undefined;
    if (placeKey && placeFacts?.state === 'here') worked.set(placeKey, { ...placeFacts, pagesLeft: pagesLeftOnScreen(placeFacts.pagesLeft) });
    return worked;
  };
  const facts = open || lastFacts.current === null ? workOutFacts() : lastFacts.current;
  lastFacts.current = facts;
  // How far into its entry the reader is, when the entry's length is known (not for entries that share a file).
  const currentFacts = currentKey ? facts.get(currentKey) : undefined;
  const here = {
    path: currentPath,
    label: currentPath ? (entryAt(toc, currentPath)?.label.trim() ?? null) : null,
    done: currentFacts && currentFacts.pages !== null ? currentFacts.done : null,
  };
  const nested = toc.some((item) => item.children.length > 0);
  const lengths = reader.sectionLengths.value;
  const story = openStory.value;
  const numbers = chapterNumbers(toc, measuredChapters(toc, lengths, story) ?? []);
  // A right-to-left book's contents run right to left, opening from the right; the panel's own English labels do not.
  const rtl = book !== null && reader.rtl.value;
  return (
    <div
      ref={panelElement}
      id="toc-panel"
      class={open ? 'toc-panel frame frame-page frame-low frame-footline-closes open' : 'toc-panel frame frame-page frame-low frame-footline-closes'}
      dir={rtl ? 'rtl' : undefined}
      inert={!open}
      role="region"
      aria-labelledby="toc-panel-title"
    >
      <FrameHandle />
      <div class="toc-header frame-head" dir={rtl ? 'ltr' : undefined}>
        <h2 id="toc-panel-title" class="sheet-title frame-title">
          {PLACE_NAMES.contents}
        </h2>
      </div>
      {choosingEdge.value && (
        <p class="toc-choosing" role="status">
          {choosingEdge.value === 'start' ? 'Pick the chapter the story starts with.' : 'Pick the first chapter after the story.'}
        </p>
      )}
      {kept && (
        <div class="toc-back">
          {/* In the same spot after every jump, so it can be clicked again without moving. */}
          <button type="button" class="btn-secondary toc-back-btn" onClick={whileWorking(() => goBack())}>
            {/* One piece of text: the button lays out its children with a gap. */}
            <span>
              Back to my place: <bdi lang={language.value}>{placeName(kept)}</bdi>
            </span>
          </button>
        </div>
      )}
      {/* The entries are the book's text: lang sets their typeface (see .book-lang in reader-area.css). */}
      <ul
        ref={list}
        class={nested ? 'toc-list book-lang nested' : 'toc-list book-lang'}
        lang={book?.language ?? language.value}
        onKeyDown={(event) => moveThroughEntries(event, list.current)}
      >
        <TocEntries
          title={book?.title ?? ''}
          levelAt={(story) => levelStartingAt(book, story)}
          items={toc}
          path=""
          depth={0}
          nested={nested}
          currentKey={currentKey}
          placeKey={placeKey}
          lookingKey={lookingKey}
          facts={facts}
          numbers={numbers}
          expanded={expanded}
          toggle={toggle}
          choose={(key, location) => {
            chooseEdge(book, location);
            chosenEntry.value = { toc, path: key.split('/').map(Number) };
            if (!contentsStaysOpen()) panel.value = null;
            void jumpTo(location, here);
          }}
        />
      </ul>
      {/* One Close, where ⋯ was (round E, CF2); on a computer with a book open the footline's Close does it. */}
      <FrameLastRow onClose={() => (panel.value = null)} closeName="Close contents" />
    </div>
  );
}

/**
 * Whether `path` is an entry before the shown section (none points into it) whose own section has no text, a
 * cover. Its text is read from the book (Book.textBlocks), so the answer comes a moment later; false until then.
 */
function useCoverBehind(book: Book | null, toc: TocItem[], path: number[] | null, section: number): boolean {
  const at = path ? entryAt(toc, path)?.location?.sectionIndex : undefined;
  const earlier = book !== null && at !== undefined && at < section ? at : null;
  const [empty, setEmpty] = useState<{ book: Book; at: number; empty: boolean } | null>(null);
  useEffect(() => {
    if (earlier === null || !book) return;
    let stale = false;
    void Promise.resolve()
      .then(() => book.textBlocks(earlier))
      .then((blocks) => !stale && setEmpty({ book, at: earlier, empty: blocks.length === 0 }))
      .catch(() => {});
    return () => void (stale = true);
  }, [book, earlier]);
  return earlier !== null && empty?.book === book && empty.at === earlier && empty.empty;
}

function entryAt(items: TocItem[], path: number[]): TocItem | undefined {
  const [i, ...rest] = path;
  const item = i === undefined ? undefined : items[i];
  return item && rest.length > 0 ? entryAt(item.children, rest) : item;
}

/**
 * After "Choose…" in "This book, as HiLight read it" (story RK3): the entry picked is where the story starts, or the
 * first entry after it. Choosing stops when Contents closes.
 */
function chooseEdge(book: Book | null, location: BookLocation): void {
  const edge = choosingEdge.peek();
  choosingEdge.value = null;
  if (!book || !edge) return;
  const place = { sectionIndex: location.sectionIndex, textOffset: 0, share: 0 };
  updateReading(book, (entry) => ({ ...entry, [edge]: place }));
}

/** Every entry with children when the toc is small, none otherwise. */
function initiallyExpanded(toc: TocItem[]): Set<string> {
  const parents: string[] = [];
  let count = 0;
  const visit = (list: TocItem[], path: string) => {
    list.forEach((item, i) => {
      count++;
      const key = path + i;
      if (item.children.length > 0) parents.push(key);
      visit(item.children, `${key}/`);
    });
  };
  visit(toc, '');
  return new Set(count <= SMALL_TOC ? parents : []);
}

interface EntriesProps {
  /** The book's title: an entry before the story with that name is its title page. */
  title: string;
  /** The reading level that starts at the book's nth story, in a free book of stories. */
  levelAt: (story: number) => number | null;
  items: TocItem[];
  /** The parent's key followed by "/", or "" at the top. */
  path: string;
  depth: number;
  /** Whether any entry has children: then every row keeps room for a disclosure button. */
  nested: boolean;
  currentKey: string | null;
  /** The entry the reader's place is in: the current one, or the one left by a jump (W4). */
  placeKey: string | null;
  /** After a jump, the entry looked at, when it is not the place (W4): a blue edge, "Viewing". */
  lookingKey: string | null;
  /** Read, here or ahead, length and how much is behind the reader, by entry key (contents.ts). */
  facts: ReadonlyMap<string, EntryFacts>;
  /** Each chapter's number, by entry key; empty when the chapters' names carry their own (chapterNumbers). */
  numbers: ReadonlyMap<string, number>;
  expanded: ReadonlySet<string>;
  toggle: (key: string) => void;
  /** Called when the reader goes to an entry from the panel. */
  choose: (key: string, location: BookLocation) => void;
}

/**
 * Under an entry's name, where the reader is (story RK1): "You are here", or after a jump (W4)
 * "Your place" for the entry left and "Viewing" for the one looked at; for an entry that is not the story, what it is
 * ("Title page"). Null for any other entry.
 */
function entryPlace(facts: EntryFacts | undefined, label: string, title: string, role: 'place' | 'looking' | null = null): string | null {
  if (!facts) return null;
  if (role === 'looking') return 'Viewing';
  if (facts.state === 'read') return null;
  if (facts.state === 'here') return role === 'place' ? 'Your place' : 'You are here';
  return facts.kind === 'before' ? (label.toLowerCase() === title.trim().toLowerCase() ? 'Title page' : 'Before the story') : facts.kind === 'after' ? 'After the story' : null;
}

/**
 * At the row's end, in grey (open points P3, Ane 7 Dec): "3 pages left" in the entry the reader is in, or the entry's
 * length, "11 pages", read or not: a read chapter keeps its length beside its tick, for the pages a reader has behind
 * them (Ane, 15 Dec: "i want to brag about pages read"). An entry that holds chapters, a book in a collection, says how
 * many of its pages are read under its name instead (pagesReadText). Null while the length is unknown.
 */
function entryPages(facts: EntryFacts | undefined, role: 'place' | 'looking' | null = null): string | null {
  if (!facts) return null;
  if (role !== 'looking' && facts.state === 'here') return facts.pagesLeft === null ? null : pagesLeftText(facts.pagesLeft).replace(/^L/u, 'l');
  return facts.pages ? pagesText(facts.pages) : null;
}

/** Under the name of an entry that holds chapters, once any of their pages are read: "142 of 574 pages read". */
function pagesReadText(facts: EntryFacts | undefined, pagesRead: number): string | null {
  if (!facts?.pages || pagesRead <= 0) return null;
  return `${formatCount(Math.min(pagesRead, facts.pages))} of ${pagesText(facts.pages)} read`;
}

/**
 * The pages read in the chapters under an entry: every page of a chapter read, and in the chapter the reader is in, the
 * pages before the place (its length less the pages left that the row shows, so the two add up).
 */
function pagesReadUnder(items: readonly TocItem[], path: string, facts: ReadonlyMap<string, EntryFacts>): number {
  return items.reduce((sum, item, i) => {
    const key = path + i;
    if (item.children.length > 0) return sum + pagesReadUnder(item.children, `${key}/`, facts);
    const about = facts.get(key);
    if (!about?.pages) return sum;
    if (about.state === 'read') return sum + about.pages;
    if (about.state === 'here' && about.pagesLeft !== null) return sum + Math.max(0, about.pages - about.pagesLeft);
    return sum;
  }, 0);
}

/** Names that start with their own number ("IX. El reloj", "3 The bridge", "Chapter 3"): the list adds none. */
const NAME_NUMBERED = new RegExp(`^\\s*(?:\\d+|[IVXLC]+\\b|(?:${CHAPTER_WORDS}|第)\\s*\\S)`, 'iu');

/**
 * The chapters' numbers (GR1, style guide part 3): the story's chapters as bookChapters finds them (`chapters`, their
 * keys), the one numbering the bottom bar's "Chapter 3 of 12" and Vocabulary's word page use too. None when most
 * chapters' names already start with a number, so a number is never said twice; none before the book is measured.
 */
export function chapterNumbers(toc: readonly TocItem[], chapters: readonly string[]): Map<string, number> {
  const labels = chapters.map((key) => entryAtKey(toc, key)?.label ?? '');
  const numbered = labels.filter((label) => NAME_NUMBERED.test(label)).length;
  if (numbered * 2 > chapters.length) return new Map();
  return new Map(chapters.map((key, i) => [key, i + 1]));
}

/** Before the name: a tick for a chapter read to its end, else its number, else room kept so the names line up. */
function ChapterMark({ id, read, number }: { id: string; read: boolean; number: number | undefined }): JSX.Element {
  if (read)
    return (
      <span class="toc-number toc-number-read">
        <Icon name="check" size={18} />
        <span id={id} class="visually-hidden">
          Read
        </span>
      </span>
    );
  return (
    <span class="toc-number" aria-hidden="true">
      {/* Nothing rather than an empty text: Preact wrote the empty text again at each render of Contents, and each write
          made the browser work out the styles of the whole page again (:empty and :has() below the body), about 0.35 s
          at a slowed phone's speed when a chapter was chosen in a book of 140 chapters (22 Dec 2026). */}
      {number === undefined ? null : formatCount(number)}
    </span>
  );
}

function pagesText(pages: number): string {
  return pages === 1 ? '1 page' : `${formatCount(pages)} pages`;
}

/** ↑ and ↓ move through the entries (W4); Enter goes there, as on any button, and Escape closes Contents. */
function moveThroughEntries(event: KeyboardEvent, list: HTMLElement | null): void {
  if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || !list) return;
  const entries = [...list.querySelectorAll<HTMLButtonElement>('.toc-link:not(:disabled)')];
  const at = entries.indexOf(document.activeElement as HTMLButtonElement);
  const next = entries[Math.min(entries.length - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)))];
  if (!next) return;
  event.preventDefault();
  event.stopPropagation();
  next.focus();
}

function TocEntries({ title, levelAt, items, path, depth, nested, currentKey, placeKey, lookingKey, facts, numbers, expanded, toggle, choose }: EntriesProps) {
  return (
    <>
      {items.map((item, i) => {
        const key = path + i;
        const { location } = item;
        const label = item.label.trim();
        const isCurrent = key === currentKey;
        const about = facts.get(key);
        const state = key === placeKey ? 'here' : (about?.state ?? 'ahead');
        const role = key === lookingKey ? 'looking' : key === placeKey && placeKey !== currentKey ? 'place' : null;
        const pagesRead = item.children.length > 0 ? pagesReadUnder(item.children, `${key}/`, facts) : 0;
        const place = entryPlace(about, label, title, role) ?? pagesReadText(about, pagesRead);
        const pages = pagesRead > 0 ? null : entryPages(about, role);
        const read = state === 'read' && role === null;
        // How far into the entry the reader is, as a thin bar under the row, where its length is known (P3).
        const done = state === 'here' && role !== 'looking' && about && about.pages !== null ? about.done : null;
        const id = `toc-${key.replaceAll('/', '-')}`;
        const hasChildren = item.children.length > 0;
        const isOpen = hasChildren && expanded.has(key);
        const number = numbers.get(key);
        const level = number === undefined ? null : levelAt(number - 1);
        return (
          <li key={i} class={`toc-entry ${state}${role === 'looking' ? ' now' : ''}`}>
            {level !== null && (
              <p class="toc-level" lang="en" dir="ltr">
                {level === 1 ? 'Reading level 1 (easiest)' : `Reading level ${level}`}
              </p>
            )}
            <div class="toc-row" style={nested ? { paddingInlineStart: `calc(var(--toc-row-pad) + ${depth * 16}px)` } : undefined}>
              {hasChildren ? (
                <button
                  type="button"
                  class="toc-toggle"
                  aria-expanded={isOpen}
                  aria-label={`Subsections under ${label}`}
                  onClick={() => toggle(key)}
                >
                  <Icon name="chevron-right" size={16} />
                </button>
              ) : (
                nested && <span class="toc-toggle" aria-hidden="true" />
              )}
              <button
                type="button"
                class={isCurrent ? 'toc-link current' : 'toc-link'}
                aria-current={isCurrent ? 'true' : undefined}
                aria-labelledby={`${id}-name`}
                aria-describedby={[read && `${id}-read`, place && `${id}-note`, pages && `${id}-pages`].filter(Boolean).join(' ') || undefined}
                disabled={!location}
                onClick={() => location && choose(key, location)}
              >
                {/* The number and the name stay together; where the text is large, the pages and › go under them. */}
                <span class="toc-head">
                  <ChapterMark id={`${id}-read`} read={read} number={number} />
                  {/* The text runs in its own direction (bdi: dir auto); the entry lines up with the list, and so does its marker. */}
                  <span class="toc-text">
                    <bdi id={`${id}-name`} class="toc-name">
                      {label}
                    </bdi>
                    {/* The app's words, not the book's: the entry's description, while its name is the chapter's alone. */}
                    {place && (
                      <small id={`${id}-note`} class="toc-note" lang="en">
                        {/* Lined up with the name in a right-to-left book, its words in their own order. */}
                        <span dir="ltr">{place}</span>
                      </small>
                    )}
                  </span>
                </span>
                {pages && (
                  <small id={`${id}-pages`} class="toc-pages" lang="en" dir="ltr">
                    {pages}
                  </small>
                )}
                {/* A row that takes you somewhere ends in › (rule 20); the row you are in takes you back into the book,
                    not to another page, so it has none (GR1). */}
                {state !== 'here' && <Icon name="chevron-right" class="row-go" />}
              </button>
              {done !== null && (
                <span class="toc-progress" aria-hidden="true">
                  <i style={{ width: `${percentOf(done)}%` }} />
                </span>
              )}
            </div>
            {isOpen && (
              <ul>
                <TocEntries
                  title={title}
                  levelAt={levelAt}
                  items={item.children}
                  path={`${key}/`}
                  depth={depth + 1}
                  nested={nested}
                  currentKey={currentKey}
                  placeKey={placeKey}
                  lookingKey={lookingKey}
                  facts={facts}
                  numbers={numbers}
                  expanded={expanded}
                  toggle={toggle}
                  choose={choose}
                />
              </ul>
            )}
          </li>
        );
      })}
    </>
  );
}
