/**
 * What HiLight guessed when a book first opened (story O2), as a line in the book under the chapter's heading (round A,
 * story MA5): "Opened in Spanish." with Change, which opens "This book, as HiLight read it". It scrolls with the page,
 * covers nothing, and shows only in the chapter the book first opened at, until another book opens or the reader
 * changes what was guessed.
 */
import { effect, signal } from '@preact/signals';
import { render, type ComponentChildren } from 'preact';
import type { ChapterStart } from '../reader/reader';
import { chapterStartBox } from '../reader/section-view';
import { bookAsReadOpen } from './light-surfaces';
import { Icon } from './components/Icon';
import { isLongMessage } from './message-words';

/** The line's button that opens "This book, as HiLight read it". */
export const CHANGE_ASSUMED = 'Change';

export interface AssumedLine {
  /** The chapter the book first opened at: the line shows there only. */
  sectionIndex: number;
  message: string;
  detail: string;
  /** Words of the book in the message (a chapter's name): they keep their own direction in the app's line. */
  bookWords?: string;
}

/** The line for the open book, or null when nothing was guessed (or it was already looked at and changed). */
export const assumedLine = signal<AssumedLine | null>(null);

// Change pressed: the reader has seen what was guessed and can change it there; the line has done its work.
effect(() => {
  if (bookAsReadOpen.value) assumedLine.value = null;
});

/** The text with the book's words in it set apart (<bdi>), so that an Arabic chapter name runs right to left in it. */
function withBookWords(text: string, words: string | undefined): ComponentChildren {
  const at = words ? text.indexOf(words) : -1;
  if (!words || at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <bdi>{words}</bdi>
      {text.slice(at + words.length)}
    </>
  );
}

function Line({ line }: { line: AssumedLine }) {
  return (
    <div class={isLongMessage(line.message + line.detail) ? 'hl-assumed-line hl-assumed-long' : 'hl-assumed-line'} role="note">
      <p class="hl-assumed-text">
        <span class="hl-assumed-message">{withBookWords(line.message, line.bookWords)}</span>
        {line.detail && <span class="hl-assumed-detail"> {line.detail}</span>}
      </p>
      <button type="button" class="hl-assumed-change" tabIndex={-1} onClick={() => (bookAsReadOpen.value = true)}>
        {CHANGE_ASSUMED}
      </button>
      <button type="button" class="hl-assumed-close" tabIndex={-1} aria-label="Dismiss" title="Dismiss" onClick={() => (assumedLine.value = null)}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

/** The row under a chapter's heading that holds the line; the reader tells it the chapter shown and places it. */
export function createAssumedLine(doc: Document): ChapterStart {
  const { host: row, body } = chapterStartBox(doc);
  let shownAt: number | null = null;
  const draw = () => {
    const line = assumedLine.peek();
    const shown = line !== null && line.sectionIndex === shownAt;
    row.hidden = !shown;
    render(shown ? <Line line={line} /> : null, body);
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
