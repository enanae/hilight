/**
 * What HiLight guessed when a book first opened (story O2), as a line in the book above the chapter's text (round A,
 * story MA5): "Opened in Spanish." with Change, which opens "This book, as HiLight read it". It scrolls with the page,
 * covers nothing, and shows only in the chapter the book first opened at, until another book opens or the reader
 * changes what was guessed.
 */
import { effect, signal } from '@preact/signals';
import { render } from 'preact';
import type { ChapterStart } from '../reader/reader';
import { bookAsReadOpen } from './light-surfaces';

/** Placeholder text, for the writer: the line's button that opens "This book, as HiLight read it". */
export const CHANGE_ASSUMED = 'Change';

export interface AssumedLine {
  /** The chapter the book first opened at: the line shows there only. */
  sectionIndex: number;
  message: string;
  detail: string;
}

/** The line for the open book, or null when nothing was guessed (or it was already looked at and changed). */
export const assumedLine = signal<AssumedLine | null>(null);

// Change pressed: the reader has seen what was guessed and can change it there; the line has done its work.
effect(() => {
  if (bookAsReadOpen.value) assumedLine.value = null;
});

function Line({ line }: { line: AssumedLine }) {
  return (
    <div class="hl-assumed-line" role="note">
      <p class="hl-assumed-text">
        {line.message}
        {line.detail && <span class="hl-assumed-detail"> {line.detail}</span>}
      </p>
      <button type="button" class="hl-assumed-change" tabIndex={-1} onClick={() => (bookAsReadOpen.value = true)}>
        {CHANGE_ASSUMED}
      </button>
    </div>
  );
}

/** The row above a chapter's text that holds the line; the reader tells it the chapter shown. */
export function createAssumedLine(doc: Document): ChapterStart {
  const row = doc.createElement('div');
  row.className = 'hl-chapter-start-row';
  let shownAt: number | null = null;
  const draw = () => {
    const line = assumedLine.peek();
    render(line && line.sectionIndex === shownAt ? <Line line={line} /> : null, row);
  };
  assumedLine.subscribe(draw);
  return {
    row,
    show(sectionIndex) {
      shownAt = sectionIndex;
      draw();
    },
  };
}
