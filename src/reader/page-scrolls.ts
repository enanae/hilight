/** Takes the page of the shown section to a place in it (page-place.ts), with the text before that place laid out first. */
import { linePosition, scrollAxis } from './axis';
import { layOutUpTo } from './late-layout';
import type { Arrival, PlaceHost } from './place-host';
import { lineHeightAt } from './place-now';
import { textBoxAt, textPointAt } from './text-place';

/**
 * Bring an element of the section to the start of the screen ('start' of the block direction: the top, or the
 * right edge in vertical text) by scrolling the page alone. scrollIntoView also scrolls every box around the
 * page that can scroll, the document among them: on a phone that pushed the book's name off the top of the
 * screen after a jump from Contents. Those are put back.
 */
function scrollPageAlone(scroller: HTMLElement, element: Element): void {
  const around: { box: Element; top: number; left: number }[] = [];
  for (let box = scroller.parentElement; box; box = box.parentElement) around.push({ box, top: box.scrollTop, left: box.scrollLeft });
  const page = scroller.ownerDocument.scrollingElement;
  if (page && !around.some((a) => a.box === page)) around.push({ box: page, top: page.scrollTop, left: page.scrollLeft });
  element.scrollIntoView({ block: 'start' });
  for (const { box, top, left } of around) {
    if (box.scrollTop !== top) box.scrollTop = top;
    if (box.scrollLeft !== left) box.scrollLeft = left;
  }
}

export function createPageScrolls(host: PlaceHost) {
  const { open } = host;
  const axis = () => scrollAxis(open.vertical.value);

  /**
   * Before the page is taken to node (to the section's end with none), the paragraphs above it are laid out: see
   * late-layout.ts. Chrome's scroll anchoring missed too, once in twelve steps back up from a reopened place (115 px).
   */
  function layOutBefore(node: Node | null): void {
    const mounted = open.screen;
    if (!mounted || mounted.view.content.dataset.hlLong === undefined) return;
    host.farText()?.bringBackAround(node);
    layOutUpTo(mounted.view.content, node);
  }

  function scrollTo(arrival: Arrival): void {
    const mounted = open.screen;
    if (!mounted) return;
    const { scroller, view } = mounted;
    const a = axis();
    if (arrival === 'top') a.setOffset(scroller, 0);
    else if (arrival === 'bottom') {
      layOutBefore(null);
      a.setOffset(scroller, a.range(scroller));
    } else if ('keep' in arrival) {
      layOutBefore(null);
      keepOnScreen(arrival);
    } else if ('fraction' in arrival) {
      layOutBefore(arrival.textOffset === undefined ? null : (textPointAt(view.content, arrival.textOffset)?.node ?? null));
      a.setOffset(scroller, arrival.fraction * a.range(scroller));
      if (arrival.textOffset !== undefined) scrollToText(arrival.textOffset, arrival.lineShift);
    } else {
      const target = view.content.querySelector(`#${CSS.escape(arrival.fragment)}`);
      // 'start' is the start of the block direction: the top, or the right edge in vertical text.
      if (target) scrollToStartOf(target);
      else a.setOffset(scroller, 0);
    }
  }

  /** Bring an element of the section to the start of the screen (scrollPageAlone), its text above laid out first. */
  function scrollToStartOf(element: Element): void {
    const mounted = open.screen;
    if (!element.scrollIntoView || !mounted) return;
    layOutBefore(element);
    scrollPageAlone(mounted.scroller, element);
  }

  /**
   * Scroll so that the pressed button is where it was on screen. The row it is in comes at the same
   * place in every section (the top row above the text, the bottom row at the end or at the screen's
   * bottom edge, see book-theme.css), so this is the start or the end of the section when the button
   * was pressed there. A button's line falls by as much as the offset grows (see linePosition).
   */
  function keepOnScreen({ keep, line }: { keep: HTMLElement; line: number }): void {
    const mounted = open.screen;
    if (!mounted) return;
    const { scroller } = mounted;
    const a = axis();
    a.setOffset(scroller, 0);
    const lineNow = linePosition(keep.getBoundingClientRect(), open.vertical.value).line;
    a.setOffset(scroller, Math.min(a.range(scroller), Math.max(0, lineNow - line)));
  }

  /**
   * Bring the line of the character at `offset` to the start of the page (its top, or its right edge in vertical text),
   * or `lineShift` of its lines after it (before it, when negative). Does nothing when that text is not laid out.
   */
  function scrollToText(offset: number, lineShift = 0): void {
    const mounted = open.screen;
    if (!mounted) return;
    const { scroller, view } = mounted;
    const point = textPointAt(view.content, offset);
    layOutBefore(point?.node ?? null);
    const box = textBoxAt(view.content, offset);
    if (!box) return;
    const screen = scroller.getBoundingClientRect();
    const a = axis();
    const shift = lineShift === 0 ? 0 : lineShift * lineHeightAt(point?.node ?? null, box, open.vertical.value);
    a.setOffset(scroller, a.offset(scroller) + (open.vertical.value ? screen.right - box.right : box.top - screen.top) - shift);
  }

  return { layOutBefore, scrollTo, scrollToStartOf, keepOnScreen, scrollToText };
}
