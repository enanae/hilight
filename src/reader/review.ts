/**
 * Keyboard review: a focus ring that moves from word to word, by default
 * over the words that are not known yet.
 */
import { signal, type ReadonlySignal } from '@preact/signals-core';
import { KNOWN, type Level } from '../types';
import { wordSpans } from './highlighter';

export type ReviewMove = 'next' | 'prev' | 'up' | 'down';

export interface ReviewSession {
  readonly active: ReadonlySignal<boolean>;
  readonly includeKnown: ReadonlySignal<boolean>;
  /** The focused word span, or null. */
  focused(): HTMLElement | null;
  /** Start reviewing the words under root. Returns false (and stays inactive) when there is no eligible word. */
  enter(root: ParentNode, options?: { from?: 'start' | 'end'; near?: HTMLElement | null }): boolean;
  exit(): void;
  /** 'start' / 'end' when there is no further word in that direction. */
  move(move: ReviewMove): 'moved' | 'start' | 'end';
  toggleFilter(): void;
  /** The level last given with a grade, for "repeat last grade" (null until one is given; cleared by exit). */
  lastGrade: Level | null;
}

const FOCUSED_CLASS = 'hl-focused';
/** Word centres closer than this vertically are on the same line. */
const LINE_TOLERANCE_PX = 5;

function centre(span: HTMLElement): { x: number; y: number } {
  const rect = span.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export function createReviewSession(): ReviewSession {
  const active = signal(false);
  const includeKnown = signal(false);
  let root: ParentNode | null = null;
  let current: HTMLElement | null = null;

  const eligible = (span: HTMLElement) => includeKnown.value || span.dataset.level !== String(KNOWN);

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
    if (!span) return;
    span.classList.add(FOCUSED_CLASS);
    span.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }

  /** The adjacent line's word nearest in x, among the eligible words. */
  function vertical(spans: HTMLElement[], dir: 1 | -1): HTMLElement | null {
    if (!current) return null;
    const from = centre(current);
    let best: { span: HTMLElement; y: number; dx: number } | null = null;
    for (const span of spans) {
      if (span === current || !eligible(span)) continue;
      const { x, y } = centre(span);
      if ((y - from.y) * dir <= LINE_TOLERANCE_PX) continue;
      const dx = Math.abs(x - from.x);
      if (
        !best ||
        (best.y - y) * dir > LINE_TOLERANCE_PX ||
        (Math.abs(best.y - y) <= LINE_TOLERANCE_PX && dx < best.dx)
      ) {
        best = { span, y, dx };
      }
    }
    return best?.span ?? null;
  }

  const session: ReviewSession = {
    active,
    includeKnown,
    lastGrade: null,

    focused: () => (active.value ? current : null),

    enter(newRoot, { from = 'start', near = null } = {}) {
      root = newRoot;
      const spans = wordSpans(newRoot);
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
      root = null;
      active.value = false;
      session.lastGrade = null;
    },

    move(move) {
      const dir = move === 'next' || move === 'down' ? 1 : -1;
      const boundary = dir === 1 ? 'end' : 'start';
      if (!active.value || !root) return boundary;
      const spans = wordSpans(root);
      let target: HTMLElement | null;
      if (move === 'up' || move === 'down') {
        target = vertical(spans, dir);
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
      if (!active.value || !root || !current || eligible(current)) return;
      const spans = wordSpans(root);
      const at = spans.indexOf(current);
      const target = nearest(spans, at, 1) ?? nearest(spans, at, -1);
      if (target) focus(target);
    },
  };
  return session;
}
