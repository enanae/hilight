/**
 * Picking up what is on the reader's own word panel, dragging it and putting it down (Ane, 28 Dec 2026: "the holding on
 * the panel works well on phone. let's use it").
 *
 * While reading, a finger has to rest on a thing before it comes loose, because a finger that moves scrolls or pulls the
 * panel down (Ane, 28 Dec: "i keep accidentally dragging things when i want to scroll"). A mouse drags at once: "again,
 * dragging is so hard on laptop. too long holding time". So does a finger while the panel is edited, except that up and
 * down on what there is to read always scrolls, also when all of it is in sight. Where things can be put down is decided
 * in word-panel/places.ts.
 */
import { useEffect, useRef } from 'preact/hooks';
import { changeFor } from '../../../../word-panel/both-kinds';
import { areaOf, lookIn, type AreaName, type Panel } from '../../../../word-panel/panel';
import { firstLook } from '../../../../word-panel/moves';
import type { Kind, Look, PartId } from '../../../../word-panel/parts';
import { meantBy, stripsFor, type Box, type Finger, type Meant, type Place, type Strip } from '../../../../word-panel/places';
import { canVibrate, vibrate, type Pattern } from '../../../../sound/vibration';
import { beginChangingPanel, changePanel, isChangingPanel, panelToDraw } from '../../../own-word-panel';
import { boxOf, drawingOf, elementsOf, partAt, partsDrawn, scrollingPart } from './on-panel';
import { choosePart, chosenPart } from './open-in-editor';
import { dragged, isGrasped, type Dragged } from './dragged';
import { beginEditing, finishMoves, glide, noteStanding, shake, stopJiggle } from './moves-on-screen';

/** ms. How long a finger rests on a thing before it comes loose; longer on what is pressed for every word, where a slow press must stay a press, and shorter where a press does nothing but choose. */
const HOLD = { usual: 500, often: 1000, edited: 300 };
const OFTEN: ReadonlySet<PartId> = new Set<PartId>(['levels', 'previous', 'next']);
/** px that the hand moves before a thing comes loose. */
const LIFTS = { rested: 6, mouse: 6, mouseOften: 16, finger: 9 };
/** px. A finger that has moved this far has not rested, and scrolls. */
const SCROLLS = 8;
/** ms after a scroll in which a resting finger only stops it. */
const AFTER_SCROLL = 600;
/** px from the edge of the part that scrolls, where holding something scrolls it, and the most it scrolls in a frame. */
const EDGE = { px: 36, most: 8, from: 12 };
/** px above the panel, where something from the list is over the panel already. */
const REACH = 12;

const FELT: Record<'loose' | 'place' | 'drop' | 'noRoom', Pattern> = { loose: [14], place: [5], drop: [9], noRoom: [12, 40, 12, 40, 12] };
const feel = (moment: keyof typeof FELT) => void (canVibrate() && vibrate(FELT[moment]));

export interface OnScreen {
  language: string;
  kind: Kind;
  /** The panel as it is arranged for this kind and fits the screen, before what has nothing to say here is left out. */
  panel: Panel;
  /** px, without the space along its edges. */
  width: number;
}

interface Press {
  id: PartId | null;
  area: AreaName;
  start: Finger;
  isMouse: boolean;
  /** It is text, where a finger that moves up or down scrolls. */
  canScroll: boolean;
  /** The finger has rested on it. */
  isLoose: boolean;
  rests: ReturnType<typeof setTimeout> | undefined;
  /** What the finger went down on. A phone goes on sending its moves there. */
  target: HTMLElement;
}

interface Drag {
  strips: readonly Strip[];
  /** How far the scrolling part was scrolled when the drawing was made. */
  scrolledTo: number;
  startY: number;
  fromList: boolean;
  frame: number;
}

export interface Dragging {
  /** Press something in the list of what can be added, which can then be dragged down to the panel. */
  pressInList(id: PartId, event: PointerEvent): void;
}

/** `popup`: the element that holds the whole panel. */
export function useDragging(popup: () => HTMLElement | null, onScreen: OnScreen): Dragging {
  const latest = useRef(onScreen);
  latest.current = onScreen;
  const hands = useRef<Hands | null>(null);
  hands.current ??= new Hands(popup, () => latest.current);
  useEffect(() => hands.current!.watch(), []);
  return { pressInList: (id, event) => hands.current!.pressInList(id, event) };
}

class Hands {
  private press: Press | null = null;
  private drag: Drag | null = null;
  private scrolledAt = -Infinity;
  /** The click that comes after a hold or a drag is not a press of the button under it. */
  private swallowsClick = false;

  constructor(
    private readonly popup: () => HTMLElement | null,
    private readonly now: () => OnScreen,
  ) {}

  /** Listens to the panel until the returned function is called. */
  watch(): () => void {
    const panel = this.popup();
    if (!panel) return () => {};
    const stop = new AbortController();
    const { signal } = stop;
    panel.addEventListener('pointerdown', (event) => this.down(event), { signal });
    panel.addEventListener('click', (event) => this.click(event), { signal, capture: true });
    panel.addEventListener('scroll', () => (this.scrolledAt = performance.now()), { signal, capture: true });
    panel.addEventListener('touchmove', this.keepFromScrolling, { signal, passive: false });
    panel.addEventListener('contextmenu', (event) => !isField(event.target) && event.preventDefault(), { signal });
    panel.addEventListener('dragstart', (event) => event.preventDefault(), { signal });
    window.addEventListener('pointermove', (event) => event.isPrimary && this.move(event), { signal });
    window.addEventListener('pointerup', (event) => event.isPrimary && this.up(event, false), { signal });
    window.addEventListener('pointercancel', (event) => event.isPrimary && this.up(event, true), { signal });
    return () => {
      stop.abort();
      this.letGo();
    };
  }

  private down(event: PointerEvent): void {
    // A finger can come down on the lines of an icon, which are no HTML elements.
    const target = (event.target as Element).closest<HTMLElement>(':not(svg, svg *)');
    this.swallowsClick = false;
    if (!event.isPrimary || event.button !== 0 || !target || isField(target) || target.closest('.edit-panel-foot')) return;
    stopJiggle(this.popup()!);
    const part = partAt(target);
    this.begin(event, target, { id: part && part.id !== 'word' ? part.id : null, area: part?.area ?? 'panel', canScroll: target.closest('.own-panel-info') !== null || isTextOnLine(target) });
    if (performance.now() - this.scrolledAt >= AFTER_SCROLL) this.waitForRest(isChangingPanel() ? HOLD.edited : part && OFTEN.has(part.id) ? HOLD.often : HOLD.usual);
  }

  pressInList(id: PartId, event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) return;
    this.begin(event, event.currentTarget as HTMLElement, { id, area: 'panel', canScroll: true });
    this.waitForRest(HOLD.usual);
  }

  private begin(event: PointerEvent, target: HTMLElement, what: Pick<Press, 'id' | 'area' | 'canScroll'>): void {
    this.letGo();
    this.press = { ...what, target, start: { x: event.clientX, y: event.clientY }, isMouse: event.pointerType === 'mouse', isLoose: false, rests: undefined };
    // From the start, or a phone may already have decided that the finger scrolls.
    target.addEventListener('touchmove', this.keepFromScrolling, { passive: false });
  }

  private waitForRest(ms: number): void {
    const press = this.press!;
    press.rests = setTimeout(() => {
      press.isLoose = isGrasped.value = true;
      this.swallowsClick = true;
      this.markLoose(true);
      feel('loose');
    }, ms);
  }

  private readonly keepFromScrolling = (event: TouchEvent): void => {
    if (event.cancelable && (this.drag || this.press?.isLoose)) event.preventDefault();
  };

  private markLoose(isLoose: boolean): void {
    const { press } = this;
    if (!press) return;
    const things = press.id && this.isInList(press) ? [press.target] : elementsOf(press.id ?? 'word');
    for (const one of things) one.classList.toggle('own-loose', isLoose);
  }

  private isInList = ({ target }: Press): boolean => target.closest('.edit-panel-choices') !== null;

  private move(event: PointerEvent): void {
    const { press } = this;
    if (!press) return;
    const finger = { x: event.clientX, y: event.clientY };
    if (this.drag) return this.moveTo(finger);
    const x = Math.abs(finger.x - press.start.x);
    const y = Math.abs(finger.y - press.start.y);
    const moved = Math.hypot(x, y);
    const comesAtOnce = press.isMouse || (isChangingPanel() && (!press.canScroll || x > y));
    const lifts = press.isLoose ? LIFTS.rested : !press.isMouse ? LIFTS.finger : press.id && OFTEN.has(press.id) && !isChangingPanel() ? LIFTS.mouseOften : LIFTS.mouse;
    if (press.id && (press.isLoose || comesAtOnce)) {
      if (moved > lifts) this.lift(press, press.id, finger);
    } else if (moved > SCROLLS && !press.isLoose) this.letGo();
  }

  private lift(press: Press, id: PartId, finger: Finger): void {
    clearTimeout(press.rests);
    this.markLoose(false);
    const popup = this.popup()!;
    const { panel, width } = this.now();
    const fromList = this.isInList(press);
    const look: Look = fromList ? firstLook(id) : lookIn(areaOf(panel, press.area), id)!;
    if (!press.isLoose) feel('loose');
    getSelection()?.removeAllRanges();
    isGrasped.value = true;
    this.swallowsClick = true;
    finishMoves(popup);
    const elements = fromList ? [] : elementsOf(id);
    const box = boxOf(elements.length > 0 ? elements : [press.target]);
    const strips = stripsFor({ id, look, panel, width }, drawingOf(popup, panel));
    this.drag = { strips, scrolledTo: scrollingPart(popup)?.scrollTop ?? 0, startY: press.start.y, fromList, frame: 0 };
    dragged.value = {
      id,
      look,
      picture: fromList ? pictureOf([press.target], press.target.closest('.edit-panel-choices')!) : pictureOf(elements, popup),
      width: box.width,
      height: box.height,
      grip: fromList ? { x: box.width / 2, y: box.height / 2 } : { x: press.start.x - box.left, y: press.start.y - box.top },
      finger,
      byMouse: press.isMouse,
      full: [],
      meant: NOWHERE,
      line: null,
    };
    for (const one of elements) one.classList.add('own-gone');
    this.moveTo(finger);
    this.scrollAtEdges();
  }

  /** While it is held near the edge of the part that scrolls, that part scrolls. */
  private readonly scrollAtEdges = (): void => {
    const { drag } = this;
    const held = dragged.value;
    if (!drag || !held) return;
    const box = scrollingPart(this.popup()!);
    const edges = box?.getBoundingClientRect();
    const { y } = held.finger;
    if (box && edges && y > edges.top && y < edges.bottom) {
      const was = box.scrollTop;
      const up = edges.top + EDGE.px - y;
      const down = y - edges.bottom + EDGE.px;
      if (up > 0 && y < drag.startY - EDGE.from) box.scrollTop -= Math.ceil((up / EDGE.px) * EDGE.most);
      else if (down > 0 && y > drag.startY + EDGE.from) box.scrollTop += Math.ceil((down / EDGE.px) * EDGE.most);
      if (box.scrollTop !== was) this.moveTo(held.finger);
    }
    drag.frame = requestAnimationFrame(this.scrollAtEdges);
  };

  private moveTo(finger: Finger): void {
    const { strips, scrolledTo, fromList } = this.drag!;
    const popup = this.popup()!;
    const held = dragged.value!;
    const isAway = fromList && finger.y < popup.getBoundingClientRect().top - REACH;
    const now = nowAt(scrollingPart(popup), scrolledTo);
    const sees = seenIn(popup);
    const inReach = strips.filter(({ box }) => sees(now(box)));
    const meant: Meant = isAway ? NOWHERE : meantBy(inReach, finger, held.meant, now);
    if (meant.place !== held.meant.place || meant.strip !== held.meant.strip) this.show(meant, held.meant);
    const full = strips.filter(({ places }) => places.length === 0).map(({ box }) => now(box));
    const line = meant.place && !meant.place.isHome ? now(meant.place.box) : null;
    dragged.value = { ...held, finger, meant, line, full: full.filter(isInSight(popup)) };
  }

  /** What stands on both sides of the place gives way a little; where there is no room, the line shakes. */
  private show({ strip, place }: Meant, before: Meant): void {
    makeWay(this.popup()!, place && !place.isHome ? place : null);
    if (place) return feel('place');
    if (!strip || strip === before.strip) return;
    feel('noRoom');
    shake(partsDrawn().filter(({ elements }) => isLevelWith(strip.box, boxOf(elements))).flatMap(({ elements }) => elements));
  }

  private up(event: PointerEvent, isCancelled: boolean): void {
    const { press } = this;
    const held = dragged.value;
    if (this.drag && held) return this.putDown(held, isCancelled ? null : held.meant.place);
    this.letGo();
    if (!press || isCancelled || !press.isLoose || isChangingPanel() || this.isInList(press)) return;
    event.preventDefault();
    beginEditing();
  }

  private putDown({ id, finger, grip, width, height }: Dragged, place: Place | null): void {
    const popup = this.popup()!;
    const { language, kind } = this.now();
    const from = new DOMRect(finger.x - grip.x, finger.y - grip.y, width, height);
    makeWay(popup, null);
    noteStanding({ id, from });
    this.letGo();
    feel('drop');
    if (!place || place.isHome) return glide();
    // Something was moved, so the reader sees what else can be done, and how to take it back.
    beginChangingPanel();
    changePanel(language, changeFor(panelToDraw(language)!, kind, () => place.panel));
    if (chosenPart()) choosePart(id);
  }

  private click(event: MouseEvent): void {
    // A key has no place on the screen, and is never the end of a drag.
    const endsHold = this.swallowsClick && event.detail > 0;
    this.swallowsClick = false;
    const target = event.target as Element;
    if (!endsHold && (!isChangingPanel() || target.closest('.edit-panel-foot, .own-panel-below'))) return;
    event.preventDefault();
    event.stopPropagation();
    if (endsHold) return;
    // While the panel is edited, a press on a part opens its settings, and another press on it or one beside all parts closes them.
    const id = partAt(target)?.id ?? null;
    const next = id === 'word' || id === chosenPart() ? null : id;
    if (next === chosenPart()) return;
    noteStanding();
    choosePart(next);
  }

  private letGo(): void {
    if (this.press) {
      clearTimeout(this.press.rests);
      this.markLoose(false);
      this.press.target.removeEventListener('touchmove', this.keepFromScrolling);
    }
    if (this.drag) {
      cancelAnimationFrame(this.drag.frame);
      for (const { elements } of partsDrawn()) for (const one of elements) one.classList.remove('own-gone');
      dragged.value = null;
    }
    this.press = this.drag = null;
    isGrasped.value = false;
  }
}

/** A definition under the word looks like what scrolls below it, so a finger that swipes over it does not lift it either. */
const isTextOnLine = (target: HTMLElement): boolean => target.closest('.word-panel-low-line') !== null && target.closest('button') === null;

const NOWHERE: Meant = { strip: null, place: null };

/** Where a box of the drawing is now that the part it is in may have been scrolled. */
function nowAt(scrolling: HTMLElement | null, scrolledTo: number): (box: Box) => Box {
  const by = scrolledTo - (scrolling?.scrollTop ?? 0);
  return (box) => (box.scrolls ? { ...box, top: box.top + by, bottom: box.bottom + by } : box);
}

function isInSight(popup: HTMLElement): (box: Box) => boolean {
  const seen = scrollingPart(popup)?.getBoundingClientRect();
  return ({ top, bottom, scrolls }) => !scrolls || !seen || (top >= seen.top - 1 && bottom <= seen.bottom + 1);
}

/** Whether the middle of a line or gap is in sight: nothing is put down behind what does not scroll. */
function seenIn(popup: HTMLElement): (box: Box) => boolean {
  const seen = scrollingPart(popup)?.getBoundingClientRect();
  return ({ top, bottom, scrolls }) => !scrolls || !seen || ((top + bottom) / 2 > seen.top - SCROLLS && (top + bottom) / 2 < seen.bottom + SCROLLS);
}

const isField = (target: EventTarget | null): boolean => target instanceof Element && target.closest('input, textarea, select') !== null;

const isLevelWith = ({ top, bottom }: Box, box: DOMRect): boolean => {
  const middle = (box.top + box.bottom) / 2;
  return middle > top && middle < bottom;
};

const GIVES_WAY = ['own-to-start', 'own-to-end', 'own-up', 'own-down'];

/** What stands on both sides of the place moves a few px away from it. */
function makeWay(popup: HTMLElement, place: Place | null): void {
  for (const one of popup.querySelectorAll(GIVES_WAY.map((name) => `.${name}`).join())) one.classList.remove(...GIVES_WAY);
  if (!place) return;
  if (place.kind === 'beside') {
    const [before, after] = place.mates;
    if (before) for (const one of elementsOf(before)) one.classList.add('own-to-start');
    if (after) for (const one of elementsOf(after)) one.classList.add('own-to-end');
    return;
  }
  const y = (place.box.top + place.box.bottom) / 2;
  const rows = [...popup.querySelectorAll<HTMLElement>('.own-panel-row, .own-panel-info .own-panel-part')].map((element) => ({ element, box: element.getBoundingClientRect() }));
  rows.filter(({ box }) => box.bottom <= y + LIFTS.finger).at(-1)?.element.classList.add('own-up');
  rows.find(({ box }) => box.top >= y - LIFTS.finger)?.element.classList.add('own-down');
}

/** A copy inside copies of what is around it, which give it its look (own-copied). */
function pictureOf(elements: readonly HTMLElement[], popup: HTMLElement): HTMLElement {
  let inside = elements.map((one) => one.cloneNode(true) as HTMLElement);
  for (let around = elements[0]!.parentElement!; ; around = around.parentElement!) {
    const copy = around.cloneNode(false) as HTMLElement;
    copy.classList.add('own-copied');
    copy.removeAttribute('id');
    copy.append(...inside);
    if (around === popup) return withoutIds(copy);
    inside = [copy];
  }
}

function withoutIds(picture: HTMLElement): HTMLElement {
  for (const one of picture.querySelectorAll('[id]')) one.removeAttribute('id');
  return picture;
}
