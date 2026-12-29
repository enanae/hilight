/** How the reader's own word panel moves when something on it is put down, added or taken back: nothing jumps. */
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

interface Standing {
  popup: HTMLElement;
  box: DOMRect;
  /** The settings at the foot of the panel, where they are open. */
  settings: { element: HTMLElement; height: number } | null;
  parts: Map<PartId, DOMRect>;
  /** What was let go, and where it was held. */
  fallen: { id: PartId; from: DOMRect } | null;
}

let before: Standing | null = null;

/** Called just before the panel is changed: where everything stands, for `glide` once it is drawn anew. */
export function noteStanding(popup: HTMLElement, fallen: Standing['fallen'] = null): void {
  before = { popup, box: popup.getBoundingClientRect(), settings: settingsIn(popup), parts: new Map(partsDrawn().map(({ id, elements }) => [id, boxOf(elements)])), fallen };
}

/** Everything goes from where it stood to where it stands now, and the panel gets higher or lower with it. */
export function glide(): void {
  const was = before;
  before = null;
  if (!was?.popup.isConnected) return;
  const { fallen, popup } = was;
  if (!reducedMotion()) {
    const risen = rise(popup, was.settings);
    for (const { id, elements } of partsDrawn()) {
      const from = was.parts.get(id);
      if (!from || id === fallen?.id) continue;
      const to = boxOf(elements);
      slide(elements, from.left - to.left, from.top - to.top - risen);
    }
    growFrom(popup, was.box, risen);
  }
  if (fallen) fall(elementsOf(fallen.id), fallen.from);
}

function slide(elements: readonly HTMLElement[], x: number, y: number): void {
  if (Math.abs(x) + Math.abs(y) <= 1) return;
  for (const one of elements) one.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], GLIDES);
}

function settingsIn(popup: HTMLElement): Standing['settings'] {
  const element = popup.querySelector<HTMLElement>('.part-settings');
  return element && { element, height: element.offsetHeight };
}

/**
 * The panel rises together with the settings that are opened under it, and goes down with them; the bar at the foot stands
 * still. Returns how far below its new place it begins, in px.
 */
function rise(popup: HTMLElement, was: Standing['settings']): number {
  const now = settingsIn(popup);
  const by = (now?.height ?? 0) - (was?.height ?? 0);
  if (by === 0) return 0;
  const bar = popup.querySelector<HTMLElement>('.edit-panel-bar');
  popup.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], GLIDES);
  bar?.animate([{ transform: `translateY(${-by}px)` }, { transform: 'none' }], GLIDES);
  if (!now && was) goDown(was.element, popup.querySelector('.edit-panel-foot') ?? popup);
  return by;
}

/** What was closed is drawn until it is out of sight behind the bar. */
function goDown(closed: HTMLElement, foot: Element): void {
  closed.classList.add('part-settings-closed');
  closed.inert = true;
  foot.append(closed);
  const leaves = closed.animate([{ opacity: 1 }, { opacity: 1 }], GLIDES);
  leaves.onfinish = leaves.oncancel = () => closed.remove();
}

/** Only its upper edge moves: a sheet stands on the bottom of the screen, and a card grows upwards. */
function growFrom(popup: HTMLElement, was: DOMRect, risen: number): void {
  const now = popup.getBoundingClientRect();
  const higher = was.top - now.top - risen;
  if (higher > 1) popup.animate([{ clipPath: `inset(${higher}px -20px -60px round 20px)` }, { clipPath: 'inset(0 -20px -60px round 20px)' }], GLIDES);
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
