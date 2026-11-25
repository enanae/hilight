/**
 * Keyboard review: a focus ring that moves from word to word, by default
 * over the words that are not known yet.
 */
import { signal, type ReadonlySignal } from '@preact/signals-core';
import { KNOWN, type Level } from '../types';
import { linePosition, smoothScroll } from './axis';
import { isVocabularySpan, wordSpans } from './highlighter';

/** 'up' / 'down': the previous / next line, which in vertical text is the column to the right / left. */
export type ReviewMove = 'next' | 'prev' | 'up' | 'down';

export interface ReviewSession {
  readonly active: ReadonlySignal<boolean>;
  readonly includeKnown: ReadonlySignal<boolean>;
  /** The focused word span, or null. */
  focused(): HTMLElement | null;
  /** The same as a signal, which changes only when the focus moves (a grade does not change it): for announcing the word. */
  readonly focusMoved: ReadonlySignal<HTMLElement | null>;
  /**
   * Start reviewing the words under root, or the words a function gives (a
   * part of a section). Returns false (and stays inactive) when there is no eligible word.
   */
  enter(root: ParentNode | (() => HTMLElement[]), options?: { from?: 'start' | 'end'; near?: HTMLElement | null }): boolean;
  exit(): void;
  /** 'start' / 'end' when there is no further word in that direction. */
  move(move: ReviewMove): 'moved' | 'start' | 'end';
  toggleFilter(): void;
  /** The level last given with a grade, for "repeat last grade" (null until one is given; cleared by exit). */
  lastGrade: Level | null;
}

const FOCUSED_CLASS = 'hl-focused';
/** Word centres closer than this across the lines are on the same line. */
const LINE_TOLERANCE_PX = 5;

/** Whether review stops at a word span: names and grammar words never, known words only when they are included. */
export function reviewable(span: HTMLElement, includeKnown: boolean): boolean {
  return isVocabularySpan(span) && (includeKnown || span.dataset.level !== String(KNOWN));
}

/** `vertical` says whether the text is set top to bottom, so that a line is a column. */
export function createReviewSession(vertical: () => boolean = () => false): ReviewSession {
  const active = signal(false);
  const includeKnown = signal(false);
  let words: (() => HTMLElement[]) | null = null;
  let current: HTMLElement | null = null;
  const focusMoved = signal<HTMLElement | null>(null);

  const eligible = (span: HTMLElement) => reviewable(span, includeKnown.value);

  /** The first eligible span after (dir 1) or before (dir -1) index `from` of `spans`. */
  function nearest(spans: HTMLElement[], from: number, dir: 1 | -1): HTMLElement | null {
    for (let i = from + dir; i >= 0 && i < spans.length; i += dir) {
      const span = spans[i];
      if (span && eligible(span)) return span;
    }
    return null;
  }

  function focus(span: HTMLElement | null): void {
    current?.classList.remove(FOCUSED_CLASS);
    current = span;
    focusMoved.value = span;
    if (!span) return;
    span.classList.add(FOCUSED_CLASS);
    span.scrollIntoView?.({ block: 'center', behavior: smoothScroll() });
  }

  /** The adjacent line's word nearest along the line, among the eligible words. */
  function adjacentLine(spans: HTMLElement[], dir: 1 | -1): HTMLElement | null {
    if (!current) return null;
    const isVertical = vertical();
    const from = linePosition(current.getBoundingClientRect(), isVertical);
    let best: { span: HTMLElement; line: number; distance: number } | null = null;
    for (const span of spans) {
      if (span === current || !eligible(span)) continue;
      const { line, along } = linePosition(span.getBoundingClientRect(), isVertical);
      if ((line - from.line) * dir <= LINE_TOLERANCE_PX) continue;
      const distance = Math.abs(along - from.along);
      if (
        !best ||
        (best.line - line) * dir > LINE_TOLERANCE_PX ||
        (Math.abs(best.line - line) <= LINE_TOLERANCE_PX && distance < best.distance)
      ) {
        best = { span, line, distance };
      }
    }
    return best?.span ?? null;
  }

  const session: ReviewSession = {
    active,
    includeKnown,
    focusMoved,
    lastGrade: null,

    focused: () => (active.value ? current : null),

    enter(root, { from = 'start', near = null } = {}) {
      words = typeof root === 'function' ? root : () => wordSpans(root);
      const spans = words();
      const at = near ? spans.indexOf(near) : -1;
      let start: HTMLElement | null = null;
      if (near && at >= 0) start = eligible(near) ? near : nearest(spans, at, 1);
      start ??= from === 'end' ? nearest(spans, spans.length, -1) : nearest(spans, -1, 1);
      focus(start);
      active.value = start !== null;
      return active.value;
    },

    exit() {
      focus(null);
      words = null;
      active.value = false;
      session.lastGrade = null;
    },

    move(move) {
      const dir = move === 'next' || move === 'down' ? 1 : -1;
      const boundary = dir === 1 ? 'end' : 'start';
      if (!active.value || !words) return boundary;
      const spans = words();
      let target: HTMLElement | null;
      if (move === 'up' || move === 'down') {
        target = adjacentLine(spans, dir);
      } else {
        // A focused word that left the section (the section changed) counts as being before its start or after its end.
        const at = current ? spans.indexOf(current) : -1;
        target = nearest(spans, at >= 0 ? at : dir === 1 ? -1 : spans.length, dir);
      }
      if (!target) return boundary;
      focus(target);
      return 'moved';
    },

    toggleFilter() {
      includeKnown.value = !includeKnown.value;
      if (!active.value || !words || !current || eligible(current)) return;
      const spans = words();
      const at = spans.indexOf(current);
      const target = nearest(spans, at, 1) ?? nearest(spans, at, -1);
      if (target) focus(target);
    },
  };
  return session;
}
