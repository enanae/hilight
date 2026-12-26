import { isOutOfSight } from './out-of-sight';

/** Long work whose end cannot be told ahead: waited for as long as it gets further, and given up when it stops answering. */

/** The work was given up because nothing came from it any more; what it was reading is not known to be damaged. */
export class StoodStillError extends Error {}

/**
 * What `work` gives, or a rejection once it has gone `seconds` without calling `moved`. A worker, the device's storage
 * or a download can stop answering without ever failing; whoever waits for one shows the reader a page meanwhile, which
 * would then stay for good. The work itself is not ended: the caller lets go of what it held.
 */
export function whileItMoves<T>(seconds: number, work: (moved: () => void) => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    // Counted and not measured by the clock: a phone locked for an hour has not waited for an hour.
    let still = 0;
    // Nor is a page out of sight: nobody waits there, and on a phone its language pack rests (prepared.ts).
    const timer = setInterval(() => {
      if (isOutOfSight()) return;
      if (++still < seconds) return;
      clearInterval(timer);
      reject(new StoodStillError(`No answer for ${seconds} seconds`));
    }, 1000);
    work(() => (still = 0))
      .then(resolve, reject)
      .finally(() => clearInterval(timer));
  });
}
