import { useSignal } from '@preact/signals';
import { useEffect, useId, useRef } from 'preact/hooks';
import { changeLanguage, reader, renameOpenBook, saveReadingPosition } from '../actions';
import { asRead, labelName, languageAssumed, type AsRead } from '../book-as-read';
import { titleOf } from '../book-titles';
import { bookAsReadOpen } from '../light-surfaces';
import { LANGUAGES, appLanguage, language, languageName, panel } from '../state';
import { InkPill, openPill } from './InkPill';
import { focusBackToFootline, useSheet } from './use-sheet';
import { FrameHandle, FrameLastRow } from './frame/FrameParts';
import { useSwipeDownToClose } from '../swipe-close';
import { useBackCloses } from '../back-closes';

const LANGUAGE_OPTIONS = LANGUAGES.map(({ code, name }) => ({ value: code, label: name }));

/** Placeholder text, for the writer. */
const TITLE = 'This book, as HiLight read it';
const FIRST_PAGE = 'The first page';
const STORY_START = 'Where the story starts';
const OTHER_LANGUAGE = 'Other…';
const CHOOSE_PLACE = 'Choose…';

/** Why the language differs from the book's label, under the language row: "The book says English; its text is Spanish." */
export function languageHint(read: AsRead): string | null {
  if (!languageAssumed(read)) return null;
  const said = labelName(read.tag);
  const textLanguage = languageName(read.language);
  return said ? `The book says ${said}; its text is ${textLanguage}.` : `The book does not say its language; it is read as ${textLanguage}.`;
}

/**
 * The sheet "This book, as HiLight read it" (story O2), opened from the slip's Change after a book's first opening:
 * its title, its language and where it starts, each as HiLight decided it and each one tap to correct. A change
 * applies at once and is remembered for this book; Close closes it. It lies over the page above the footline, as the
 * Text sheet does (reading-screen.css); Escape or a click outside it closes it too.
 */
export function BookAsRead() {
  const open = bookAsReadOpen.value;
  const read = asRead.value;
  const book = reader.book.value;
  const sheet = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const startAt = useSignal<'story' | 'first' | 'other'>('story');

  useEffect(() => () => void (bookAsReadOpen.value = false), []);
  // A book closed or another opened: the sheet was about the one before.
  useEffect(() => {
    if (!read) bookAsReadOpen.value = false;
    startAt.value = read?.start ? 'story' : 'first';
  }, [read]);
  // A language menu open in it takes Escape first.
  useSheet(open, sheet, close, () => openPill.value !== null);
  useSwipeDownToClose(sheet, close, Boolean(open && read && book));
  useBackCloses(Boolean(open && read && book), close);

  function close(): void {
    focusBackToFootline(sheet.current);
    bookAsReadOpen.value = false;
  }

  function goTo(place: 'story' | 'first'): void {
    const start = read?.start;
    startAt.value = place;
    const at = place === 'story' && start ? { sectionIndex: start.sectionIndex, scrollFraction: 0, textOffset: start.textOffset } : { sectionIndex: 0, scrollFraction: 0 };
    void reader.returnTo(at).then(saveReadingPosition);
  }

  function chooseInContents(): void {
    startAt.value = 'other';
    bookAsReadOpen.value = false;
    panel.value = 'toc';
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
              <input class="as-read-field" type="text" value={titleOf(book)} onInput={(event) => renameOpenBook(event.currentTarget.value)} enterKeyHint="done" />
            </label>
            <div class="as-read-row" role="group" aria-label="Language">
              <span class="as-read-label" aria-hidden="true">
                Language
              </span>
              <div class="as-read-control">
                <div class="as-read-choices">
                  <div class="joined-row">
                    {choices.map((code) => (
                      <button key={code} type="button" aria-pressed={language.value === code} onClick={() => void changeLanguage(code)}>
                        {languageName(code)}
                      </button>
                    ))}
                  </div>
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
                <div class="joined-row">
                  {read.start && (
                    <button type="button" aria-pressed={startAt.value === 'story'} onClick={() => goTo('story')}>
                      {read.start.label ?? STORY_START}
                    </button>
                  )}
                  <button type="button" aria-pressed={startAt.value === 'first'} onClick={() => goTo('first')}>
                    {FIRST_PAGE}
                  </button>
                </div>
                <button type="button" class="btn btn-secondary" onClick={chooseInContents}>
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
