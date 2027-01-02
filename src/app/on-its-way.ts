/**
 * What stands in its new place already and is drawn on its way there, at the pace of any sheet: the word panel's top edge
 * when the panel gets higher or lower, the sentence on a Sort card when the definition comes over it. Only what is seen
 * moves, so whatever is measured or pressed is where it belongs from the first picture. Called again on the way, it goes on
 * from where it has got to, at the speed it has.
 */
import { Spring } from '../drag-motion';

/** Around a part, in px: room for what stands out of its box (a focus ring, the marks on letters). */
const AROUND = 12;

export const lowered = (px: number): Keyframe => ({ transform: `translateY(${px}px)` });
/** The last `hidden` px of a part are still behind what stands under it, so it comes out from there and never lies over it. */
export const cutAtFoot = (hidden: number): Keyframe => ({ clipPath: `inset(-${AROUND}px -${AROUND}px ${hidden}px)` });

/**
 * What goes together begins at the same moment: left to itself, each begins when the browser has it ready, a picture apart.
 * They begin with the next picture, so that nothing of the way is lost when this one takes long to draw.
 */
export function beginTogether(moves: readonly Animation[]): void {
  requestAnimationFrame((now) => {
    for (const move of moves) if (move.playState !== 'idle') move.startTime = now;
  });
}

export class OnItsWay {
  private going: Spring | null = null;
  private moves: Animation[] = [];

  /** `below`: how far below its new place it stood, in px (above it: less than 0). `draw` starts what is seen to
   *  move: everything is in its place then, so it is where to measure. */
  go(below: number, draw: (going: Spring) => Animation[], whenThere: () => void = () => {}): void {
    // As far as it is drawn: a slow phone can begin to draw it long after it was asked to.
    const { value, speed } = this.going?.after(Number(this.moves[0]!.currentTime ?? 0)) ?? { value: 0, speed: 0 };
    this.stop();
    this.going = new Spring(value + below, 0, speed);
    this.moves = draw(this.going);
    beginTogether(this.moves);
    this.moves[0]!.onfinish = () => {
      this.stop();
      whenThere();
    };
  }

  get isGoing(): boolean {
    return this.going !== null;
  }

  /** At once in its place. */
  stop(): void {
    this.moves.forEach((move) => move.cancel());
    this.moves = [];
    this.going = null;
  }
}
