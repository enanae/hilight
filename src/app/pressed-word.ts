/** The word whose definition is open: its mark on the page, and where it is on screen. */
import { blockOf } from '../text/blocks';
import { effect, untracked } from '@preact/signals';
import { rectAtRest } from '../glide';
import { phraseRect } from './phrase-selection';
import { clearWordFill, drawWordFill } from '../phrases/outline';
import { joinedParticles } from './joined-particles';
import { sentenceAround } from './sentence';
import { definition, language, panel } from './state';

/** Marks the word whose definition is open, on all its pieces. */
const PRESSED_CLASS = 'hl-pressed';

/** The word whose definition is open: the span pressed and all its pieces. Kept only while the popup is open. */
let pressed: { span: HTMLElement; pieces: HTMLElement[] } | null = null;

/** The frame that draws the pressed word's fill, if one is waiting. */
let fillFrame = 0;

export function markPressed(next: typeof pressed): void {
  for (const piece of pressed?.pieces ?? []) piece.classList.remove(PRESSED_CLASS);
  pressed = next;
  for (const piece of next?.pieces ?? []) piece.classList.add(PRESSED_CLASS);
  showPressedFill();
}

/** The last span inside the pressed word's fill: its last particle, or its own last piece. */
export function endOfFill(): HTMLElement | undefined {
  return joinedParticles(pressed?.span ?? null, language.peek()).at(-1)?.span ?? pressed?.pieces.at(-1);
}

/**
 * The soft ink fill around the pressed word, from its first piece to its last
 * (selection story SL3). Taken away at once; drawn in the next frame's own
 * layout, as the handles are (end-handles.ts), so that opening the word's panel
 * does not lay the chapter out an extra time.
 */
function showPressedFill(): void {
  if (fillFrame) cancelAnimationFrame(fillFrame);
  fillFrame = 0;
  // Gone at once when no word is pressed. From one word to the next (Next word) the fill drawn is moved in the next
  // frame, before anything is painted: taken out of the book's text and put back at each word, it made the browser
  // lay the whole chapter out again (Ane, 21 Dec 2026: lag at Next word in a long chapter).
  if (!pressed) {
    clearWordFill();
    return;
  }
  const draw = () => {
    fillFrame = 0;
    const first = pressed?.pieces[0];
    const last = endOfFill();
    if (first?.isConnected && last?.isConnected) drawWordFill(first, last);
    else clearWordFill();
  };
  if (typeof requestAnimationFrame !== 'function') draw();
  else fillFrame = requestAnimationFrame(draw);
}

// The outline of a word found in Vocabulary goes when Vocabulary closes.
effect(() => {
  if (panel.value === 'vocab' || definition.value) return;
  untracked(() => markPressed(null));
});

/** The word whose definition is open, with its pieces, also once it is not on the page any more. */
export function pressedWord(): { readonly span: HTMLElement; readonly pieces: readonly HTMLElement[] } | null {
  return pressed;
}

/** The span of the open popup's word, or null when it is not on the page any more. */
export function pressedWordSpan(): HTMLElement | null {
  return pressed?.span.isConnected ? pressed.span : null;
}

/** Where the word of the open popup is on screen, once the page rests, or null when it is not on the page any more. */
export function pressedWordRect(): DOMRect | null {
  return pressed?.span.isConnected ? rectAtRest(pressed.span) : null;
}

/** The words of the fixed expression or grammar pattern the open popup's word is read inside, while its panel shows it. */
let pressedExpression: readonly HTMLElement[] | null = null;

/** Set while the popup's word shows the meaning of the expression it is read inside; null once it does not. */
export function showExpressionOfPressed(words: readonly HTMLElement[] | null): void {
  pressedExpression = words;
}

/**
 * The box around the whole expression the open popup's word is read inside, on screen: the sheet keeps it clear, so
 * that the reader sees the whole of 趁河馬從水裡出來吃草的時候 above its panel, not only 趁 (Ane, 17 Dec 2026). Null
 * when the word is read alone.
 */
export function pressedExpressionRect(): DOMRect | null {
  if (!pressed?.span.isConnected || !pressedExpression?.includes(pressed.span)) return null;
  return phraseRect([...pressedExpression]);
}

/** The words of the sentence, or the sentences, that the open card is about, found once: the card keeps clear of them. */
let sentenceOf: { first: HTMLElement; last: HTMLElement; spans: HTMLElement[] } | null = null;

/** The box on screen around the lines of the sentence that these words are in (more than one for a phrase that goes on into the next), or null when they are not on the page. */
export function sentenceRect(words: readonly HTMLElement[]): { left: number; top: number; right: number; bottom: number } | null {
  const first = words[0];
  const last = words.at(-1);
  if (!first?.isConnected || !last?.isConnected) return null;
  if (sentenceOf?.first !== first || sentenceOf.last !== last) {
    const around = (word: HTMLElement) => sentenceAround(word, language.value)?.spans ?? [word];
    sentenceOf = { first, last, spans: first === last ? around(first) : [...new Set([...around(first), ...around(last)])] };
  }
  let box: { left: number; top: number; right: number; bottom: number } | null = null;
  for (const piece of sentenceOf.spans) {
    if (!piece.isConnected) continue;
    const r = rectAtRest(piece);
    if (r.width === 0 && r.height === 0) continue;
    box = box ? { left: Math.min(box.left, r.left), top: Math.min(box.top, r.top), right: Math.max(box.right, r.right), bottom: Math.max(box.bottom, r.bottom) } : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }
  return box;
}

/** The element that scrolls the word of the open popup: the reader's scroller, outside the book's shadow root. */
export function pressedWordScroller(): HTMLElement | null {
  return pressed?.span.isConnected ? scrollerOf(pressed.span) : null;
}

/** The reader's scroller that holds a word span, outside the book's shadow root. */
export function scrollerOf(span: HTMLElement): HTMLElement | null {
  const root = span.getRootNode();
  const start = root instanceof ShadowRoot ? root.host : span;
  return start.closest<HTMLElement>('.epub-scroller');
}

/** The spans of the word the span is a piece of (see highlightWords), in order; they are all in its block. */
export function wordPieces(span: HTMLElement): HTMLElement[] {
  const spans = [...blockOf(span).querySelectorAll<HTMLElement>('.hl-word')];
  let start = spans.indexOf(span);
  if (start < 0) return [span];
  let end = start;
  const sameWord = (other: HTMLElement | undefined) => other?.dataset.word === span.dataset.word;
  while (spans[start]?.dataset.cont !== undefined && sameWord(spans[start - 1])) start--;
  while (spans[end + 1]?.dataset.cont !== undefined && sameWord(spans[end + 1])) end++;
  return spans.slice(start, end + 1);
}
