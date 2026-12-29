/** How the reader's own word panel moves when something on it is put down, added or taken back: nothing jumps. */
import { beginChangingPanel } from '../../../own-word-panel';
import { reducedMotion } from '../../popup-place';
import type { PartId } from '../../../../word-panel/parts';
import { boxOf, elementsOf, partsDrawn } from './on-panel';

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
  parts: Map<PartId, DOMRect>;
  /** What was let go, and where it was held. */
  fallen: { id: PartId; from: DOMRect } | null;
}

/** From the top down: buttons over the levels, the levels with the arrows, the settings and the bar. */
const LAYERS = ['.hl-popup-controls.own-panel-rows', '.word-panel-controls-low', '.part-settings:not(.own-leaves *)', '.edit-panel-bar:not(.own-leaves *)'];

let before: Standing | null = null;

/** Called just before the panel is changed: where everything stands, for `glide` once it is drawn anew. */
export function noteStanding(fallen: Standing['fallen'] = null): void {
  const popup = document.querySelector<HTMLElement>('.hl-popup');
  if (!popup) return;
  finishMoves(popup);
  const noted = { popup, box: popup.getBoundingClientRect(), layers: layersOf(popup), parts: new Map(partsDrawn().map(({ id, elements }) => [id, boxOf(elements)])), fallen };
  before = noted;
  // Where nothing was drawn anew, the next change is not one from here.
  requestAnimationFrame(() => requestAnimationFrame(() => void (before === noted && (before = null))));
}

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
 * Everything goes from where it stood to where it stands now. The panel moves as one piece with its upper edge, and only what
 * does not keep its distance to that edge moves by itself: the levels when there is more or less over them, and a part that
 * has changed place.
 */
export function glide(): void {
  const was = before;
  before = null;
  if (!was?.popup.isConnected) return;
  const { fallen, popup } = was;
  if (!reducedMotion()) {
    const parts = partsDrawn();
    const places = new Map(parts.map(({ id, elements }) => [id, boxOf(elements)]));
    const layers = layersOf(popup);
    const risen = was.box.top - popup.getBoundingClientRect().top;
    // All is measured before anything is set going, since a box is measured where it is drawn.
    if (Math.abs(risen) > 1) popup.animate([{ transform: `translateY(${risen}px)` }, { transform: 'none' }], GLIDES);
    const withLayer = glideLayers(popup, was, layers, risen);
    for (const { id, elements } of parts) {
      const from = was.parts.get(id);
      if (!from || id === fallen?.id) continue;
      const to = places.get(id)!;
      const layer = [...withLayer].find(([element]) => element.contains(elements[0]!))?.[1] ?? 0;
      slide(elements, from.left - to.left, from.top - to.top - risen - layer);
    }
  }
  if (fallen) fall(elementsOf(fallen.id), fallen.from);
}

function slide(elements: readonly HTMLElement[], x: number, y: number): void {
  if (Math.abs(x) + Math.abs(y) <= 1) return;
  for (const one of elements) one.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], GLIDES);
}

/** Returns how far each layer begins from its place, besides what the whole panel moves. On a phone what is new comes up from the edge under it, and what is closed goes down there. */
function glideLayers(popup: HTMLElement, was: Standing, now: Standing['layers'], risen: number): Map<HTMLElement, number> {
  const moves = new Map<HTMLElement, number>();
  const isSheet = popup.classList.contains('hl-popup-sheet');
  for (const [name, { element, box }] of now) {
    const from = was.layers.get(name)?.box.top ?? (isSheet && name !== LAYERS[0] ? box.bottom : box.top + risen);
    const by = from - box.top - risen;
    moves.set(element, by);
    slide([element], 0, by);
  }
  const closed = isSheet ? LAYERS.slice(2).filter((name) => was.layers.has(name) && !now.has(name)).map((name) => was.layers.get(name)!) : [];
  if (closed.length > 0) goDown(popup, closed, risen);
  return moves;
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
  popup.append(leaves);
  const move = leaves.animate([{ transform: 'none' }, { transform: `translateY(${height + risen}px)` }], GLIDES);
  move.onfinish = move.oncancel = () => leaves.remove();
}

/** It falls into its place from where it was held, gives a little, and is lit up for a moment. */
function fall(elements: readonly HTMLElement[], from: DOMRect): void {
  if (elements.length === 0) return;
  const to = boxOf(elements);
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  for (const one of elements) {
    if (!reducedMotion()) one.animate([{ transform: `translate(${x}px, ${y}px) scale(1.08)`, offset: 0, easing: 'cubic-bezier(.3, 0, .3, 1)' }, { transform: 'scale(.95)', offset: 0.7, easing: 'ease-out' }, { transform: 'none', offset: 1 }], { id: OURS, duration: FALLS_MS });
    one.animate([{ backgroundColor: 'var(--fill-strong)' }, {}], { id: OURS, duration: LIT_MS, easing: 'ease-in' });
  }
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

function stop(popup: HTMLElement, isOne: (id: string) => boolean): void {
  for (const one of popup.getAnimations({ subtree: true })) if (isOne(one.id)) one.cancel();
}

/** Nothing is tilted once a hand is on the panel, so what is pressed is where it is seen. */
export const stopJiggle = (popup: HTMLElement): void => stop(popup, (id) => id === JIGGLES);

/** Everything to where it is going, before the panel is measured. */
export const finishMoves = (popup: HTMLElement): void => stop(popup, (id) => id.startsWith(OURS));
