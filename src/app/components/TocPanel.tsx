import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { reader } from '../actions';
import { useFocusReturn } from '../focus';
import { chosenEntry, contentsStaysOpen, goBack, jumpTo, keptPlace, placeName } from '../back-to-place';
import { choosingEdge } from '../book-as-read';
import { readingOf, updateReading } from '../book-reading';
import { pagesLeftText } from '../chapter-place';
import { entryFacts, pathTo, type EntryFacts } from '../contents';
import { openStory } from '../story-range';
import { language, panel } from '../state';
import type { Book, BookLocation, TocItem } from '../../types';
import { formatCount } from '../format';
import { Icon } from './Icon';
import { FrameHandle, FrameLastRow } from './frame/FrameParts';
import { useBackCloses } from '../back-closes';
import { useSwipeDownToClose } from '../swipe-close';
import { scrollWithin } from '../scroll-within';

/** A table of contents with at most this many entries, nested ones included, opens fully expanded. */
const SMALL_TOC = 60;

/**
 * The book's contents as a book page (story D2, mockup C1): each entry with its length in pages and as a short bar,
 * the entries read ticked and dimmed, and the one the reader is in shaded with how far in they are. Choosing an
 * entry goes there and closes the panel, and the slip offers the way back to the place left (back-to-place.ts). An
 * entry's children are rendered only while it is expanded; opening the panel expands the branch that holds the
 * current section.
 */
export function TocPanel() {
  const open = panel.value === 'toc';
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
  // Opening moves focus to the entry of the chapter on screen, else the first entry (with a book open the panel has no
  // close button of its own, story DD2; the slider is not first, as letter keys typed on it would not reach the
  // shortcuts); closing returns it to the button that opened the panel.
  // The phone's back closes it (CF8).
  useBackCloses(open, () => (panel.value = null));
  // Swipe down closes it, following the finger (CF7).
  useSwipeDownToClose(panelElement, () => (panel.value = null));
  useFocusReturn(open, panelElement, (root) => root.querySelector<HTMLElement>('.toc-link[aria-current="true"]') ?? root.querySelector<HTMLElement>('.toc-link'));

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
    scrollWithin(list.current, entry);
  });

  const toggle = (key: string) => {
    const next = new Set(expanded);
    if (!next.delete(key)) next.add(key);
    setTree({ toc, expanded: next });
  };

  // Wider than a phone, after a jump Contents stays open (W4, frame 3B): the entry left keeps its mark as the reader's
  // place, the one looked at gets a blue edge, and Back to my place sits at the top of the column.
  const kept = keptPlace.value;
  const beside = kept !== null && contentsStaysOpen();
  const placeKey = beside ? (pathTo(toc, kept.place.sectionIndex, null)?.join('/') ?? null) : currentKey;
  const lookingKey = beside && currentKey !== placeKey ? currentKey : null;
  const facts = entryFacts(toc, reader.sectionLengths.value, {
    currentKey: placeKey,
    progress: beside ? (kept.progress ?? null) : reader.progress.value,
    read: new Set(readingOf(book).read),
    story: openStory.value,
    // Chapters that share the file on screen are measured there.
    shown: beside ? null : reader.screenSpan(),
  });
  // How far into its entry the reader is, when the entry's length is known (not for entries that share a file).
  const currentFacts = currentKey ? facts.get(currentKey) : undefined;
  const here = {
    path: currentPath,
    label: currentPath ? (entryAt(toc, currentPath)?.label.trim() ?? null) : null,
    done: currentFacts && currentFacts.pages !== null ? currentFacts.done : null,
  };
  const nested = toc.some((item) => item.children.length > 0);
  // A right-to-left book's contents run right to left, opening from the right; the panel's own English labels do not.
  const rtl = book !== null && reader.rtl.value;
  return (
    <div
      ref={panelElement}
      id="toc-panel"
      class={open ? 'toc-panel frame frame-page frame-footline-closes open' : 'toc-panel frame frame-page frame-footline-closes'}
      dir={rtl ? 'rtl' : undefined}
      inert={!open}
      role="region"
      aria-labelledby="toc-panel-title"
    >
      <FrameHandle />
      <div class="toc-header frame-head" dir={rtl ? 'ltr' : undefined}>
        <h2 id="toc-panel-title" class="sheet-title frame-title">
          Contents
        </h2>
      </div>
      {choosingEdge.value && (
        <p class="toc-choosing" role="status">
          {choosingEdge.value === 'start' ? 'Pick the chapter the story starts with.' : 'Pick the first chapter after the story.'}
        </p>
      )}
      {beside && (
        <div class="toc-back">
          {/* Placeholder text, for the writer. In the same spot after every jump, so it can be clicked again without moving. */}
          <button type="button" class="btn-secondary toc-back-btn" onClick={() => void goBack()}>
            {/* One piece of text: the button lays out its children with a gap. */}
            <span>
              Back to my place · <bdi lang={language.value}>{placeName(kept)}</bdi>
            </span>
          </button>
        </div>
      )}
      {/* The entries are the book's text: lang sets their typeface (see .book-lang in style.css). */}
      <ul
        ref={list}
        class={nested ? 'toc-list book-lang nested' : 'toc-list book-lang'}
        lang={book?.language ?? language.value}
        onKeyDown={(event) => moveThroughEntries(event, list.current)}
      >
        <TocEntries
          title={book?.title ?? ''}
          items={toc}
          path=""
          depth={0}
          nested={nested}
          currentKey={currentKey}
          placeKey={placeKey}
          lookingKey={lookingKey}
          facts={facts}
          expanded={expanded}
          toggle={toggle}
          choose={(key, location, label) => {
            chooseEdge(book, location);
            chosenEntry.value = { toc, path: key.split('/').map(Number) };
            if (!contentsStaysOpen()) panel.value = null;
            void jumpTo(location, label, here);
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
  items: TocItem[];
  /** The parent's key followed by "/", or "" at the top. */
  path: string;
  depth: number;
  /** Whether any entry has children: then every row keeps room for a disclosure button. */
  nested: boolean;
  currentKey: string | null;
  /** The entry the reader's place is in: the current one, or wider than a phone the one left by a jump (W4). */
  placeKey: string | null;
  /** Wider than a phone after a jump, the entry looked at, when it is not the place (W4): a blue edge, "Viewing". */
  lookingKey: string | null;
  /** Read, here or ahead, length and how much is behind the reader, by entry key (contents.ts). */
  facts: ReadonlyMap<string, EntryFacts>;
  expanded: ReadonlySet<string>;
  toggle: (key: string) => void;
  /** Called when the reader goes to an entry from the panel. */
  choose: (key: string, location: BookLocation, label: string) => void;
}

/**
 * "Read", "You are here · 3 pages left" or "11 pages" under an entry's name (story RK1), and for an entry that is not
 * the story what it is ("Title page"); after a jump wider than a phone (W4), "Your place · 3 pages left" for the
 * entry left and "Viewing · 9 pages" for the one looked at.
 */
function entryNote(facts: EntryFacts | undefined, label: string, title: string, role: 'place' | 'looking' | null = null): string | null {
  if (!facts) return null;
  if (role === 'looking') return facts.pages ? `Viewing · ${pagesText(facts.pages)}` : 'Viewing';
  const what = facts.kind === 'before' ? (label.toLowerCase() === title.trim().toLowerCase() ? 'Title page' : 'Before the story') : facts.kind === 'after' ? 'After the story' : null;
  if (facts.state === 'read') return 'Read';
  const where = role === 'place' ? 'Your place' : 'You are here';
  if (facts.state === 'here') return facts.pagesLeft === null ? where : `${where} · ${pagesLeftText(facts.pagesLeft).replace(/^L/u, 'l')}`;
  if (what) return what;
  if (!facts.pages) return null;
  return pagesText(facts.pages);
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

const MARKS: Record<EntryFacts['state'], string> = { read: '✓', here: '●', ahead: '' };

function TocEntries({ title, items, path, depth, nested, currentKey, placeKey, lookingKey, facts, expanded, toggle, choose }: EntriesProps) {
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
        const note = entryNote(about, label, title, role);
        const id = `toc-${key.replaceAll('/', '-')}`;
        const hasChildren = item.children.length > 0;
        const isOpen = hasChildren && expanded.has(key);
        return (
          <li key={i} class={`toc-entry ${state}${role === 'looking' ? ' now' : ''}`}>
            <div class="toc-row" style={nested ? { paddingInlineStart: `${depth * 16}px` } : undefined}>
              <span class="toc-mark" aria-hidden="true">
                {MARKS[state]}
              </span>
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
                aria-describedby={note ? `${id}-note` : undefined}
                disabled={!location}
                onClick={() => location && choose(key, location, label)}
              >
                {/* The text runs in its own direction (bdi: dir auto); the entry lines up with the list, and so does its marker. */}
                <span class="toc-text">
                  <bdi id={`${id}-name`} class="toc-name">
                    {label}
                  </bdi>
                  {/* The app's words, not the book's: the entry's description, while its name is the chapter's alone. */}
                  {note && (
                    <small id={`${id}-note`} class="toc-note" lang="en">
                      {note}
                    </small>
                  )}
                </span>
                {/* Its length only, one solid line: not a track to fill, which read as "did I lose my reading?" (RK1). */}
                {about && about.length !== null && about.length > 0 && (
                  <span class="toc-length" aria-hidden="true" style={{ width: `${Math.round(16 + 44 * about.length)}px` }} />
                )}
                {/* A row that takes you somewhere ends in › (rule 20). */}
                <Icon name="chevron-right" class="row-go" />
              </button>
            </div>
            {isOpen && (
              <ul>
                <TocEntries
                  title={title}
                  items={item.children}
                  path={`${key}/`}
                  depth={depth + 1}
                  nested={nested}
                  currentKey={currentKey}
                  placeKey={placeKey}
                  lookingKey={lookingKey}
                  facts={facts}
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
