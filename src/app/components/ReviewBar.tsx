import { effect } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { KNOWN } from '../../types';
import { defineFocused, exitReview, gradeFocused, reader, wordPieces } from '../actions';
import { language } from '../state';
import { Icon } from './Icon';

/** Each grade's label carries the mark its words get in the book (style.css, .word-mark-*): a line, a tint, nothing. */
const GRADES = [
  { level: 0, name: 'Unknown', key: '1', mark: 'word-mark-unknown' },
  { level: 1, name: 'Learning', key: '2', mark: 'word-mark-learning' },
  { level: 2, name: 'Known', key: '3', mark: '' },
] as const;

/** Set from a grade button's tap until its grade is saved; reviewMove then sets reader.busy if it loads a section. */
let grading = false;

/**
 * The review controls: they work by touch at any width, and the key hints sit
 * beside them on a wide screen. A grade button grades and moves to the next
 * word, so a touch is one tap per word; the keys 1 2 3 grade and stay. On a
 * phone the grades are one row and the moves another; Exit is in the counts
 * row above them (ReviewExit, placed by BottomBar).
 */
export function ReviewBar() {
  // The focused word's grade, boxed on its button; read again when the counts change, which grading with 1 2 3 does.
  const focusedSpan = reader.review.focusMoved.value;
  void reader.counts.value;
  const current = focusedSpan ? Math.min(Number(focusedSpan.dataset.level) || 0, KNOWN) : null;
  return (
    <div class="bottom-bar-review">
      <div class="review-controls" role="group" aria-label="Review controls">
        <div class="segmented review-grades">
          {GRADES.map((g) => (
            <button
              key={g.level}
              type="button"
              class={g.level === current ? 'review-grade current' : 'review-grade'}
              title={`Mark as ${g.name.toLowerCase()} and move to the next word (press ${g.key} to mark without moving)`}
              onClick={async () => {
                // A second quick tap would grade the same word again: ignored while the grade is saved and the next section loads.
                if (grading || reader.busy.value) return;
                grading = true;
                try {
                  await gradeFocused(g.level);
                } finally {
                  grading = false;
                }
                await reader.reviewMove('next');
              }}
            >
              <span class={g.mark || undefined}>{g.name}</span>
            </button>
          ))}
        </div>
        <div class="review-moves">
          <button type="button" class="btn-secondary review-btn" id="review-prev" title="Go to previous word (Shift+Tab)" onClick={() => void reader.reviewMove('prev')}>
            Previous
          </button>
          <button type="button" class="btn-secondary review-btn" id="review-define" title="Show dictionary definition (D)" onClick={defineFocused}>
            Definition
          </button>
          <button type="button" class="btn-secondary review-btn" id="review-next" title="Go to next word (Tab)" onClick={() => void reader.reviewMove('next')}>
            Next
          </button>
        </div>
      </div>
      <span class="review-bar-keys review-key-hints">
        <kbd>←</kbd>
        <kbd>→</kbd>
        <kbd>↑</kbd>
        <kbd>↓</kbd> move · <kbd>1</kbd>
        <kbd>2</kbd>
        <kbd>3</kbd> grade
        <span class="review-key-space">
          {' '}
          · <kbd>Space</kbd> repeat last grade
        </span>
      </span>
      <FocusAnnouncer />
    </div>
  );
}

/** Leaves review: a quiet cross at the end of the counts row. */
export function ReviewExit() {
  return (
    <button type="button" class="btn-quiet review-exit-btn" id="review-exit" title="Exit review mode (Esc)" aria-label="Exit review" onClick={exitReview}>
      <Icon name="close" />
    </button>
  );
}

const STATUS = ['unknown', 'learning', 'known'];

/**
 * Tells a screen reader the word in focus and its status, "casa, learning",
 * each time the focus moves. The status is read when the focus arrives: a
 * grade button changes it and moves on, and only the next word is announced.
 */
function FocusAnnouncer() {
  const [focused, setFocused] = useState<{ word: string; status: string } | null>(null);
  // Filled after the region is on the page, so that the first word is announced too.
  useEffect(
    () =>
      effect(() => {
        const span = reader.review.focusMoved.value;
        if (!span) {
          setFocused(null);
          return;
        }
        const word = wordPieces(span).map((piece) => piece.textContent ?? '').join('');
        setFocused({ word, status: STATUS[Math.min(Number(span.dataset.level) || 0, KNOWN)] ?? 'unknown' });
      }),
    [],
  );
  return (
    <div class="visually-hidden" aria-live="polite">
      {focused && (
        <>
          <span lang={language.value}>{focused.word}</span>, {focused.status}
        </>
      )}
    </div>
  );
}
