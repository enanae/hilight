/** Which of a section's words are on screen: the reader's place is read from the first of them, and they are marked first. */
import { blockOf, type TextRun } from '../text/blocks';
import { boxOf } from './far-text';

/** How many words after the binary search's result firstVisibleWord tries, to find one on screen. */
const FIRST_WORD_STEPS = 200;

/** The page the words are read from. */
export interface Screen {
  /** The element that scrolls the text. */
  scroller: HTMLElement;
  /** The section's text. */
  content: HTMLElement;
  /** The text runs top to bottom, right to left. */
  vertical: boolean;
  /** A section is opening: the page is not yet where it will be. */
  busy: boolean;
}

/** How far a line may reach over the top edge and still count as whole: a place put at the top is often a fraction of a px off. */
const CUT_PX = 1;

/** Whether the top edge cuts the line, or hides all of it. The page then hides what is left of it (pale-lines.ts). */
export const isCutAtTop = ({ top }: Pick<DOMRect, 'top'>, edge: number): boolean => top < edge - CUT_PX;

/** Whether any part of the span is inside the scroller's box. */
export function isOnScreen(scroller: HTMLElement, span: HTMLElement): boolean {
  return insideBox(scroller.getBoundingClientRect(), span);
}

/** Whether any part of the span is inside box, the scroller's box (isOnScreen, for many words against one box). */
export function insideBox(box: DOMRect, span: HTMLElement): boolean {
  // Nothing is laid out (a hidden page): every word counts as on screen.
  if (box.width === 0 && box.height === 0) return true;
  const rect = span.getBoundingClientRect();
  // A word with no box (display: none) is nowhere.
  if (rect.width === 0 && rect.height === 0) return false;
  return rect.bottom > box.top && rect.top < box.bottom && rect.right > box.left && rect.left < box.right;
}

/**
 * The first word on screen, or null when there is none. Words mostly
 * follow each other along the scroll axis, so a binary search finds the
 * first word not wholly before the visible part without measuring every
 * word. Columns, floats and tables can put a later word higher up, so the
 * search may land on a word off screen: from there the first word on
 * screen is looked for, at most FIRST_WORD_STEPS words on; failing that
 * the search's word is taken.
 */
export function firstWordOnScreen(screen: Screen, spans: HTMLElement[]): HTMLElement | null {
  const box = screen.scroller.getBoundingClientRect();
  // Nothing is laid out (a hidden page): every word counts as on screen, as in isOnScreen.
  if (box.width === 0 && box.height === 0) return spans[0] ?? null;
  // A word that the top edge cuts counts as before the screen: the reader does not see it.
  const before = (span: HTMLElement) => {
    // A word far away may be left out of the layout (far-text.ts): it lies where its stand-in block does.
    const rect = boxOf(span);
    return screen.vertical ? rect.left + rect.width / 2 >= box.right : isCutAtTop(rect, box.top);
  };
  const low = wordNearTheTop(screen, spans, box, before) ?? searchFirstNotBefore(spans, before);
  for (let i = low; i < Math.min(spans.length, low + FIRST_WORD_STEPS); i++) {
    if (insideBox(box, spans[i]!)) return spans[i]!;
  }
  return spans[low] ?? null;
}

/** The index of the first span not `before` the screen, by halving: reads the boxes of words far off screen. */
function searchFirstNotBefore(spans: HTMLElement[], before: (span: HTMLElement) => boolean): number {
  let low = 0;
  let high = spans.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (before(spans[middle]!)) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * The same index, found from what is drawn at the top of the screen: one hit test, then a few words back. Only words
 * near the screen are measured, so paragraphs far away are never laid out to find the place (they may be left
 * unlaid by the browser, as with content-visibility). Null when nothing of the text is drawn there (a panel over
 * the page, an image, vertical text): the halving search does it then.
 */
function wordNearTheTop(screen: Screen, spans: HTMLElement[], box: DOMRect, before: (span: HTMLElement) => boolean): number | null {
  // While a section opens the page is not yet where it will be: a hit test then lays out the page early, between
  // the opening's steps, and the reader sees it move (e2e opening:phoneStoredBookOpensWithoutThePageJumping).
  if (screen.vertical || screen.busy) return null;
  const root = screen.content.getRootNode() as Document | ShadowRoot;
  if (typeof root.elementFromPoint !== 'function') return null;
  let hit: HTMLElement | null = null;
  for (let y = box.top + 4; y < box.top + Math.min(box.height / 3, 160) && hit === null; y += 10) {
    for (const share of [0.3, 0.5, 0.7]) {
      const drawn = root.elementFromPoint(box.left + box.width * share, y);
      // Something of the app's lies over the text (a panel, the dimmed page while a chapter opens): no word can be
      // hit, and each further try costs a phone a few milliseconds (a quarter of a second in all, under Contents).
      if (drawn && drawn.getRootNode() !== root) return null;
      const word = drawn?.closest<HTMLElement>('.hl-word:not([data-cont])');
      if (word && screen.content.contains(word)) {
        hit = word;
        break;
      }
    }
  }
  if (hit === null) return null;
  let index = spans.indexOf(hit);
  if (index < 0) return null;
  // Back to the first word of the screen's top line, and past any above it that the hit test went beyond.
  for (let steps = 0; index > 0 && !before(spans[index - 1]!); steps++) {
    if (steps >= FIRST_WORD_STEPS) return null;
    index--;
  }
  // On from a line that the top edge cuts, which the hit test finds first.
  for (let steps = 0; index < spans.length && before(spans[index]!); steps++) {
    if (steps >= FIRST_WORD_STEPS) return null;
    index++;
  }
  return index < spans.length ? index : null;
}

/** The runs on screen and a screen's worth either side, as a range [from, to): marked before the section is drawn. */
export function runsNearScreen(screen: Pick<Screen, 'scroller' | 'content' | 'vertical'>, runs: TextRun[]): [number, number] {
  const box = screen.scroller.getBoundingClientRect();
  const rectOf = (run: TextRun) => {
    const parent = run.nodes[0]?.parentElement;
    return parent ? boxOf(blockOf(parent, screen.content)) : null;
  };
  const v = screen.vertical;
  // Along the block direction: the top in horizontal text, the right edge in vertical text.
  const size = v ? box.width : box.height;
  const before = (rect: DOMRect | null) => !!rect && (v ? rect.left >= box.right + size : rect.bottom <= box.top - size);
  const after = (rect: DOMRect | null) => !!rect && (v ? rect.right <= box.left - size : rect.top >= box.bottom + size);
  let low = 0;
  let high = runs.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (before(rectOf(runs[middle]!))) low = middle + 1;
    else high = middle;
  }
  let to = low;
  while (to < runs.length && !after(rectOf(runs[to]!))) to++;
  return [low, to];
}
