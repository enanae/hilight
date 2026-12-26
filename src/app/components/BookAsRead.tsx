import { useSignal } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { changeLanguage } from '../book-language';
import { reader } from '../book-reader';
import { renameOpenBook } from '../open-book';
import { saveReadingPosition } from '../reading-place';
import { asRead, choosingEdge, languageAssumed, saidLanguage, type AsRead } from '../book-as-read';
import { readingOf, updateReading, type StoryEdge } from '../book-reading';
import { entriesIn } from '../../reader/parts';
import type { Book } from '../../types';
import { titleOf } from '../book-titles';
import { bookAsReadOpen } from '../light-surfaces';
import { LANGUAGES, appLanguage, language, languageName, panel } from '../state';
import { InkPill, openPill } from './InkPill';
import { useSheet } from './use-sheet';
import { FrameHandle, FrameLastRow } from './frame/FrameParts';
import { useSwipeDownToClose } from '../swipe-close';
import { useBackCloses } from '../back-closes';
import { PickOne } from './PickOne';

const LANGUAGE_OPTIONS = LANGUAGES.map(({ code, name }) => ({ value: code, label: name }));

const TITLE = 'Book details';
const FIRST_PAGE = 'The first page';
const STORY_START = 'Where the story starts';
const LAST_PAGE = 'The last page';
const FOUND_END = 'Where HiLight found the end';
const STARTS_NOTE = 'An introduction or a preface counts as the story unless you move the start.';
const OTHER_LANGUAGE = 'Other…';
const CHOOSE_PLACE = 'Choose…';

/** Where HiLight found the story's end, named by what comes after it: 'Before “Sobre este libro”', 'Before the licence'. */
function endName(book: Book, end: Exclude<StoryEdge, 'file'>): string {
  const after = end.textOffset === 0 ? entriesIn(book.toc, end.sectionIndex)[0]?.label.trim() : null;
  if (after) return `Before “${after}”`;
  return end.textOffset > 0 ? 'Before the licence' : FOUND_END;
}

/** Why HiLight chose the language, under the language row: "The file is marked as English, but the text looks like Spanish." */
export function languageHint(read: AsRead): string | null {
  return languageAssumed(read) ? saidLanguage(read) : null;
}

/**
 * The book's title, kept as it is typed. The field shows what was typed, not the title kept: that one has no space at
 * its end, so a second word could not be begun (iPhone simulator, 26 Dec), and an emptied field got the old title back.
 */
function TitleField({ book }: { book: Book }): JSX.Element {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      class="as-read-field"
      type="text"
      dir="auto"
      value={typed ?? titleOf(book)}
      onInput={(event) => {
        setTyped(event.currentTarget.value);
        renameOpenBook(event.currentTarget.value);
      }}
      onBlur={() => setTyped(null)}
      enterKeyHint="done"
    />
  );
}

/**
 * The sheet "This book, as HiLight read it" (story O2), opened from the slip's Change after a book's first opening:
 * its title, its language and where it starts, each as HiLight decided it and each one tap to correct. A change
 * applies at once and is remembered for this book; Close closes it. It lies over the page above the footline, as the
 * Text sheet does (footline.css); Escape or a click outside it closes it too.
 */
export function BookAsRead() {
  const open = bookAsReadOpen.value;
  const read = asRead.value;
  const book = reader.book.value;
  const sheet = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const startAt = useSignal<'story' | 'first' | 'other'>('story');
  const record = readingOf(book);
  const foundEnd = record.found?.end ?? 'file';
  const endAt: 'found' | 'last' | 'other' = record.end === undefined ? (foundEnd === 'file' ? 'last' : 'found') : record.end === 'file' ? 'last' : 'other';

  useEffect(() => () => void (bookAsReadOpen.value = false), []);
  // A book closed or another opened: the sheet was about the one before.
  useEffect(() => {
    if (!read) bookAsReadOpen.value = false;
    // What the reader chose before, as kept for this book; else where HiLight found the story starts (promise C-099).
    const chosen = readingOf(reader.book.peek()).start;
    startAt.value = chosen === undefined ? (read?.start ? 'story' : 'first') : chosen === 'file' ? 'first' : 'other';
  }, [read]);
  // A language menu open in it takes Escape first.
  useSheet(open, sheet, close, () => openPill.value !== null);
  useSwipeDownToClose(sheet, close, Boolean(open && read && book));
  useBackCloses(Boolean(open && read && book), close);

  function close(): void {
    bookAsReadOpen.value = false;
  }

  function goTo(place: 'story' | 'first'): void {
    const start = read?.start;
    startAt.value = place;
    // How far the reader is counts from here (story RK3).
    if (book) updateReading(book, ({ start: _was, ...entry }) => (place === 'story' ? entry : { ...entry, start: 'file' }));
    const at = place === 'story' && start ? { sectionIndex: start.sectionIndex, scrollFraction: 0, textOffset: start.textOffset } : { sectionIndex: 0, scrollFraction: 0 };
    // The place the reader left is kept, with Back to my place, as any other jump (promise C-099).
    void import('../back-to-place').then(({ goKeepingPlace, FIRST_PAGE }) =>
      goKeepingPlace(() => reader.returnTo(at).then(saveReadingPosition), place === 'first' ? FIRST_PAGE : null),
    );
  }

  function chooseInContents(edge: 'start' | 'end'): void {
    if (edge === 'start') startAt.value = 'other';
    choosingEdge.value = edge;
    bookAsReadOpen.value = false;
    panel.value = 'toc';
  }

  function endAtLast(last: boolean): void {
    if (book) updateReading(book, ({ end: _was, ...entry }) => (last ? { ...entry, end: 'file' } : entry));
  }

  const shown = open && read && book;
  // The language HiLight chose first, then the one the book's label names when that differs.
  const tagged = read ? appLanguage(read.tag) : null;
  const choices = read ? [...new Set([read.language, ...(tagged ? [tagged] : [])])] : [];
  const other = !choices.includes(language.value);
  const hint = read && languageHint(read);
  return (
    <div ref={sheet} id="book-as-read" class={shown ? 'text-sheet frame-sheet book-as-read open' : 'text-sheet frame-sheet book-as-read'} role="group" aria-labelledby={titleId}>
      {shown && (
        <>
          <FrameHandle />
          <div class="frame-head">
            <h2 id={titleId} class="frame-title sheet-title">
              {TITLE}
            </h2>
          </div>
          <div class="frame-body as-read-rows">
            <label class="as-read-row">
              <span class="as-read-label">Title</span>
              <TitleField book={book} />
            </label>
            <div class="as-read-row" role="group" aria-label="Language">
              <span class="as-read-label" aria-hidden="true">
                Language
              </span>
              <div class="as-read-control">
                <div class="as-read-choices">
                  <PickOne value={language.value} onChange={(code) => void changeLanguage(code)} options={choices.map((code) => ({ value: code, label: languageName(code) }))} />
                  <InkPill
                    class={other ? 'as-read-other chosen' : 'as-read-other'}
                    name="Another language"
                    question="What language is this book in?"
                    options={LANGUAGE_OPTIONS}
                    value={language.value as (typeof LANGUAGE_OPTIONS)[number]['value']}
                    shown={other ? languageName(language.value) : OTHER_LANGUAGE}
                    onChange={(code) => void changeLanguage(code)}
                  />
                </div>
                {hint && <p class="as-read-hint">{hint}</p>}
              </div>
            </div>
            <div class="as-read-row" role="group" aria-label="Starts at">
              <span class="as-read-label" aria-hidden="true">
                Starts at
              </span>
              <div class="as-read-choices">
                <PickOne
                  value={startAt.value}
                  onChange={goTo}
                  options={[...(read.start ? [{ value: 'story' as const, label: read.start.label ?? STORY_START }] : []), { value: 'first' as const, label: FIRST_PAGE }]}
                />
                <button type="button" class="btn btn-secondary" onClick={() => chooseInContents('start')}>
                  {CHOOSE_PLACE}
                </button>
              </div>
            </div>
            <p class="as-read-hint as-read-row-note">{STARTS_NOTE}</p>
            <div class="as-read-row" role="group" aria-label="Ends at">
              <span class="as-read-label" aria-hidden="true">
                Ends at
              </span>
              <div class="as-read-choices">
                <PickOne
                  value={endAt}
                  onChange={(end) => endAtLast(end === 'last')}
                  options={[...(foundEnd !== 'file' ? [{ value: 'found' as const, label: endName(book, foundEnd) }] : []), { value: 'last' as const, label: LAST_PAGE }]}
                />
                <button type="button" class={endAt === 'other' ? 'btn btn-secondary chosen' : 'btn btn-secondary'} onClick={() => chooseInContents('end')}>
                  {CHOOSE_PLACE}
                </button>
              </div>
            </div>
          </div>
          {/* A change applies at once: Close is all it needs (round E, CF6, in place of Done). */}
          <FrameLastRow onClose={close} />
        </>
      )}
    </div>
  );
}
