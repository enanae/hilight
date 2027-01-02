/**
 * Where each part of the reader's own word panel is drawn, and the drawing that word-panel/places.ts asks where something
 * can be put down.
 */
import { topAtRest } from '../../../../glide';
import type { DrawnArea, DrawnPanel, DrawnPart, DrawnRow } from '../../../../word-panel/places';
import { areaOf, type AreaName, type Panel } from '../../../../word-panel/panel';
import type { PartId } from '../../../../word-panel/parts';
import { chosenPart } from './open-in-editor';

/** px along each side of the panel: --panel-gutter. */
export const GUTTER = 16;

export interface DrawnOnPanel {
  id: PartId;
  area: AreaName;
  elements: HTMLElement[];
}

/** For the element that a part is drawn in. The one whose settings are open has an outline. */
export const drawnAs = (id: PartId, area: AreaName) => ({ 'data-panel-part': id, 'data-panel-area': area, 'data-panel-chosen': chosenPart() === id || undefined });

/**
 * On the word's line a part can be several elements (a definition, and Try again after it), so they stand in a frame that
 * is no box itself.
 */
export const ON_LINE = 'own-line-part';

/** Every part that can be seen, with its elements. */
export function partsDrawn(): DrawnOnPanel[] {
  return [...document.querySelectorAll<HTMLElement>('.hl-popup [data-panel-part]')].flatMap((frame) => {
    const { panelPart, panelArea } = frame.dataset;
    const elements = (frame.classList.contains(ON_LINE) ? ([...frame.children] as HTMLElement[]) : [frame]).filter((one) => one.getClientRects().length > 0);
    return elements.length > 0 ? [{ id: panelPart as PartId, area: panelArea as AreaName, elements }] : [];
  });
}

export const elementsOf = (id: PartId): HTMLElement[] => partsDrawn().find((one) => one.id === id)?.elements ?? [];

export const partAt = (target: Node): DrawnOnPanel | null => partsDrawn().find(({ elements }) => elements.some((one) => one.contains(target))) ?? null;

export function boxOf(elements: readonly HTMLElement[]): DOMRect {
  const boxes = elements.map((one) => one.getBoundingClientRect());
  const left = Math.min(...boxes.map((one) => one.left));
  const top = Math.min(...boxes.map((one) => one.top));
  return new DOMRect(left, top, Math.max(...boxes.map((one) => one.right)) - left, Math.max(...boxes.map((one) => one.bottom)) - top);
}

/** The part of the panel that scrolls, where there is one. */
export const scrollingPart = (popup: HTMLElement): HTMLElement | null => popup.querySelector('.own-panel-info');

/** Scrolls what is read until this is in sight, and no further than it goes once the panel is at rest. What stands elsewhere always is in sight. */
export function bringIntoSight(popup: HTMLElement, element: Element): void {
  const scrolls = scrollingPart(popup);
  if (!scrolls?.contains(element)) return;
  const [{ top }, part] = [scrolls.getBoundingClientRect(), element.getBoundingClientRect()];
  const bottom = top + heightAtRest(scrolls);
  const isLong = part.height > bottom - top - FADED - COVERED;
  if (part.top < top + FADED || (isLong && part.bottom > bottom)) scrolls.scrollTop += Math.min(part.top - top - FADED, below(scrolls));
  else if (part.bottom > bottom - COVERED) scrolls.scrollTop += Math.min(part.bottom - bottom + COVERED, below(scrolls));
}

/** px. Where something is scrolled away above, the first line in sight is pale. */
const FADED = 24;
/** px. The button that says there is more to read covers this much at the foot of what scrolls. */
const COVERED = 60;

/** Where everything is now, in the order it is arranged. */
export function drawingOf(popup: HTMLElement, panel: Panel): DrawnPanel {
  const parts = partsDrawn();
  const more = popup.querySelector<HTMLElement>('.own-panel-more');
  const itself = popup.getBoundingClientRect();
  const foot = popup.querySelector('.word-panel-controls-low')?.getBoundingClientRect().bottom ?? itself.bottom;
  const area = (name: AreaName, box: DrawnArea['box']): DrawnArea => {
    const { line, shown, rows } = areaOf(panel, name);
    const here = new Map(parts.filter((one) => one.area === name).map((one) => [one.id, one.elements]));
    const scrolls = (elements: readonly HTMLElement[]) => elements[0]!.closest('.own-panel-info') !== null;
    const draw = (id: PartId): DrawnPart[] => {
      const elements = here.get(id);
      return elements ? [{ id, box: { ...edges(boxOf(elements)), scrolls: scrolls(elements) } }] : [];
    };
    const drawRow = (ids: readonly PartId[]): DrawnRow[] => {
      const inRow = ids.flatMap(draw);
      const first = inRow[0] && here.get(inRow[0].id)![0]!;
      return first ? [{ box: { ...edges((first.closest('.own-panel-row') ?? first).getBoundingClientRect()), scrolls: scrolls([first]) }, parts: inRow }] : [];
    };
    const wordsLine = name === 'panel' ? popup.querySelector('.word-panel-low-line') : null;
    return {
      box,
      line: wordsLine && here.has('word') ? { box: edges(wordsLine.getBoundingClientRect()), parts: line.flatMap(({ id }) => draw(id)) } : null,
      shown: shown.flatMap(draw),
      rows: rows.flatMap((row) => drawRow(row.map(({ id }) => id))),
    };
  };
  return { panel: area('panel', { ...edges(itself), bottom: foot }), more: more && area('more', { ...edges(more.getBoundingClientRect()), scrolls: true }) };
}

const edges = ({ left, right, top, bottom }: DOMRect): { left: number; right: number; top: number; bottom: number } => ({ left, right, top, bottom });

/** px. The least space there is under the last text or button. Where no more than this is under the edge, all can be read. */
const SPACE_AT_END = 6;
/** px. With less room than this the button would cover most of what there is to read, so the last line only fades out there. */
const LEAST_WITH_BUTTON = 96;

/** px. How high it is once it is at rest: its own height is on its way while the levels are (moves-on-screen.ts), and its frame is not. */
export const heightAtRest = (scrolling: HTMLElement): number => scrolling.parentElement!.offsetHeight - 2 * parseFloat(getComputedStyle(scrolling).marginTop);

/** px. How much there is under the lower edge once it is at rest. Its scrollHeight also counts how far something put down in it has left to fall. */
export function below(scrolling: HTMLElement): number {
  const { paddingTop, paddingBottom } = getComputedStyle(scrolling);
  const height = scrolling.firstElementChild!.getBoundingClientRect().height + parseFloat(paddingTop) + parseFloat(paddingBottom);
  return Math.max(0, height - heightAtRest(scrolling) - topAtRest(scrolling));
}

/** Shows at the edges of the part that scrolls whether there is more above and below (ScrollsInPanel.tsx). */
export function showWhatIsHidden(scrolling: HTMLElement): void {
  const isAll = below(scrolling) <= SPACE_AT_END;
  const frame = scrolling.parentElement!;
  frame.dataset.below = isAll ? 'nothing' : heightAtRest(scrolling) >= LEAST_WITH_BUTTON ? 'button' : 'fades';
  showWhatIsAbove(scrolling, frame);
}

/** Marks `frame` while something in it is scrolled away above. The fade is no higher than what is scrolled away, so a little of that does not make a whole line pale. */
export function showWhatIsAbove(scrolling: HTMLElement, frame: HTMLElement): void {
  frame.toggleAttribute('data-more-above', scrolling.scrollTop > 1);
  frame.style.setProperty('--scrolled-away', `${scrolling.scrollTop}px`);
}
