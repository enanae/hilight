/**
 * What a person watching the screen would see: every picture the browser paints, with its time. From it come how long
 * the screen took to change after a press, and the pictures that stayed long enough to be noticed on the way.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { decodePng } from '../compare-screens.mjs';

/** A picture that stayed this long is one a reader notices; the ones in between are movement. */
const NOTICED_MS = 300;
/** The screen counts as still once nothing changed for this long. */
const STILL_AFTER_MS = 2_000;
/** Something that never stops moving is looked at after this long. */
const LONGEST_WATCH_MS = 12_000;
const CHECK_EVERY_MS = 40;
/** More pictures than this from one press tell a reader nothing more. */
const MOST_PICTURES = 5;
/** A change within a square this wide is a cursor or a small moving sign: the screen counts as still beside it. */
const SMALL_MOVEMENT_PX = 32;
/** Pictures are compared this often while the screen does not come to rest. */
const COMPARE_EVERY_MS = 500;

/** Whether two pictures (PNG, base64) differ only within a small square. */
export function differsLittle(one, other) {
  if (one === other) return true;
  const [a, b] = [one, other].map((png) => decodePng(Buffer.from(png, 'base64')));
  if (a.width !== b.width || a.height !== b.height) return false;
  let [left, top, right, bottom] = [a.width, a.height, -1, -1];
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const i = (y * a.width + x) * 4;
      if (a.rgba.readUInt32BE(i) === b.rgba.readUInt32BE(i)) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
      if (right - left >= SMALL_MOVEMENT_PX || bottom - top >= SMALL_MOVEMENT_PX) return false;
    }
  }
  return true;
}

/** The frames without those that only show a small movement. The last keeps its picture up to date with the screen. */
export function largerChanges(frames, little = differsLittle) {
  const kept = [];
  for (const frame of frames) if (kept.length === 0 || !little(kept.at(-1).png, frame.png)) kept.push(frame);
  if (kept.length > 0) kept.push({ ...kept.pop(), png: frames.at(-1).png });
  return kept;
}

/**
 * The pictures to show, of all `frames` painted after `since` ({ at, png }, in order): each that stayed on screen long
 * enough to be noticed, and the last. Times are counted from `since`.
 */
export function noticedPictures(frames, since) {
  const noticed = frames.filter(({ at }, i) => i === frames.length - 1 || frames[i + 1].at - at >= NOTICED_MS);
  const shown = noticed.length <= MOST_PICTURES ? noticed : [...noticed.slice(0, MOST_PICTURES - 1), noticed.at(-1)];
  return shown.map(({ at, png }) => ({ ms: Math.round(at - since), png }));
}

/** Paints as Chromium reports them. */
async function watchChromium(page, onPicture) {
  const cdp = await page.context().newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    onPicture(data, metadata.timestamp * 1000);
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'png' });
  return () => cdp.detach().catch(() => {});
}

/** Safari and Firefox do not report their paints, so pictures are taken one after another. */
async function watchByLooking(page, onPicture) {
  let watching = true;
  const looking = (async () => {
    while (watching) {
      const at = Date.now();
      const picture = await page.screenshot().catch(() => null);
      if (picture) onPicture(picture.toString('base64'), at);
      await sleep(CHECK_EVERY_MS);
    }
  })();
  return async () => {
    watching = false;
    await looking;
  };
}

export class ScreenWatch {
  static async start(page) {
    const watch = new ScreenWatch();
    const watching = page.context().browser()?.browserType().name() === 'chromium' ? watchChromium : watchByLooking;
    watch.stop = await watching(page, (data, at) => watch.see(data, at));
    return watch;
  }

  constructor() {
    this.frames = [];
    this.last = null;
  }

  /** A paint that looks the same as the one before is no change. */
  see(png, at) {
    if (this.last?.png === png) return;
    this.last = { png, at };
    this.frames.push(this.last);
  }

  /** What was painted since the last call, apart from what is there now. */
  takeFrames() {
    const frames = this.frames;
    this.frames = [];
    return frames;
  }

  onlySmallMovementSince(time) {
    const [then, now] = [this.frames.findLast(({ at }) => at <= time), this.frames.at(-1)];
    return Boolean(then && now) && differsLittle(then.png, now.png);
  }

  /**
   * Waits until the screen is still, and tells what happened on it. `began` is when the press began and `pressed` when it
   * was over (the finger lifted), from which the times are counted: a change under a held finger has a time below zero.
   * While `saysWait` answers that the screen itself asks for patience ("Looking up…"), a still screen is not the end.
   */
  async settled({ began, pressed, saysWait = async () => false }) {
    let still = false;
    let compareAt = pressed + STILL_AFTER_MS;
    while (!still && Date.now() - pressed < LONGEST_WATCH_MS) {
      await sleep(CHECK_EVERY_MS);
      const longEnough = Date.now() - STILL_AFTER_MS;
      still = longEnough >= pressed && (this.frames.at(-1)?.at ?? 0) <= longEnough;
      if (!still && Date.now() >= compareAt) {
        still = this.onlySmallMovementSince(longEnough);
        compareAt = Date.now() + COMPARE_EVERY_MS;
      }
      if (still && (await saysWait())) still = false;
    }
    const frames = largerChanges(this.takeFrames().filter(({ at }) => at >= began));
    return {
      changedAfterMs: frames.length > 0 ? Math.round(frames[0].at - pressed) : null,
      stillAfterMs: still && frames.length > 0 ? Math.round(frames.at(-1).at - pressed) : null,
      still,
      pictures: noticedPictures(frames, pressed),
    };
  }
}
