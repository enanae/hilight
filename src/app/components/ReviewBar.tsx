import { effect } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { Level } from '../../types';
import { defineFocused, exitReview, gradeFocused, reader, wordPieces } from '../actions';
import { language, levels } from '../state';
import { Icon } from './Icon';
import { levelWord } from './LevelMark';
import { StatusChoice } from './StatusChoice';

/** Set from a grade button's tap until its grade is saved; reviewMove then sets reader.busy if it loads a section. */
let grading = false;

/**
 * The review controls: they work by touch at any width, and the key hints sit
 * beside them on a wide screen. A grade button grades and moves to the next
 * word, so a touch is one tap per word; the keys 1 2 3 (one per level) grade and stay. On a
 * phone the grades are one row and the moves another; Exit is in the counts
 * row above them (ReviewExit, placed by BottomBar).
 */
export function ReviewBar() {
  // The focused word's grade, boxed on its button; read again when the counts change, which grading with 1 2 3 does.
  const focusedSpan = reader.review.focusMoved.value;
  void reader.counts.value;
  const current = focusedSpan ? Number(focusedSpan.dataset.level) || 0 : null;
  const config = levels.value;
  return (
    <div class="bottom-bar-review">
      <div class="review-controls" role="group" aria-label="Review controls">
        <StatusChoice
          class="review-grades"
          buttonClass="review-grade"
          current={current}
          title={({ level, key }) => `Mark as ${levelWord(config, level.id)} and move to the next word (press ${key} to mark without moving)`}
          onChoose={async (level) => {
            // A second quick tap would grade the same word again: ignored while the grade is saved and the next section loads.
            if (grading || reader.busy.value) return;
            grading = true;
            try {
              await gradeFocused(level);
            } finally {
              grading = false;
            }
            await reader.reviewMove('next');
          }}
        />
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
        <kbd>↓</kbd> move ·{' '}
        {config.map((level, i) => (
          <kbd key={level.id}>{i + 1}</kbd>
        ))}{' '}
        grade
        <span class="review-key-space">
          {' '}
          · <kbd>Space</kbd> repeat last grade
        </span>
      </span>
      <FocusAnnouncer />
    </div>
  );
}

/**
 * Whether review also stops on known words (the A key): a quiet button that
 * is pressed while it does, beside the exit cross. Placeholder text, for the
 * writer's review.
 */
export function ReviewFilter() {
  const all = reader.review.includeKnown.value;
  const config = levels.value;
  return (
    <button
      type="button"
      class="btn-quiet review-filter-btn"
      id="review-filter"
      title={`Also stop on ${levelWord(config, config.at(-1)!.id)} words (A)`}
      aria-pressed={all}
      onClick={() => reader.review.toggleFilter()}
    >
      All words
    </button>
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
        setFocused({ word, status: levelWord(levels.value, (Number(span.dataset.level) || 0) as Level) });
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
