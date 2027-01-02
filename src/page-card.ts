/**
 * A place that is a whole page on a phone (Practice, Vocabulary, Settings, Help...), moved as a card on a table (style
 * guide 2.13; Ane, 27 Dec 2026: "it should move as if the cards are moving around on a table (the background)").
 *
 * Such a page is drawn as a band of table with the place's title on it, and a paper card under the band. Moved in one
 * piece, it carried its own band of table up over the book. So the page is see-through while it comes or goes, and its
 * band is moved against it by as much, so that it stands still and only its title fades. The book's card under it is
 * drawn down to where the place's card comes to rest, so that the table shows above both.
 *
 * The page slides whole, rather than each part of it but the band: Safari draws everything that slides as a picture of
 * its own, and seven of them made Vocabulary's first frame 0.15 s longer (speed-budget-webkit.mjs, 27 Dec 2026).
 *
 * Places that lie on the page as cards of their own (a low sheet, a laptop's column) move whole: motion.ts.
 */
import { canAnimate, motionEase, motionMs } from './motion';
import { PHONE_SCREEN, screenMatches } from './screen-size';

/** On the place while its card is off its resting place, and on the reading screen while the book's card is (motion.css). */
const OFF_PLACE = 'card-moving';
/** On a place that stands still under the next one: the page under both does not show through it (motion.css). */
const STANDS = 'stands-still';
/** Sent from a place when its card has come to rest, on the table or off it, as a CSS animation sends `animationend`. */
export const CARD_RESTS = 'cardrests';
/** The longest that a place stands still under the next one, ms: the card over it has long come to rest, or never came. */
const STANDS_FOR = 1000;
/** A piece this close to the band's foot, in px, starts there: its top corners are the card's. */
const TOUCHING_PX = 2;

/** Whether `place` is a whole page over the screen now, not a low sheet or a column beside the book. */
export function isWholePage(place: HTMLElement): boolean {
  return screenMatches(PHONE_SCREEN) && place.matches('.frame-page:not(.frame-low), .frame-page.pulled-up');
}

const down = (px: number): Keyframe => ({ translate: `0 ${px}px` });
const up = (px: number): Keyframe => down(-px);

/** A move's frames, each made from how far down the card is in it, and how long it takes (drag-motion.ts). */
type Spring = (frame: (px: number) => Keyframe) => { frames: Keyframe[]; duration: number };

/** Calls `done`, perhaps twice, once what comes in over the page rests: a whole page's card, or a low sheet (motion.css moves that). */
export function whenTheNextRests(done: () => void): void {
  const over = new AbortController();
  const rested = ({ type, target }: Event) => {
    if (type !== CARD_RESTS && !(target as Element).matches('.frame-low, .frame-sheet')) return;
    over.abort();
    done();
  };
  for (const sign of [CARD_RESTS, 'animationend', 'transitionend']) document.addEventListener(sign, rested, over);
  setTimeout(done, STANDS_FOR);
}

/** A box drawn for the length of a move only: nothing presses or reads it. */
export function standIn(box: HTMLElement): HTMLElement {
  box.removeAttribute('id');
  box.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  box.setAttribute('aria-hidden', 'true');
  box.inert = true;
  return box;
}

/** The book's card under a place, drawn down by `push` px while the place's card covers it. */
class BookUnder {
  /** The one that moves the book's card now: a place opened as another goes takes it over. */
  private static last: BookUnder | null = null;

  private constructor(
    private readonly screen: HTMLElement,
    private readonly card: HTMLElement,
    private readonly push: number,
  ) {}

  /** The open book's card, to be drawn down to `top` (px from the window's top); null with no book open. */
  static below(top: number, leaving: boolean): BookUnder | null {
    // A place on its way out leaves the book's card to the one coming in.
    if (leaving && BookUnder.last) return null;
    const screen = document.querySelector<HTMLElement>('.reader-area.open');
    const card = screen?.querySelector<HTMLElement>(':scope > .reader-content-area');
    if (!screen || !card) return null;
    // One move at a time: its place at rest is measured with no other move on it.
    card.getAnimations().forEach((move) => move.cancel());
    screen.classList.add(OFF_PLACE);
    card.style.removeProperty('translate');
    return (BookUnder.last = new BookUnder(screen, card, Math.max(0, top - card.getBoundingClientRect().top)));
  }

  /** Drawn down by `share` of the way (0 at rest, 1 under the place's card at rest). */
  moveTo(share: number): void {
    if (BookUnder.last === this) this.card.style.translate = `0 ${share * this.push}px`;
  }

  slide(from: number, to: number, timing: KeyframeAnimationOptions): void {
    if (BookUnder.last === this) this.card.animate([down(from * this.push), down(to * this.push)], timing);
  }

  rest(): void {
    if (BookUnder.last !== this) return;
    BookUnder.last = null;
    this.card.getAnimations().forEach((move) => move.cancel());
    this.card.style.removeProperty('translate');
    this.screen.classList.remove(OFF_PLACE);
  }
}

/** The cards off their resting place now, by their place. */
const offPlace = new WeakMap<HTMLElement, PageCard>();

export class PageCard {
  /** The parts of the place that lie on its card: all but its band. */
  private readonly parts: HTMLElement[];
  /** What stands still while the place slides: its band, its messages, and the strips that the iPhone colours its bars by (base.css): a black button that slid past the foot made the bar black for 0.2 s. */
  private readonly still: HTMLElement[];
  /** The band of table that stays: the place's own, or a copy where the band is inside a part that slides (Vocabulary's list). */
  private readonly band: HTMLElement | null;
  /** Drawn for the move alone. */
  private readonly added: HTMLElement[] = [];
  /** The card's edge and shadow, under the parts: it is where the card is. */
  private readonly edge: HTMLElement;
  private readonly book: BookUnder | null;
  /** How far the card goes to be off the screen. */
  readonly travel: number;
  private bandChanges: MutationObserver | null = null;
  private slides: Animation[] = [];
  /** Let go by a finger, on its way off the screen: the place closes once it is there. */
  sentOff = false;

  /** Takes `place` apart, everything still where it rests. */
  static lift(place: HTMLElement): PageCard {
    offPlace.get(place)?.rest();
    const card = new PageCard(place);
    offPlace.set(place, card);
    return card;
  }

  /** The card of `place` while it is off its resting place, or undefined. */
  static moving(place: HTMLElement): PageCard | undefined {
    return offPlace.get(place);
  }

  private constructor(private readonly place: HTMLElement) {
    // First, as a place already closed is parked off the screen until its card moves (vocab-layout.css).
    place.classList.add(OFF_PLACE);
    // Vocabulary's open word lies over the list with a band of its own.
    const band = place.querySelector<HTMLElement>('.vt-word-top') ?? place.querySelector<HTMLElement>('.frame-head');
    const box = place.getBoundingClientRect();
    const bandFoot = (band?.getBoundingClientRect().bottom ?? box.top) - box.top;
    this.travel = box.height - bandFoot;
    this.parts = [...place.children].filter((part): part is HTMLElement => part instanceof HTMLElement && part !== band && !part.matches('.toast-area') && part.getClientRects().length > 0);
    // Measured before anything is changed, so that the place is laid out once.
    const tops = this.parts.map((part) => part.getBoundingClientRect().top - box.top);
    this.book = BookUnder.below(box.top + bandFoot, place.classList.contains('leaving'));
    this.parts.forEach((part, i) => {
      const above = bandFoot - tops[i]!;
      if (above >= -TOUCHING_PX) part.style.clipPath = `inset(${Math.max(0, above)}px 0 0 round var(--layer-radius) var(--layer-radius) 0 0)`;
    });
    this.edge = standIn(document.createElement('div'));
    this.edge.className = 'card-edge';
    this.edge.style.top = `${bandFoot}px`;
    this.added.push(this.edge);
    const holder = this.parts.find((part) => band && part.contains(band));
    this.band = holder && band ? this.bandCopy(holder, band, bandFoot) : band;
    this.still = [...(this.band ? [this.band] : []), ...place.querySelectorAll<HTMLElement>(':scope > .toast-area, .bar-colour')];
    place.append(...this.added);
  }

  /** A copy of `band` in a copy of the box that holds it, whose styles it takes. */
  private bandCopy(holder: HTMLElement, band: HTMLElement, height: number): HTMLElement {
    const copy = standIn(holder.cloneNode(false) as HTMLElement);
    copy.classList.add('card-band');
    copy.removeAttribute('style');
    copy.style.height = `${height}px`;
    copy.append(standIn(band.cloneNode(true) as HTMLElement));
    // What the band says may still come: a word's definition stood in the copy as looked up for as long as the card moved.
    this.bandChanges = new MutationObserver(() => copy.replaceChildren(standIn(band.cloneNode(true) as HTMLElement)));
    this.bandChanges.observe(band, { childList: true, characterData: true, subtree: true });
    this.added.push(copy);
    return copy;
  }

  /**
   * How far down the card is now, in px. Read from the card's own move and not from where the place is drawn: a place
   * just closed is also parked below the screen (panel-frame.css), and counted twice it went off in one frame.
   */
  shift(): number {
    return parseFloat(getComputedStyle(this.place).translate.split(' ')[1]!) || 0;
  }

  /** The card's top now, in px from the window's top. */
  top(): number {
    return this.edge.getBoundingClientRect().top;
  }

  /** The card `px` below its resting place, following a finger; the book's card goes back up as it uncovers it. */
  moveTo(px: number): void {
    this.place.style.translate = `0 ${px}px`;
    for (const box of this.still) box.style.translate = `0 ${-px}px`;
    this.book?.moveTo(1 - Math.min(1, px / this.travel));
  }

  /** Slides from where it is off the screen (or partway) up to its resting place. */
  arrive(from = this.travel): void {
    const timing: KeyframeAnimationOptions = { duration: motionMs('--dur-panel'), easing: motionEase('--ease-arrive') };
    this.band?.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, duration: motionMs('--dur-fast') });
    this.book?.slide(0, 1, { ...timing, fill: 'forwards' });
    this.slide((frame) => [frame(from), frame(0)], timing, () => this.rest());
  }

  /** Slides from `from` px down off the foot of the screen, then `done`. */
  leave(from: number, done: () => void): void {
    const timing: KeyframeAnimationOptions = { duration: motionMs('--dur-leave'), easing: motionEase('--ease-leave'), fill: 'forwards' };
    this.goWith(timing, 1 - from / this.travel);
    this.slide((frame) => [frame(from), frame(this.travel)], timing, () => {
      this.rest();
      done();
    });
  }

  /** Stands where it is under the place that comes up over it, and is gone once that rests. Only its title goes before. */
  standUnderTheNext(): void {
    this.place.classList.add(STANDS);
    this.fadeTitle();
    whenTheNextRests(() => this.rest());
  }

  /** Let go by a finger: slides as `spring` says, off the screen when it `leaves`, else back to rest. */
  release(spring: Spring, leaves: boolean, done: () => void): void {
    const from = this.shift();
    const { duration } = spring(down);
    this.sentOff = leaves;
    if (leaves) this.goWith({ duration, fill: 'forwards' }, 1 - from / this.travel);
    else this.book?.slide(1 - from / this.travel, 1, { duration, fill: 'forwards' });
    this.slide((frame) => spring(frame).frames, { duration, fill: 'forwards' }, done);
  }

  /** The title fades from the table and the book's card goes back up to its place, as this card goes. */
  private goWith(timing: KeyframeAnimationOptions, pushed: number): void {
    this.fadeTitle();
    this.book?.slide(Math.max(0, pushed), 0, timing);
  }

  /** Quicker than the card, so that two titles are hardly seen over each other. */
  private fadeTitle(): void {
    this.band?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: motionMs('--dur-fast'), fill: 'forwards' });
  }

  /** The place by `frames`, and what stands still by as much the other way. */
  private slide(frames: (frame: (px: number) => Keyframe) => Keyframe[], timing: KeyframeAnimationOptions, done: () => void): void {
    this.slides.forEach((slide) => slide.cancel());
    const moved = this.place.animate(frames(down), timing);
    this.slides = [moved, ...this.still.map((box) => box.animate(frames(up), timing))];
    moved.onfinish = done;
  }

  /** The place whole again, where it rests. */
  rest(): void {
    if (offPlace.get(this.place) !== this) return;
    offPlace.delete(this.place);
    this.slides.forEach((slide) => slide.cancel());
    this.band?.getAnimations().forEach((fade) => fade.cancel());
    this.bandChanges?.disconnect();
    this.book?.rest();
    for (const box of [this.place, ...this.still]) box.style.removeProperty('translate');
    for (const part of this.parts) part.style.removeProperty('clip-path');
    this.added.forEach((box) => box.remove());
    this.place.classList.remove(OFF_PLACE, STANDS);
    this.place.dispatchEvent(new Event(CARD_RESTS, { bubbles: true }));
  }
}

/** Lets the card of `place`, just shown, slide up on to the table. Nothing happens for a place that is not a whole page, or with reduced motion. */
export function pageArrives(place: HTMLElement): void {
  if (isWholePage(place) && canAnimate(place)) PageCard.lift(place).arrive();
}

/**
 * Lets the card of `place` slide off the table, for a place that stays in the page once closed (Vocabulary). While its
 * card moves it is drawn, closed or not (motion.css).
 */
export function pageLeaves(place: HTMLElement): void {
  if (!isWholePage(place) || !canAnimate(place)) return;
  const from = PageCard.moving(place)?.shift() ?? 0;
  const card = PageCard.lift(place);
  card.moveTo(from);
  card.leave(from, () => {});
}

/** Lets `place`, just closed, stand where it is until the whole page that comes up over it rests. */
export function pageStaysUnder(place: HTMLElement): void {
  if (isWholePage(place) && canAnimate(place)) PageCard.lift(place).standUnderTheNext();
}
