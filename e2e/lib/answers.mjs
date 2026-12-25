/**
 * Whether a press is answered at once (Ane, 25 Dec 2026: "ensure all button keypress or click actions are immediately
 * responsive"). A press answers when the screen shows a change without waiting for anything slow: a save, a file, the
 * network, another thread. `installHold` puts in, before the app loads, a way to hold all of those back. `pressHeld`
 * presses with everything held, looks at the screen a moment later, lets go, and looks again: a screen that changed
 * only once let go kept the reader waiting with nothing to see.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { decodePng } from '../compare-screens.mjs';
import { closeAll, settle } from './full-reader.mjs';

/**
 * window.__hold: start() resolves once every database is held (a read-write transaction on all of its stores, kept
 * open); stop() lets go of everything. Meanwhile cached files, file reads, storage estimates and messages to workers
 * wait too. Requests are held by Page.holdRequests.
 */
const HOLD = `(() => {
  if (window.__hold) return;
  let gate = null;
  let open = () => {};
  const behindGate = (object, names) => {
    for (const name of names) {
      const original = object?.[name];
      if (typeof original !== 'function') continue;
      object[name] = async function (...args) {
        if (gate) await gate;
        return original.apply(this, args);
      };
    }
  };
  behindGate(window.CacheStorage?.prototype, ['open', 'keys', 'match', 'has', 'delete']);
  behindGate(window.Cache?.prototype, ['match', 'matchAll', 'keys', 'put', 'add', 'addAll', 'delete']);
  behindGate(window.Blob?.prototype, ['arrayBuffer', 'text']);
  behindGate(window.StorageManager?.prototype, ['estimate', 'persist', 'persisted']);
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (...args) {
    if (gate) void gate.then(() => post.apply(this, args));
    else post.apply(this, args);
  };
  const holdDatabase = (name, until) =>
    new Promise((held) => {
      const request = indexedDB.open(name);
      request.onerror = () => held();
      request.onsuccess = () => {
        const db = request.result;
        const stores = [...db.objectStoreNames];
        if (stores.length === 0) return db.close(), held();
        let free = false;
        void until.then(() => (free = true));
        const store = db.transaction(stores, 'readwrite').objectStore(stores[0]);
        const again = () => {
          held();
          if (free) db.close();
          else store.getKey('held').onsuccess = again;
        };
        store.getKey('held').onsuccess = again;
      };
    });
  window.__hold = {
    async start() {
      const until = new Promise((resolve) => (open = resolve));
      const databases = await indexedDB.databases();
      await Promise.race([
        Promise.all(databases.map(({ name }) => holdDatabase(name, until))),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
      gate = until;
    },
    stop() {
      gate = null;
      open();
    },
  };
})();`;

export const installHold = (page) => page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: HOLD });

/** How soon the screen must show something, from the release of the press. */
const LOOK_AFTER_MS = 100;

async function picture(page) {
  const { data } = await page.session.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false });
  return Buffer.from(data, 'base64');
}

/** The share of the screen that differs between two pictures, 0 to 1. */
function changed(a, b) {
  if (a.equals(b)) return 0;
  const [x, y] = [decodePng(a), decodePng(b)];
  let differ = 0;
  for (let i = 0; i < x.rgba.length; i += 4) if (Math.abs(x.rgba[i] - y.rgba[i]) + Math.abs(x.rgba[i + 1] - y.rgba[i + 1]) + Math.abs(x.rgba[i + 2] - y.rgba[i + 2]) > 6) differ++;
  return differ / (x.rgba.length / 4);
}

/**
 * Press at a point with everything slow held back. Gives how much of the screen had changed at once, and how much
 * more changed after everything was let go.
 */
export async function pressHeld(page, { x, y }, press = () => page.click(x, y)) {
  // The pointer first, so that its hover look is not taken for the answer.
  if (!page.mobile) await page.mouse('mouseMoved', x, y);
  await page.evaluate(() => window.__hold.start());
  const release = page.holdRequests('');
  try {
    const before = await picture(page);
    await press();
    await sleep(LOOK_AFTER_MS);
    const soon = await picture(page);
    await page.evaluate(() => window.__hold.stop());
    release();
    await page.settled({ atLeast: 350 });
    const after = await picture(page);
    return { atOnce: changed(before, soon), later: changed(soon, after), pictures: { before, soon, after } };
  } finally {
    release();
    await page.evaluate(() => window.__hold.stop()).catch(() => {});
  }
}

/** Everything closed, also what takes more steps back than closeAll gives (a question over a page of a place). */
export async function clear(page) {
  for (let i = 0; i < 4; i++) {
    await closeAll(page);
    if (await page.evaluate(() => document.querySelector('dialog[open]') === null)) return;
  }
}

/** The word panel, on a word at a level (Unknown when not said). */
export async function openWord(page, level = '0') {
  if (await page.evaluate(() => window.__e2e.popup() !== null)) return;
  const at = await page.evaluate((lv) => {
    const words = window.__e2e.words().filter((w) => window.__e2e.inView(w) && w.textContent.length > 3);
    return window.__e2e.rect(words.filter((w) => w.dataset.level === lv)[3] ?? words[5]);
  }, level);
  if (page.mobile) await page.click(at.x, at.y);
  else await page.rightClick(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel', timeout: 10_000 });
  await settle(page, 500);
}

/** The end of the chapter on screen. */
export async function toChapterEnd(page) {
  await clear(page);
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => (window.__e2e.scroller().scrollTop = 1e9));
    await settle(page, 400);
    if (await page.evaluate(() => window.__e2e.button('Go on to', window.__e2e.root(), true) !== null)) break;
  }
}

export const onStartPage = (page) => page.evaluate(() => document.querySelector('#upload-area:not(.hidden)') !== null);

/** The start page, from wherever the reader is. */
export async function toStartPage(page) {
  await clear(page);
  if (!(await onStartPage(page))) await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page', timeout: 10_000 });
  await settle(page, 500);
}

/** Notes, in the page, when each press came down and was let go (window.__pressTimes), on the clock of the pictures. */
const PRESS_TIMES = `(() => {
  const times = (window.__pressTimes = {});
  const at = (e) => performance.timeOrigin + e.timeStamp;
  const note = (event, take) => addEventListener(event, take, { capture: true, passive: true });
  note('pointerdown', (e) => ((times.down = at(e)), (times.up = undefined), (times.path = [[times.down, e.clientX, e.clientY]])));
  note('pointerup', (e) => (times.up = at(e)));
  note('keydown', (e) => (times.key = at(e)));
  // A finger that scrolls: the browser takes its press over, and only the touch goes on.
  note('touchmove', (e) => times.path?.push([at(e), e.touches[0].clientX, e.touches[0].clientY]));
  note('touchend', (e) => (times.up ??= at(e)));
})();`;

export const installPressTimes = (page) => page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: PRESS_TIMES });

/** Pictures this alike show the same thing: a caret, a fading edge. */
const SAME = 0.0002;

/**
 * Press, and film the screen until it is still. In ms from the press: `first`, the first picture that differs from the
 * one before the press (its pressed look counts), `result`, the first that shows most of what came of it, and `done`,
 * the last change. `frames` has each picture that differs from the one before it: [ms, share changed since the press].
 * `film` is the pictures themselves, from the one before the press on, and `path` where the finger was: [ms, x, y].
 */
export async function pressFilmed(page, press) {
  const { session } = page;
  const shots = [];
  const stop = session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    shots.push({ at: metadata.timestamp * 1000, png: Buffer.from(data, 'base64') });
    session.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const before = await picture(page);
  await session.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  try {
    await sleep(150);
    await press();
    await page.settled({ atLeast: 900 });
  } finally {
    await session.send('Page.stopScreencast');
    stop();
  }
  const times = await page.evaluate(() => window.__pressTimes);
  const down = times.down ?? times.key;
  const start = shots.filter((s) => s.at < down).at(-1)?.png ?? before;
  const frames = [];
  const film = [{ ms: 0, png: start }];
  let last = start;
  for (const { at, png } of shots.filter((s) => s.at >= down)) {
    if (changed(last, png) <= SAME) continue;
    frames.push([Math.round(at - down), changed(start, png), changed(png, shots.at(-1).png)]);
    film.push({ ms: Math.round(at - down), png });
    last = png;
  }
  const whole = changed(start, shots.at(-1)?.png ?? start);
  return {
    first: frames[0]?.[0] ?? null,
    result: frames.find(([, since, left]) => since > SAME && left < Math.max(whole * 0.5, SAME))?.[0] ?? null,
    done: frames.at(-1)?.[0] ?? null,
    up: Math.round((times.up ?? down) - down),
    frames: frames.map(([ms, since]) => [ms, Number((since * 100).toFixed(2))]),
    film,
    path: (times.path ?? []).map(([t, x, y]) => [Math.round(t - down), Math.round(x), Math.round(y)]),
  };
}
