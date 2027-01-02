/**
 * How the reader's own word panel moves when something on it is put down, added or taken back: nothing jumps. While it is
 * read too, what is read ends at the levels all the way (`endAtTheLevels`, which use-top-edge.ts calls at Next word).
 */
import { beginChangingPanel } from '../../../own-word-panel';
import { endGlide } from '../../../../glide';
import { beginTogether, lowered } from '../../../on-its-way';
import { reducedMotion } from '../../popup-place';
import type { PartId } from '../../../../word-panel/parts';
import { below, boxOf, elementsOf, GUTTER, partsDrawn, bringIntoSight, heightAtRest, scrollingPart, showWhatIsHidden } from './on-panel';

/** Names what this file sets going, so that it stops nothing else. */
const OURS = 'own-panel-moves';
const GLIDES = { id: OURS, duration: 220, easing: 'cubic-bezier(.3, 0, .2, 1)' };
const FALLS_MS = 280;
const LIT_MS = 900;
const JIGGLE = { px: 2, mostDegrees: 2.5, delay: 250, lasts: 900, swings: 4 };
const JIGGLES = `${OURS}-jiggle`;

interface Layer {
  element: HTMLElement;
  box: DOMRect;
}

interface Standing {
  popup: HTMLElement;
  box: DOMRect;
  /** What the panel is built of, from the levels down to the bar at its foot. */
  layers: Map<string, Layer>;
  /** A list was open over the story. */
  hasList: boolean;
  /** What was let go, and where it was held. */
  fallen: { id: PartId; from: DOMRect } | null;
  /** What has to be in sight afterwards. */
  shows: (() => Element | null | undefined) | null;
}

/** From the top down: buttons over the levels, the levels with the arrows, the settings and the bar. */
const LAYERS = ['.hl-popup-controls.own-panel-rows', '.word-panel-controls-low', '.part-settings:not(.own-leaves *)', '.edit-panel-bar:not(.own-leaves *)'];

let before: Standing | null = null;

/** Called just before the panel is changed: where everything stands, for `glide` once it is drawn anew. */
export function noteStanding(fallen: Standing['fallen'] = null, shows: Standing['shows'] = fallen && (() => elementsOf(fallen.id)[0])): void {
  const popup = document.querySelector<HTMLElement>('.hl-popup');
  if (!popup) return;
  finishMoves(popup);
  const noted = { popup, box: popup.getBoundingClientRect(), layers: layersOf(popup), hasList: openList() !== null, fallen, shows };
  before = noted;
  // Where nothing was drawn anew, the next change is not one from here.
  requestAnimationFrame(() => requestAnimationFrame(() => void (before === noted && (before = null))));
}

const openList = (): HTMLElement | null => document.querySelector('.edit-panel-choices-above');

/** Everything goes to its place while the panel is edited, from where it stood while reading. */
export function beginEditing(): void {
  noteStanding();
  beginChangingPanel();
}

const layersOf = (popup: HTMLElement): Standing['layers'] =>
  new Map(
    LAYERS.flatMap((name) => {
      const element = popup.querySelector<HTMLElement>(name);
      return element ? [[name, { element, box: element.getBoundingClientRect() }]] : [];
    }),
  );

/**
 * The panel goes to its new height as one piece with its upper edge, and the levels and what is under them stay or go with
 * what is closed there. What was let go falls into its place. Everything else is drawn in its place at once: each part went
 * there by itself, and their texts lay over each other on the way (30 Dec 2026).
 */
export function glide(): void {
  if (!before) return;
  // One change can draw several components anew, each by itself: when all are drawn, and before that is seen.
  queueMicrotask(moveToPlaces);
}

function moveToPlaces(): void {
  const was = before;
  before = null;
  if (!was?.popup.isConnected) return;
  const { fallen, popup, shows } = was;
  // What was opened may be on its way already (ScrollsInPanel.tsx), and a box is measured where it is drawn.
  finishMoves(popup);
  const shown = shows?.();
  if (shown) bringIntoSight(popup, shown);
  // As it will be when the panel has come to rest, from the first picture of its way there.
  const scrolling = scrollingPart(popup);
  if (scrolling) showWhatIsHidden(scrolling);
  setTimeout(lookAtTheFootAgain, GLIDES.duration);
  if (!reducedMotion()) {
    const layers = layersOf(popup);
    const risen = was.box.top - popup.getBoundingClientRect().top;
    // All is measured before anything is set going, since a box is measured where it is drawn.
    const ways = waysOf(popup, was, layers, risen);
    const toLevels = ways[0]![1];
    if (scrolling && Math.abs(toLevels) > 1) endAtTheLevels(scrolling, (element, drawn) => element.animate([drawn(toLevels), drawn(0)], GLIDES));
    slide(popup, risen);
    for (const [element, way] of ways) slide(element, way);
    closeLayers(popup, was, layers, risen);
  }
  if (fallen) fall(popup, elementsOf(fallen.id), fallen.from);
  // The list is over the page, not in the panel.
  const list = was.hasList || reducedMotion() ? undefined : comeDown(openList());
  beginTogether([...movesOf(popup, (id) => id === OURS), ...(list ? [list] : [])]);
}

/**
 * Safari looks for the colour that its bar gets when something fixed to the screen comes or goes, and that is before the
 * panel's foot is in its place (Page.cpp in WebKit). So something comes and goes once more afterwards.
 */
function lookAtTheFootAgain(): void {
  const nothing = document.body.appendChild(document.createElement('i'));
  nothing.style.position = 'fixed';
  requestAnimationFrame(() => nothing.remove());
}

function slide(element: HTMLElement, y: number): Animation | undefined {
  return Math.abs(y) > 1 ? element.animate([lowered(y), { transform: 'none' }], GLIDES) : undefined;
}

/** What is `drawn` for each place on the way to 0, where a place is how far below its own the levels still are, in px. */
type OnTheWay = (element: HTMLElement, drawn: (px: number) => Keyframe) => Animation;

/**
 * What is read ends at the levels under it all the way, also while they are not in their place yet, and the button that
 * says there is more stays at that edge.
 */
export function endAtTheLevels(scrolling: HTMLElement, go: OnTheWay): Animation[] {
  showWhatIsHidden(scrolling);
  // At the end of its text there is nothing under the edge to show. The space under it is as wide as above it, and that is not on its way.
  const [height, most] = [heightAtRest(scrolling), below(scrolling)];
  const margin = parseFloat(getComputedStyle(scrolling).marginTop);
  const text = go(scrolling, (px) => {
    const more = Math.max(-height, Math.min(px, most));
    return { height: `${height + more}px`, maxHeight: 'none', flexShrink: 0, marginBottom: `${margin - more}px` };
  });
  whileItMoves(scrolling.closest('.hl-popup-body')!, 'own-shows-more', text);
  return [text, go(scrolling.nextElementSibling as HTMLElement, lowered)];
}

const isSheet = (popup: HTMLElement): boolean => popup.classList.contains('hl-popup-sheet');

/** px. How far below its place on the panel each layer begins. On a phone what is new comes up from the edge under it. */
function waysOf(popup: HTMLElement, was: Standing, now: Standing['layers'], risen: number): [HTMLElement, number][] {
  return [...now].map(([name, { element, box }]) => {
    const from = was.layers.get(name)?.box.top ?? (isSheet(popup) && name !== LAYERS[0] ? box.bottom : box.top + risen);
    return [element, from - box.top - risen];
  });
}

/** On a phone what is closed goes down behind the edge under it. */
function closeLayers(popup: HTMLElement, was: Standing, now: Standing['layers'], risen: number): void {
  const closed = isSheet(popup) ? LAYERS.slice(2).filter((name) => was.layers.has(name) && !now.has(name)).map((name) => was.layers.get(name)!) : [];
  if (closed.length > 0) goDown(popup, closed, risen);
}

/** A list comes down from the edge of the screen as the panel under it makes room, and is never over it. */
function comeDown(list: HTMLElement | null): Animation | undefined {
  return list ? slide(list, -list.getBoundingClientRect().bottom) : undefined;
}

/** What was closed is drawn until it is out of sight, behind the bar or under the edge of the screen. */
function goDown(popup: HTMLElement, closed: readonly Layer[], risen: number): void {
  const { top } = closed[0]!.box;
  const height = closed.at(-1)!.box.bottom - top;
  const leaves = document.createElement('div');
  leaves.className = 'edit-panel-foot own-leaves';
  leaves.inert = true;
  // Where the panel is drawn now is where it begins, so what is closed begins where it stood.
  leaves.style.top = `${top - popup.getBoundingClientRect().top}px`;
  leaves.append(...closed.map(({ element }) => element));
  // Over the levels, which it covered until now, and under the bar that is left.
  popup.insertBefore(leaves, popup.querySelector(':scope > .edit-panel-foot'));
  const move = leaves.animate([{ transform: 'none' }, { transform: `translateY(${height + risen}px)` }], GLIDES);
  move.onfinish = move.oncancel = () => leaves.remove();
}

/** What falls hides what it passes over, and is lit up for a moment. */
const LIT = 'color-mix(in srgb, var(--panel-head), var(--text) 16%)';

/** It falls into its place from where it was held, and gives a little. */
function fall(popup: HTMLElement, elements: readonly HTMLElement[], from: DOMRect): void {
  if (elements.length === 0) return;
  const to = boxOf(elements);
  const panel = popup.getBoundingClientRect();
  // What is as wide as the panel only goes up or down.
  const x = Math.max(panel.left + GUTTER - to.left, Math.min(panel.right - GUTTER - to.right, from.left + from.width / 2 - to.left - to.width / 2));
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  for (const one of elements) {
    if (!reducedMotion()) whileItMoves(one, 'own-falls', one.animate([{ transform: `translate(${x}px, ${y}px)`, offset: 0, easing: 'cubic-bezier(.3, 0, .3, 1)' }, { transform: 'scale(.98)', offset: 0.7, easing: 'ease-out' }, { transform: 'none', offset: 1 }], { id: OURS, duration: FALLS_MS }));
    one.animate([{ backgroundColor: LIT }, { backgroundColor: LIT, offset: FALLS_MS / LIT_MS }, {}], { id: OURS, duration: LIT_MS });
  }
}

const newest = new WeakMap<Element, Animation>();

/** A browser tells that a move was cancelled in the next frame, when another one can be on its way. */
function whileItMoves(element: Element, name: 'own-falls' | 'own-shows-more', move: Animation): void {
  newest.set(element, move);
  element.classList.add(name);
  move.onfinish = move.oncancel = () => {
    if (newest.get(element) === move) element.classList.remove(name);
  };
}

/** Everything that can be moved is tilted a little from side to side, once (Ane, 29 Dec 2026: "a little jiggle like apple does with its apps when they are moveable"). A wide thing is tilted less, so that the ends of all of them move equally far. */
export function jiggle(): void {
  if (reducedMotion()) return;
  partsDrawn().filter(({ id }) => id !== 'word').forEach(({ elements }, index) => {
    const degrees = Math.min(JIGGLE.mostDegrees, (Math.atan((JIGGLE.px * 2) / boxOf(elements).width) * 180) / Math.PI) * (index % 2 ? 1 : -1);
    const steps = JIGGLE.swings * 2;
    const tilts = Array.from({ length: steps + 1 }, (_, step) => (step === 0 || step === steps ? 0 : degrees * (step % 2 ? 1 : -1) * (1 - step / steps / 2)));
    for (const one of elements) one.animate(tilts.map((tilt) => ({ transform: `rotate(${tilt}deg)`, easing: 'ease-in-out' })), { id: JIGGLES, duration: JIGGLE.lasts, delay: JIGGLE.delay + (index % 3) * 30 });
  });
}

const SHAKES = { id: OURS, duration: 360, easing: 'ease-in-out' };

/** There is no room here: what is held and what stands in the line both shake their heads. */
export function shake(elements: readonly HTMLElement[]): void {
  if (reducedMotion()) return;
  for (const one of elements) one.animate({ translate: ['0', '-6px', '5px', '-4px', '3px', '0'] }, SHAKES);
}

const movesOf = (popup: HTMLElement, isOne: (id: string) => boolean): Animation[] => popup.getAnimations({ subtree: true }).filter(({ id }) => isOne(id));

function stop(popup: HTMLElement, isOne: (id: string) => boolean): void {
  for (const one of movesOf(popup, isOne)) one.cancel();
}

/** Nothing is tilted once a hand is on the panel, so what is pressed is where it is seen. */
export const stopJiggle = (popup: HTMLElement): void => stop(popup, (id) => id === JIGGLES);

/** Everything to where it is going, before the panel is measured. */
export function finishMoves(popup: HTMLElement): void {
  stop(popup, (id) => id.startsWith(OURS));
  const scrolling = scrollingPart(popup);
  if (scrolling) endGlide(scrolling);
}
