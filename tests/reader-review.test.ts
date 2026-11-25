import { beforeEach, describe, expect, it } from 'vitest';
import { highlightWords, wordSpans } from '../src/reader/highlighter';
import { createReviewSession, type ReviewSession } from '../src/reader/review';
import type { Level } from '../src/types';

// "b" and "d" are known.
const levelOf = (word: string): Level => (word === 'b' || word === 'd' ? 2 : 0);

let root: HTMLElement;
let review: ReviewSession;
const focusedText = () => review.focused()?.textContent;
const span = (text: string) => wordSpans(root).find((s) => s.textContent === text)!;

beforeEach(() => {
  root = document.createElement('div');
  root.innerHTML = '<p>a b c d e</p>';
  highlightWords(root, 'en', levelOf);
  review = createReviewSession();
});

describe('review session with names', () => {
  it('never focuses a name, also with known words included', async () => {
    const { setCorrections } = await import('../src/text/corrections');
    setCorrections('en', { joins: [], splits: [], forms: [], names: ['a', 'c'] });
    try {
      root.innerHTML = '<p>a b c d e</p>';
      highlightWords(root, 'en', levelOf);
      expect(review.enter(root)).toBe(true);
      expect(focusedText()).toBe('e');
      review.toggleFilter();
      review.exit();
      review.enter(root);
      expect(focusedText()).toBe('b');
      review.move('next');
      expect(focusedText()).toBe('d');
    } finally {
      setCorrections('en', null);
    }
  });

  it('never focuses a grammar word', async () => {
    const { setAnalyser } = await import('../src/text/tokenizer');
    setAnalyser('en', {
      tokenize: (text) =>
        text.split(/( )/).map((part) => (part === ' ' ? { text: part, isWord: false } : { text: part, isWord: true, ...(part === 'a' && { isGrammar: true as const }) })),
    });
    try {
      root.innerHTML = '<p>a b c</p>';
      highlightWords(root, 'en', levelOf);
      expect(review.enter(root)).toBe(true);
      expect(focusedText()).toBe('c');
      review.toggleFilter();
      review.move('prev');
      expect(focusedText()).toBe('b');
      expect(review.move('prev')).toBe('start');
    } finally {
      setAnalyser('en', null);
    }
  });
});

describe('review session', () => {
  it('enters at the first word that is not known, with the focus ring', () => {
    expect(review.enter(root)).toBe(true);
    expect(review.active.value).toBe(true);
    expect(focusedText()).toBe('a');
    expect(span('a').classList.contains('hl-focused')).toBe(true);
  });

  it('moves next and prev over words that are not known, reporting the ends', () => {
    review.enter(root);
    expect(review.move('next')).toBe('moved');
    expect(focusedText()).toBe('c');
    review.move('next');
    expect(focusedText()).toBe('e');
    expect(review.move('next')).toBe('end');
    expect(focusedText()).toBe('e');
    review.move('prev');
    review.move('prev');
    expect(review.move('prev')).toBe('start');
    expect(span('c').classList.contains('hl-focused')).toBe(false);
  });

  it('enters from the end', () => {
    review.enter(root, { from: 'end' });
    expect(focusedText()).toBe('e');
  });

  it('enters at the word given as near, or the next eligible one after it', () => {
    review.enter(root, { near: span('c') });
    expect(focusedText()).toBe('c');
    review.enter(root, { near: span('d') });
    expect(focusedText()).toBe('e');
  });

  it('stays inactive when every word is known', () => {
    root.innerHTML = '<p>b d</p>';
    highlightWords(root, 'en', levelOf);
    expect(review.enter(root)).toBe(false);
    expect(review.active.value).toBe(false);
    expect(review.focused()).toBeNull();
  });

  it('continues from the position of a word just graded known', () => {
    review.enter(root, { near: span('c') });
    span('c').dataset.level = '2';
    expect(review.move('next')).toBe('moved');
    expect(focusedText()).toBe('e');
    span('e').dataset.level = '2';
    review.move('prev');
    expect(focusedText()).toBe('a');
  });

  it('includes known words after toggleFilter, and leaves a known word when toggled back', () => {
    review.enter(root);
    review.toggleFilter();
    expect(review.includeKnown.value).toBe(true);
    review.move('next');
    expect(focusedText()).toBe('b');
    review.toggleFilter();
    expect(focusedText()).toBe('c');
  });

  it('exit removes the ring and clears the last grade', () => {
    review.enter(root);
    review.lastGrade = 1;
    review.exit();
    expect(review.active.value).toBe(false);
    expect(review.lastGrade).toBeNull();
    expect(root.querySelector('.hl-focused')).toBeNull();
  });

  it('up and down pick the word on the adjacent line nearest in x', () => {
    root.innerHTML = '<p>a1 a2 a3 c1 c2 c3 e1 e2</p>';
    highlightWords(root, 'en', levelOf);
    // Three lines of words, 20 px apart; each word is 40 px wide.
    const layout: Record<string, [number, number]> = {
      a1: [0, 0], a2: [50, 0], a3: [100, 0],
      c1: [0, 20], c2: [60, 20], c3: [110, 20],
      e1: [20, 40], e2: [90, 40],
    };
    for (const s of wordSpans(root)) {
      const [left, top] = layout[s.textContent!]!;
      s.getBoundingClientRect = () => ({ left, top, width: 40, height: 16 }) as DOMRect;
    }
    review.enter(root, { near: span('a2') });
    expect(review.move('down')).toBe('moved');
    expect(focusedText()).toBe('c2');
    review.move('down');
    expect(focusedText()).toBe('e2');
    expect(review.move('down')).toBe('end');
    review.move('up');
    review.move('up');
    expect(focusedText()).toBe('a3');
    expect(review.move('up')).toBe('start');
  });
});

describe('review scrolling and reduced motion', () => {
  it('scrolls the focused word into view smoothly, or at once when reduced motion is asked for', () => {
    const scrolls: ScrollIntoViewOptions[] = [];
    Element.prototype.scrollIntoView = function (options?: boolean | ScrollIntoViewOptions) {
      if (typeof options === 'object') scrolls.push(options);
    };
    const original = window.matchMedia;
    let reduce = false;
    window.matchMedia = ((query: string) => ({ matches: reduce && query === '(prefers-reduced-motion: reduce)' })) as typeof window.matchMedia;
    try {
      review.enter(root);
      reduce = true;
      review.move('next');
      expect(scrolls.map((s) => s.behavior)).toEqual(['smooth', 'auto']);
    } finally {
      window.matchMedia = original;
    }
  });
});
