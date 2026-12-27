/**
 * The words on the stairs at a session's end (WordStairs.tsx) go from the steps they stood on before it to their new
 * ones, in under a second: the missed ones down first, so that the last thing seen is words going up. The stairs
 * themselves keep still, and nothing waits for the words: Close and every word can be pressed at once.
 */
import { canAnimate, motionEase, motionMs } from '../../../motion';

/** The room between two words on a step, as the stylesheet sets it (.word-stairs-words). */
const GAP = 6;
/** The room under each line of words, as the stylesheet sets it. */
const LINE_FOOT = 4;

interface Point {
  x: number;
  y: number;
}

/** Start the words' moves inside `stairs`; the function returned stops them, with each word in its new place. */
export function moveFromOldSteps(stairs: HTMLElement): () => void {
  if (!canAnimate(stairs)) return () => {};
  const easing = motionEase('--ease-arrive');
  const duration = motionMs('--dur-scroll');
  const hold = motionMs('--dur-panel');
  const moves = [...stairs.querySelectorAll<HTMLElement>('.word-stairs-words')].flatMap((step) => {
    const words = [...stairs.querySelectorAll<HTMLElement>(`[data-left-before="${step.dataset.left}"]`)];
    const old = oldPlaces(stairs, step, words);
    return words.map((word, i) => {
      const now = centre(word.getBoundingClientRect());
      const from = `${old[i]!.x - now.x}px ${old[i]!.y - now.y}px`;
      const delay = word.classList.contains('down') ? hold : hold + duration / 2;
      return word.animate([{ translate: from }, { translate: '0 0' }], { duration, delay, easing, fill: 'backwards' });
    });
  });
  return () => moves.forEach((move) => move.cancel());
}

function centre({ left, top, width, height }: DOMRect): Point {
  return { x: left + width / 2, y: top + height / 2 };
}

/**
 * Where `words` stood on `step`: in lines upwards from its edge, or on the ground from the start. The stairs are drawn as
 * high as the words need now, so words that would have covered those on the step above stand along the stairs instead.
 */
function oldPlaces(stairs: HTMLElement, step: HTMLElement, words: readonly HTMLElement[]): Point[] {
  const box = step.getBoundingClientRect();
  const fromEdge = linesNeeded(words, box.width - GAP) * lineHeight(words) <= box.height && getComputedStyle(step).textAlign !== 'start';
  const room = (fromEdge ? box.width : stairs.clientWidth) - GAP;
  let used = 0;
  let line = box.bottom - LINE_FOOT;
  return words.map(({ offsetWidth: width, offsetHeight: height }) => {
    if (used > 0 && used + width > room) {
      used = 0;
      line -= height + LINE_FOOT;
    }
    const along = GAP + used + width / 2;
    used += width + GAP;
    return { x: fromEdge ? box.right - along : box.left + along, y: line - height / 2 };
  });
}

function lineHeight(words: readonly HTMLElement[]): number {
  return Math.max(0, ...words.map((word) => word.offsetHeight)) + LINE_FOOT;
}

/** How many lines `words` take side by side in `room`. */
function linesNeeded(words: readonly HTMLElement[], room: number): number {
  let lines = 1;
  let used = 0;
  for (const { offsetWidth: width } of words) {
    if (used > 0 && used + width > room) {
      lines++;
      used = 0;
    }
    used += width + GAP;
  }
  return lines;
}
