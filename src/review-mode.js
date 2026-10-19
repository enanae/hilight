/**
 * Review Mode: keyboard-driven word navigation and grading.
 *
 * The module owns the review session: whether it is active, the focused
 * word, the filter, the last grade, and a pending resume after a section
 * change. Leaving review mode ends all of it. The key bindings live in
 * main.js.
 */
import { LEVEL_KNOWN } from './vocabulary.js';

const FOCUSED_CLASS = 'hl-focused';

const session = {
  active: false,
  focused: null,
  showAll: false,
  lastGrade: null,
  resume: null,          // 'forward' | 'backward' while a section change is pending
  lastInteracted: null,  // the word last tapped or clicked, where review starts
};

/** Reset the session to its initial values (for tests). */
export function resetReviewSession() {
  exitReviewMode();
  session.showAll = false;
  session.lastInteracted = null;
}

/** Remember the word the reader last tapped or clicked. */
export function rememberInteraction(span) {
  session.lastInteracted = span;
}

/** Ask for review mode to continue in the next rendered section. */
export function resumeOnNextSection(direction) {
  session.resume = direction;
}

/** Continue review mode in a newly rendered section if a resume is pending. */
export function resumeIfPending(iframeDoc) {
  if (!session.resume) return;
  const direction = session.resume;
  session.resume = null;
  session.lastInteracted = null;
  session.focused = null;
  enterReviewMode(iframeDoc, { direction });
}

export function lastGrade() {
  return session.lastGrade;
}

export function setLastGrade(level) {
  session.lastGrade = level;
}

/**
 * Move the focus one step: 'next', 'prev', 'up' or 'down'.
 * @returns {'moved'|'end'|'start'} 'end' or 'start' when the page has no word further on
 */
export function moveFocus(iframeDoc, move) {
  if (move === 'next') return focusNextWord(iframeDoc);
  if (move === 'prev') return focusPrevWord(iframeDoc);
  if (move === 'up') return focusWordAbove(iframeDoc);
  return focusWordBelow(iframeDoc);
}

/** Whether review mode is currently active. */
export function isReviewMode() {
  return session.active;
}

/**
 * Enter review mode. Focuses the nearest eligible word to the last
 * mouse/touch interaction, or the first eligible word if none.
 * @param {Document} iframeDoc - the epub iframe document
 * @param {Object} [options]
 * @param {'forward'|'backward'} [options.direction='forward'] - which end to
 *   start from when no lastInteractedWord is available (e.g. chapter resume)
 */
export function enterReviewMode(iframeDoc, { direction = 'forward' } = {}) {
  if (!iframeDoc) return;
  session.active = true;

  const words = getFilteredWordList(iframeDoc);
  if (words.length === 0) {
    // No words to review on this page
    session.active = false;
    return;
  }

  // Start from the last word the user interacted with, if it's on this page
  const lastWord = session.lastInteracted;
  if (lastWord) {
    const idx = words.indexOf(lastWord);
    if (idx >= 0) {
      focusWord(words[idx]);
      return;
    }
    // Last interacted word isn't eligible (e.g. filtered out as known) —
    // find the nearest eligible word by document position
    const nearest = findNearestByPosition(iframeDoc, lastWord, words, 'forward');
    if (nearest) {
      focusWord(nearest);
      return;
    }
  }

  // Fallback: first word for forward navigation, last word for backward
  focusWord(direction === 'backward' ? words[words.length - 1] : words[0]);
}

/** Exit review mode: remove the focus ring and end the session. */
export function exitReviewMode() {
  if (session.focused) {
    session.focused.classList.remove(FOCUSED_CLASS);
  }
  session.active = false;
  session.focused = null;
  session.lastGrade = null;
  session.resume = null;
}

/**
 * Focus the next word in document order.
 * @param {Document} iframeDoc
 * @returns {'moved'|'end'} - 'end' if already at last word (caller may page forward)
 */
export function focusNextWord(iframeDoc) {
  if (!iframeDoc) return 'end';
  const words = getFilteredWordList(iframeDoc);
  if (words.length === 0) return 'end';

  const currentIdx = findCurrentIndex(words);
  if (currentIdx >= 0) {
    if (currentIdx < words.length - 1) {
      focusWord(words[currentIdx + 1]);
      return 'moved';
    }
    return 'end';
  }

  // Focused word was filtered out (e.g. just graded as known) —
  // find the nearest eligible word forward by DOM position
  if (session.focused) {
    const nearest = findNearestByPosition(iframeDoc, session.focused, words, 'forward');
    if (nearest) {
      focusWord(nearest);
      return 'moved';
    }
  }
  return 'end';
}

/**
 * Focus the previous word in document order.
 * @param {Document} iframeDoc
 * @returns {'moved'|'start'} - 'start' if already at first word
 */
export function focusPrevWord(iframeDoc) {
  if (!iframeDoc) return 'start';
  const words = getFilteredWordList(iframeDoc);
  if (words.length === 0) return 'start';

  const currentIdx = findCurrentIndex(words);
  if (currentIdx > 0) {
    focusWord(words[currentIdx - 1]);
    return 'moved';
  }
  if (currentIdx === 0) return 'start';

  // Focused word was filtered out — find the nearest eligible word backward
  if (session.focused) {
    const nearest = findNearestByPosition(iframeDoc, session.focused, words, 'backward');
    if (nearest) {
      focusWord(nearest);
      return 'moved';
    }
  }
  return 'start';
}

/**
 * Apply focus ring to a specific word span.
 * @param {HTMLElement} span - the .hl-word span to focus
 */
export function focusWord(span) {
  // Remove previous focus
  if (session.focused) {
    session.focused.classList.remove(FOCUSED_CLASS);
  }
  span.classList.add(FOCUSED_CLASS);
  session.focused = span;
  scrollWordIntoView(span);
}

/** Get the currently focused word span (or null). */
export function getFocusedWord() {
  return session.focused;
}

/**
 * Toggle between reviewing all words and only unknown and learning words.
 * Re-focuses the nearest eligible word after toggling.
 * @param {Document} iframeDoc
 */
export function toggleFilter(iframeDoc) {
  session.showAll = !session.showAll;
  if (!iframeDoc) return;

  const words = getFilteredWordList(iframeDoc);
  if (words.length === 0) {
    // No eligible words with new filter — stay focused on current or exit
    return;
  }

  // Try to keep the current focused word if it's still eligible
  const current = session.focused;
  if (current && words.includes(current)) return;

  // Focused word filtered out — find nearest by DOM position
  if (current) {
    const nearest = findNearestByPosition(iframeDoc, current, words, 'forward');
    if (nearest) { focusWord(nearest); return; }
  }
  focusWord(words[0]);
}

/** @returns {boolean} true if showing all words, false if filtering to unknown and learning words */
export function isShowingAll() {
  return session.showAll;
}

/**
 * Focus the nearest word on the line above the current word (spatial nav).
 * @param {Document} iframeDoc
 * @returns {'moved'|'start'}
 */
export function focusWordAbove(iframeDoc) {
  return focusWordSpatial(iframeDoc, 'up');
}

/**
 * Focus the nearest word on the line below the current word (spatial nav).
 * @param {Document} iframeDoc
 * @returns {'moved'|'end'}
 */
export function focusWordBelow(iframeDoc) {
  return focusWordSpatial(iframeDoc, 'down');
}

/**
 * Spatial word navigation: find the nearest word on an adjacent line.
 * Uses bounding rects to determine line positions, then picks the word
 * on the target line whose horizontal center is closest to the current word's.
 */
function focusWordSpatial(iframeDoc, direction) {
  if (!iframeDoc) return direction === 'up' ? 'start' : 'end';
  const words = getFilteredWordList(iframeDoc);
  if (words.length === 0) return direction === 'up' ? 'start' : 'end';

  const current = session.focused;
  if (!current) {
    focusWord(direction === 'up' ? words[words.length - 1] : words[0]);
    return 'moved';
  }

  const currentRect = current.getBoundingClientRect();
  const currentCenterX = currentRect.left + currentRect.width / 2;
  const currentCenterY = currentRect.top + currentRect.height / 2;
  const LINE_THRESHOLD = 5; // words within 5px y are on the same line

  // Find words on adjacent lines
  let candidates = [];
  for (const w of words) {
    if (w === current) continue;
    const rect = w.getBoundingClientRect();
    const centerY = rect.top + rect.height / 2;
    if (direction === 'up' && centerY < currentCenterY - LINE_THRESHOLD) {
      candidates.push({ word: w, centerX: rect.left + rect.width / 2, centerY });
    } else if (direction === 'down' && centerY > currentCenterY + LINE_THRESHOLD) {
      candidates.push({ word: w, centerX: rect.left + rect.width / 2, centerY });
    }
  }

  if (candidates.length === 0) return direction === 'up' ? 'start' : 'end';

  // Find the nearest line (closest y to current)
  candidates.sort((a, b) =>
    direction === 'up'
      ? b.centerY - a.centerY  // highest y first (closest line above)
      : a.centerY - b.centerY  // lowest y first (closest line below)
  );
  const targetLineY = candidates[0].centerY;
  const lineWords = candidates.filter(c => Math.abs(c.centerY - targetLineY) < LINE_THRESHOLD);

  // Pick the word on that line closest in x to the current word
  let best = lineWords[0];
  let bestDist = Math.abs(best.centerX - currentCenterX);
  for (let i = 1; i < lineWords.length; i++) {
    const dist = Math.abs(lineWords[i].centerX - currentCenterX);
    if (dist < bestDist) {
      best = lineWords[i];
      bestDist = dist;
    }
  }

  focusWord(best.word);
  return 'moved';
}

// ── Internal helpers ──────────────────────────────────────────────────

/**
 * Get the list of words eligible for navigation based on current filter.
 * @param {Document} iframeDoc
 * @returns {HTMLElement[]}
 */
function getFilteredWordList(iframeDoc) {
  const all = [...iframeDoc.querySelectorAll('.hl-word')];
  if (session.showAll) return all;
  // Default: skip known words (level 2)
  return all.filter(span => parseInt(span.dataset.level, 10) !== LEVEL_KNOWN);
}

/**
 * Find the index of the currently focused word in the given list.
 * Returns -1 if not found (focused word is null or was filtered out).
 */
function findCurrentIndex(words) {
  if (!session.focused) return -1;
  const idx = words.indexOf(session.focused);
  return idx >= 0 ? idx : -1;
}

/**
 * Find the nearest word in the filtered list by DOM position relative
 * to a reference span. Used when the focused word has been filtered out
 * (e.g. graded as known) and we need to find the next valid target.
 * @param {Document} iframeDoc
 * @param {HTMLElement} referenceSpan - the (possibly filtered-out) span
 * @param {HTMLElement[]} words - the filtered word list
 * @param {'forward'|'backward'} direction
 * @returns {HTMLElement|null}
 */
function findNearestByPosition(iframeDoc, referenceSpan, words, direction) {
  const allSpans = [...iframeDoc.querySelectorAll('.hl-word')];
  const pos = allSpans.indexOf(referenceSpan);
  if (pos < 0) return null;
  if (direction === 'forward') {
    return words.find(w => allSpans.indexOf(w) > pos) || null;
  }
  // backward: find last eligible word before the reference position
  for (let i = words.length - 1; i >= 0; i--) {
    if (allSpans.indexOf(words[i]) < pos) return words[i];
  }
  return null;
}

/**
 * Scroll the word span into view within the epub container.
 */
function scrollWordIntoView(span) {
  span.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
}
