import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { reader } from '../actions';
import { useFocusReturn } from '../focus';
import { language, panel } from '../state';
import { partIndexOf, textSections } from '../../reader/text-lengths';
import type { Book, TocItem } from '../../types';
import { Icon } from './Icon';

/** A table of contents with at most this many entries, nested ones included, opens fully expanded. */
const SMALL_TOC = 60;

/**
 * The book's table of contents as a side panel, with a slider that jumps to
 * any section. Choosing an entry goes there and closes the panel; the slider
 * leaves it open. An entry's children are rendered only while it is expanded;
 * opening the panel expands the branch that holds the current section.
 */
export function TocPanel() {
  const open = panel.value === 'toc';
  const book = reader.book.value;
  const toc = book?.toc ?? [];
  // The entry last chosen here: several entries can share a section, and this tells them apart.
  const chosen = useRef<{ toc: TocItem[]; path: number[] } | null>(null);
  const section = reader.sectionIndex.value;
  const foundPath = pathTo(toc, section, chosen.current?.toc === toc ? chosen.current.path : null);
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
  useFocusReturn(open, panelElement, (root) => root.querySelector<HTMLElement>('.toc-link[aria-current="true"]') ?? root.querySelector<HTMLElement>('.toc-link'));

  useLayoutEffect(() => {
    if (!open || !currentPath) return;
    const branch = currentPath.slice(0, -1).map((_, i) => currentPath.slice(0, i + 1).join('/'));
    setTree({ toc, expanded: new Set([...expanded, ...branch]) });
    scrollPending.current = true;
  }, [open, currentKey, toc]);

  // Waits for the render that shows the expanded branch.
  useEffect(() => {
    if (!scrollPending.current) return;
    const entry = list.current?.querySelector('[aria-current="true"]');
    if (!entry) return;
    scrollPending.current = false;
    entry.scrollIntoView({ block: 'nearest' });
  });

  const toggle = (key: string) => {
    const next = new Set(expanded);
    if (!next.delete(key)) next.add(key);
    setTree({ toc, expanded: next });
  };

  const nested = toc.some((item) => item.children.length > 0);
  // A right-to-left book's contents run right to left, opening from the right; the panel's own English labels do not.
  const rtl = book !== null && reader.rtl.value;
  return (
    <div
      ref={panelElement}
      id="toc-panel"
      class={open ? 'toc-panel open' : 'toc-panel'}
      dir={rtl ? 'rtl' : undefined}
      inert={!open}
      role="region"
      aria-labelledby="toc-panel-title"
    >
      <div class="toc-header" dir={rtl ? 'ltr' : undefined}>
        <h2 id="toc-panel-title" class="panel-title">Contents</h2>
        {/* With a book open, the footline's Close (where ⋯ was) closes the panel: one Close, in thumb reach (story DD2). */}
        {book === null && (
          <button type="button" class="toolbar-btn" aria-label="Close contents" onClick={() => (panel.value = null)}>
            <Icon name="close" />
          </button>
        )}
      </div>
      {book && (
        <div class="toc-book">
          <div class="toc-book-title" lang={language.value} dir="auto" title={book.title}>
            {book.title}
          </div>
          {book.author && <div class="toc-book-author" lang={language.value} dir="auto">{book.author}</div>}
        </div>
      )}
      {book && <SectionSlider book={book} />}
      {/* The entries are the book's text: lang sets their typeface (see .book-lang in style.css). */}
      <ul ref={list} class={nested ? 'toc-list book-lang nested' : 'toc-list book-lang'} lang={book?.language ?? language.value}>
        <TocEntries
          items={toc}
          path=""
          depth={0}
          nested={nested}
          currentKey={currentKey}
          expanded={expanded}
          toggle={toggle}
          choose={(key) => (chosen.current = { toc, path: key.split('/').map(Number) })}
        />
      </ul>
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

/** Jumps on release (change), not while dragging (input), and shows the target meanwhile. */
function SectionSlider({ book }: { book: Book }) {
  const [target, setTarget] = useState<number | null>(null);
  // Parts are the sections with text, so a cover before the first chapter does not count as part 1.
  const parts = textSections(reader.sectionLengths.value, book.sectionCount);
  const shown = target ?? partIndexOf(parts, reader.sectionIndex.value) + 1;
  const section = parts[shown - 1] ?? 0;
  // Split files and front matter still keep the part numbers from matching the book's chapter numbers.
  const entryPath = pathTo(book.toc, section, null);
  const entryLabel = entryPath && entryAt(book.toc, entryPath)?.label.trim();

  // What the slider says as its value: the entry it points at (when the book's contents name one), then the part.
  const valueText = `${entryLabel ? `${entryLabel}, ` : ''}part ${shown} of ${parts.length}`;

  return (
    // Not a <label>: the <output> inside would be the element it labels, and the slider would have no name.
    <div class="toc-slider">
      {/* The label is the interface's, left to right; the slider itself follows the panel's direction. */}
      <span class="toc-slider-label" dir="ltr">
        <span id="toc-slider-name">Jump to part</span>
        <output aria-hidden="true">
          Part {shown} of {parts.length}
        </output>
      </span>
      <input
        type="range"
        aria-labelledby="toc-slider-name"
        aria-valuetext={valueText}
        min={1}
        max={parts.length}
        step={1}
        value={shown}
        onInput={(event) => setTarget(Number(event.currentTarget.value))}
        onChange={(event) => {
          const number = Number(event.currentTarget.value);
          setTarget(number);
          // Held until the section is shown, so the thumb does not jump back meanwhile.
          void reader
            .goTo({ sectionIndex: parts[number - 1] ?? 0, fragment: null })
            .then(() => setTarget((t) => (t === number ? null : t)));
        }}
      />
      {entryLabel && (
        // The entry is the book's text, read in its language; the slider's value text says it too.
        <span class="toc-slider-entry" lang={language.value} dir="auto" aria-hidden="true">
          {entryLabel}
        </span>
      )}
    </div>
  );
}

function entryAt(items: TocItem[], path: number[]): TocItem | undefined {
  const [i, ...rest] = path;
  const item = i === undefined ? undefined : items[i];
  return item && rest.length > 0 ? entryAt(item.children, rest) : item;
}

/**
 * The path (child indices from the top) of the entry for the shown section.
 * The entry last chosen, while its section is shown. Otherwise, when entries
 * point into the shown section, the first of them in reading order (the
 * section's top is nearest to it); of entries at that same place the last,
 * which is the most deeply nested. Otherwise the last entry in reading order
 * whose section is the nearest before the shown one.
 */
function pathTo(items: TocItem[], sectionIndex: number, chosen: number[] | null): number[] | null {
  const entries: { path: number[]; at: number; fragment: string | null }[] = [];
  const visit = (list: TocItem[], path: number[]) => {
    list.forEach((item, i) => {
      const here = [...path, i];
      if (item.location) entries.push({ path: here, at: item.location.sectionIndex, fragment: item.location.fragment });
      visit(item.children, here);
    });
  };
  visit(items, []);

  const key = chosen?.join('/');
  if (entries.some((e) => e.at === sectionIndex && e.path.join('/') === key)) return chosen;
  const here = entries.filter((e) => e.at === sectionIndex);
  if (here.length > 0) return here.filter((e) => e.fragment === here[0]!.fragment).at(-1)!.path;
  let best: number[] | null = null;
  let bestAt = -1;
  for (const { path, at } of entries) {
    if (at < sectionIndex && bestAt <= at) {
      best = path;
      bestAt = at;
    }
  }
  return best;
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
  items: TocItem[];
  /** The parent's key followed by "/", or "" at the top. */
  path: string;
  depth: number;
  /** Whether any entry has children: then every row keeps room for a disclosure button. */
  nested: boolean;
  currentKey: string | null;
  expanded: ReadonlySet<string>;
  toggle: (key: string) => void;
  /** Called with an entry's key when the reader goes there from the panel. */
  choose: (key: string) => void;
}

function TocEntries({ items, path, depth, nested, currentKey, expanded, toggle, choose }: EntriesProps) {
  return (
    <>
      {items.map((item, i) => {
        const key = path + i;
        const { location } = item;
        const label = item.label.trim();
        const isCurrent = key === currentKey;
        const hasChildren = item.children.length > 0;
        const isOpen = hasChildren && expanded.has(key);
        return (
          <li key={i}>
            <div class="toc-row" style={nested ? { paddingInlineStart: `${4 + depth * 16}px` } : undefined}>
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
                disabled={!location}
                onClick={() => {
                  if (!location) return;
                  choose(key);
                  panel.value = null;
                  void reader.goTo(location);
                }}
              >
                {/* The text runs in its own direction (bdi: dir auto); the entry lines up with the list, and so does its marker. */}
                <bdi>{label}</bdi>
              </button>
            </div>
            {isOpen && (
              <ul>
                <TocEntries
                  items={item.children}
                  path={`${key}/`}
                  depth={depth + 1}
                  nested={nested}
                  currentKey={currentKey}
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
