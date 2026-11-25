import { effect } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { KNOWN } from '../../types';
import { defineFocused, exitReview, gradeFocused, reader, wordPieces } from '../actions';
import { language } from '../state';

const GRADES = [
  { level: 0, symbol: '?', name: 'Unknown', key: '1', cls: 'stat-unknown' },
  { level: 1, symbol: '~', name: 'Learning', key: '2', cls: 'stat-learning' },
  { level: 2, symbol: '✓', name: 'Known', key: '3', cls: 'stat-known' },
] as const;

/** Set from a grade button's tap until its grade is saved; reviewMove then sets reader.busy if it loads a section. */
let grading = false;

/**
 * The review controls: they work by touch at any width, and the key hints sit
 * beside them on a wide screen. A grade button grades and moves to the next
 * word, so a touch is one tap per word; the keys 1 2 3 grade and stay.
 */
export function ReviewBar() {
  return (
    <div class="bottom-bar-review">
      <span class="review-bar-label">REVIEW</span>
      <div class="review-controls" role="group" aria-label="Review controls">
        <button type="button" class="review-btn" id="review-prev" title="Previous word (Shift+Tab)" onClick={() => void reader.reviewMove('prev')}>
          <span aria-hidden="true">‹</span> Prev
        </button>
        <button type="button" class="review-btn" id="review-next" title="Next word (Tab)" onClick={() => void reader.reviewMove('next')}>
          Next <span aria-hidden="true">›</span>
        </button>
        {GRADES.map((g) => (
          <button
            key={g.level}
            type="button"
            class={`review-btn review-grade ${g.cls}`}
            title={`Mark as ${g.name.toLowerCase()} and go to the next word (${g.key} marks without moving)`}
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
            <span aria-hidden="true">{g.symbol}</span> {g.name}
          </button>
        ))}
        <button type="button" class="review-btn" id="review-define" title="Show definition (d)" onClick={defineFocused}>
          Definition
        </button>
        <button type="button" class="review-btn review-exit-btn" id="review-exit" title="Exit review mode (Esc)" onClick={exitReview}>
          <span aria-hidden="true">✕</span> Exit
        </button>
      </div>
      <span class="review-bar-keys review-key-hints">
        <kbd>←</kbd>
        <kbd>→</kbd>
        <kbd>↑</kbd>
        <kbd>↓</kbd> move · <kbd>1</kbd>
        <kbd>2</kbd>
        <kbd>3</kbd> grade · <kbd>Space</kbd> repeat grade
      </span>
      <FocusAnnouncer />
    </div>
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
