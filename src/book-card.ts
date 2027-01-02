/**
 * The book's card and the start page, which lies on the same table (style guide 2.13): a book opened from the start
 * page slides up over it, and going Home draws the book's card back off it. The start page stays in view under the card
 * while it moves; only the two lines of table at the top, "Hi" and the book's own, fade from one to the other.
 */
import { canAnimate, motionEase, motionMs } from './motion';
import { CARD_RESTS } from './page-card';

/** On the app while the book's card moves, "comes" or "goes": the start page is drawn under it (motion.css). */
const MOVING = 'data-book-card';

interface Move {
  /** The slides and fades of the move. */
  running: Animation[];
  /** Ends it at once, everything at rest. */
  end(): void;
}
let move: Move | null = null;

const OFF = { translate: '0 100vh' };
const ON = { translate: '0 0' };

/** What the book's card is made of, and the two heads on the table; null where there is no reading screen to move. */
function pieces() {
  const app = document.querySelector<HTMLElement>('.app');
  const screen = app?.querySelector<HTMLElement>('.reader-area.open');
  if (!app || !screen || !canAnimate(screen)) return null;
  const all = (selector: string, within: HTMLElement) => [...within.querySelectorAll<HTMLElement>(selector)];
  return {
    app,
    screen,
    card: all(':scope > .reader-content-area, :scope > .footline', screen),
    bookHead: all(':scope > .running-head', screen),
    startHead: all('.app-header', app),
  };
}

/** Moves the book's card on to the table or off it, then `done`; false where nothing can move. */
function slide(on: boolean, done: () => void): boolean {
  const found = pieces();
  if (!found) return false;
  move?.end();
  const { app, screen, card, bookHead, startHead } = found;
  app.setAttribute(MOVING, on ? 'comes' : 'goes');
  screen.classList.add('card-moving');
  const timing: KeyframeAnimationOptions = {
    duration: motionMs(on ? '--dur-panel' : '--dur-leave'),
    easing: motionEase(on ? '--ease-arrive' : '--ease-leave'),
    fill: 'both',
  };
  const seen = [{ opacity: 0 }, { opacity: 1 }];
  const unseen = [...seen].reverse();
  const slides = card.map((part) => part.animate(on ? [OFF, ON] : [ON, OFF], timing));
  const fades = [...bookHead.map((head) => head.animate(on ? seen : unseen, timing)), ...startHead.map((head) => head.animate(on ? unseen : seen, timing))];
  const mine: Move = {
    running: [...slides, ...fades],
    end() {
      if (move !== mine) return;
      move = null;
      // The screens change first, so that the book does not show again for a moment at rest.
      done();
      app.removeAttribute(MOVING);
      screen.classList.remove('card-moving');
      mine.running.forEach((running) => running.cancel());
      screen.dispatchEvent(new Event(CARD_RESTS, { bubbles: true }));
    },
  };
  move = mine;
  slides[0]!.onfinish = () => mine.end();
  return true;
}

/** The card of a book being opened stands below the screen, and the start page is still seen, until bookArrives. */
export function bookWaits(): void {
  if (slide(true, () => {})) move?.running.forEach((running) => running.pause());
}

/** The book being opened slides up over the start page, and over the place it was opened from, whose title fades as the book's own comes. */
export function bookArrives(): void {
  move?.running.forEach((running) => running.play());
  const timing: KeyframeAnimationOptions = { duration: motionMs('--dur-fast'), fill: 'forwards' };
  document.querySelectorAll('.leaving > .frame-head').forEach((head) => head.firstElementChild?.animate([{ opacity: 1 }, { opacity: 0 }], timing));
}

/** Draws the book's card back off the start page, then closes the book with `close`: at once with reduced motion. True while it slides. */
export function bookLeaves(close: () => void): boolean {
  const slides = slide(false, close);
  if (!slides) close();
  return slides;
}
