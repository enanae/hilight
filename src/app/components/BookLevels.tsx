/**
 * How much of the open book the reader knows, while reading (Ane, 27 Dec 2026): a button beside ⋯ in the bottom bar with
 * the bar of levels over "62% known", and over it, when it is pressed or a pointer rests on it, every level by its name.
 *
 * The bar in the button also counts the words inside saved phrases at the phrase's level where that is further along,
 * so that marking a common phrase grows it too (Ane, 14 Dec). Every number counts words only, as Vocabulary and the end
 * of the book do (known-share.ts). A mark grows its level's piece gently, and no message says so (Ane, 9 Dec); the first
 * fill is at once, so opening a book does not look like progress.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { percentText } from '../../percent';
import { knownShare, type Coverage } from '../../vocab/coverage';
import { useBackCloses } from '../back-closes';
import { openBookCoverage, openBookStripCoverage } from '../book-coverage';
import { reader } from '../book-reader';
import { useEscapeCloses } from '../escape';
import { bookLevelsOpen, deskOpen } from '../light-surfaces';
import { knownEnoughToShow } from '../top-strip';
import { readingHand } from '../word-sheet';
import { KnownWords } from './bottom-bar-parts';
import { LevelBar, LevelRows, levelParts } from './LevelBar';

const PANEL_ID = 'book-levels';

/** In vertical text and right-to-left books the bar fills from the right, the way the book goes (as the bottom bar's, story V2). */
export const bookDirection = (): 'rtl' | 'ltr' => (reader.vertical?.value === true || reader.rtl.value ? 'rtl' : 'ltr');

/** What the button and its panel show; null until the book's words are counted, and while little of it is known. */
export function shownCoverage(): { words: Coverage; bar: Coverage } | null {
  const words = openBookCoverage();
  const bar = openBookStripCoverage();
  return words && bar && knownEnoughToShow(knownShare(words)) ? { words, bar } : null;
}

export function BookLevelsButton(): JSX.Element | null {
  const button = useRef<HTMLButtonElement>(null);
  const open = bookLevelsOpen.value;
  /** Closed by a press or Escape while the pointer rests on it: it stays closed until the pointer has left. */
  const [putAway, setPutAway] = useState(false);
  const shown = shownCoverage();
  const growing = useDrawn(shown !== null);
  const close = (): void => void (bookLevelsOpen.value = false);
  useBackCloses(open, close);
  useEscapeCloses(open, () => {
    setPutAway(button.current?.matches(':hover') === true);
    close();
  });
  useClosesFromOutside(open, button, close);
  useEffect(() => close, []);
  if (!shown) return null;
  const known = knownShare(shown.words);
  return (
    <button
      ref={button}
      type="button"
      id="btn-levels"
      class={putAway ? 'footline-levels put-away' : 'footline-levels'}
      aria-expanded={open}
      aria-controls={PANEL_ID}
      aria-label={`${percentText(known)} known in this book`}
      onPointerLeave={() => setPutAway(false)}
      onClick={() => {
        setPutAway(open);
        bookLevelsOpen.value = !open;
      }}
    >
      <LevelsFace known={known}>
        <LevelBar class={growing ? 'book-strip growing' : 'book-strip'} parts={levelParts(shown.bar)} dir={bookDirection()} />
      </LevelsFace>
    </button>
  );
}

/** What the button looks like: the bar over "62% known". Settings draws it in its pictures of the bottom bar. */
export function LevelsFace({ known, children }: { known: number; children: JSX.Element }): JSX.Element {
  return (
    <span class="footline-levels-face">
      {children}
      <KnownWords known={known} />
    </span>
  );
}

/** Every level by its name with its share of the book's text, over the button; book-levels.css shows it. In a right-to-left book the panel changes sides, and its English does not. */
export function BookLevelsPanel(): JSX.Element | null {
  const shown = shownCoverage();
  if (!shown) return null;
  const parts = levelParts(shown.words);
  const atLeft = readingHand.value === 'left' || reader.rtl.value;
  const classes = ['book-levels', bookLevelsOpen.value && 'open', atLeft && 'book-levels-left'].filter(Boolean).join(' ');
  return (
    <div id={PANEL_ID} class={classes} role="group" aria-labelledby={`${PANEL_ID}-title`}>
      <p id={`${PANEL_ID}-title`} class="book-levels-title" dir="ltr">
        All the words in this book
      </p>
      <p class="book-levels-note" dir="ltr">
        A word that is 10 times in the book is counted 10 times.
      </p>
      <LevelBar parts={parts} dir={bookDirection()} />
      <LevelRows parts={parts} />
    </div>
  );
}

/** Whether the bar has been drawn once: only then does a mark grow it. */
function useDrawn(shown: boolean): boolean {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (!shown || drawn) return;
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, [shown, drawn]);
  return drawn;
}

/** A press anywhere but on the button and its panel closes it, and so does the menu opening. */
function useClosesFromOutside(open: boolean, button: { current: HTMLElement | null }, close: () => void): void {
  const menu = deskOpen.value;
  useEffect(() => {
    if (menu) close();
  }, [menu]);
  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent): void => {
      const at = event.target;
      if (at instanceof Element && (button.current?.contains(at) || at.closest(`#${PANEL_ID}`))) return;
      close();
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [open]);
}
