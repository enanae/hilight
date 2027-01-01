/**
 * The experiments of Xiong & Muraki (2016), done again by the simulation.
 *
 * Twenty people of about 65 pressed with the right thumb on a copy of an iPhone 4 until the thumb felt tired. The
 * presses came once a second, or as fast as they could. The study gives the seconds until they stopped.
 */
import { effortOf, Thumb } from './movements.mjs';
import { tiredAfter } from './muscles.mjs';
import { valuesOf } from './numbers.mjs';
import { thumbBase, thumbLength } from './posture.mjs';

const PHONE = { width: 58.5, height: 115.2, sideRim: 4.25 };
const HAND_MM = 176;
/** The buttons stood in a field of 50 × 33 mm, 20 mm above the foot of the phone; 9 mm wide, so 4.5 mm in from its sides. */
const [LEFT, RIGHT, LOW, HIGH] = [8.75, 49.75, 24.5, 48.5];
const at = (x, up) => ({ x, up });
const MIDDLE = at(PHONE.width / 2, 36.5);

export const EXPERIMENTS = {
  pressing: { places: [MIDDLE], buttonMm: 9, everySeconds: 1, stoppedAfter: 129.2, spread: 43.1, what: 'one large button, once a second' },
  pressingSmall: { places: [MIDDLE], buttonMm: 3, everySeconds: 1, stoppedAfter: 77.8, spread: 28.7, what: 'one small button, once a second' },
  swinging: { places: [at(RIGHT, HIGH), at(LEFT, LOW)], buttonMm: 9, everySeconds: 1, stoppedAfter: 74.7, spread: 31.3, what: 'from side to side, once a second' },
  bending: { places: [at(LEFT, HIGH), at(RIGHT, LOW)], buttonMm: 9, everySeconds: 1, stoppedAfter: 42.5, spread: 15.3, what: 'bending and stretching, once a second' },
  circling: { places: [at(RIGHT, HIGH), at(RIGHT, LOW), at(LEFT, LOW), at(LEFT, HIGH)], buttonMm: 9, everySeconds: 1, stoppedAfter: 54.4, spread: 22.1, what: 'round the four corners, once a second' },
  pressingFast: { places: [MIDDLE], buttonMm: 9, everySeconds: 60 / 199.8, stoppedAfter: 32.6, spread: 12.3, what: 'one large button, as fast as possible' },
  pressingSmallFast: { places: [MIDDLE], buttonMm: 3, everySeconds: 60 / 172.2, stoppedAfter: 24.8, spread: 9.2, what: 'one small button, as fast as possible' },
  swingingFast: { places: [at(RIGHT, HIGH), at(LEFT, LOW)], buttonMm: 9, everySeconds: 60 / 100.2, stoppedAfter: 22.7, spread: 6.5, what: 'from side to side, as fast as possible' },
  bendingFast: { places: [at(LEFT, HIGH), at(RIGHT, LOW)], buttonMm: 9, everySeconds: 60 / 88.2, stoppedAfter: 19.6, spread: 11.5, what: 'bending and stretching, as fast as possible' },
  circlingFast: { places: [at(RIGHT, HIGH), at(RIGHT, LOW), at(LEFT, LOW), at(LEFT, HIGH)], buttonMm: 9, everySeconds: 60 / 96, stoppedAfter: 23.8, spread: 8.7, what: 'round the four corners, as fast as possible' },
};

/** The experiments the fitted numbers were made from. The others were not used, so they are a real test. */
export const FITTED_TO = ['pressing', 'pressingSmall', 'swinging', 'bending'];

/** The work of one round over the buttons, holding the phone where that is easiest. */
function oneRound({ places, buttonMm, everySeconds }, numbers) {
  const rounds = [numbers.gripLowMm, (numbers.gripLowMm + numbers.gripHighMm) / 2, numbers.gripHighMm].map((gripMm) => {
    const base = thumbBase({ side: 'right', gripMm, phoneWidthMm: PHONE.width, sideRimMm: PHONE.sideRim }, numbers);
    const thumb = new Thumb(base, thumbLength(HAND_MM, numbers), numbers);
    thumb.at = places.at(-1);
    return places.flatMap((place) => {
      const { work } = thumb.touch({ at: place, path: [], size: { w: buttonMm, h: buttonMm }, holdSeconds: 0 });
      const busy = work.reduce((sum, w) => sum + w.seconds, 0);
      return [...work, ...thumb.wait(Math.max(0, everySeconds - busy))];
    });
  });
  return rounds.reduce((best, r) => (effortOf(r) < effortOf(best) ? r : best));
}

const LONGEST_SECONDS = 1200;

/** The most tired muscle of the thumb after `seconds` of an experiment, or the seconds until one is as tired as `limit`. */
function run(experiment, numbers, { seconds = LONGEST_SECONDS, limit = Infinity }) {
  const round = oneRound(experiment, numbers);
  const tired = { swinging: 0, bending: 0 };
  let now = 0;
  while (now < seconds) {
    for (const w of round) {
      for (const m of Object.keys(tired)) tired[m] = tiredAfter(tired[m], w[m], w.seconds, numbers);
      now += w.seconds;
      if (Math.max(tired.swinging, tired.bending) >= limit) return { seconds: now };
    }
  }
  return { seconds: Infinity, tired: Math.max(tired.swinging, tired.bending) };
}

/** Seconds until the simulated thumb is as tired as people were when they stopped pressing the large button. */
export function secondsUntilTired(name, changed = {}) {
  const numbers = valuesOf(changed);
  const limit = run(EXPERIMENTS.pressing, numbers, { seconds: EXPERIMENTS.pressing.stoppedAfter }).tired;
  return run(EXPERIMENTS[name], numbers, { limit }).seconds;
}
