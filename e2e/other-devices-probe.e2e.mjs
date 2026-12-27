/**
 * Probe: the devices HiLight is tested on least (Ane, 24 Dec 2026: "making things smooth for readers of less tested
 * device and screen types"). Android phones and tablets, the smallest phones with Safari's bars showing, a reader
 * with a paper-like screen, folding phones, an iPad in both directions and in split view,
 * Windows laptops with a touch screen or a zoomed window, and very large screens. Each is Chrome at that device's size
 * and kind of pointer, not the device itself.
 *
 *   node e2e/run.mjs --files=other-devices-probe.e2e.mjs [device ...]
 *
 * The well-used reader opens every place, and the word panel with its steps; each screen is checked with lib/fit.mjs and
 * for controls that are off screen, covered or too small for a finger. Then the window changes size as the device does
 * (turned, folded, split) with the word panel open and with Contents open: the page must keep its place, and what is
 * open must stay on screen. Prints PROBE lines and asserts nothing. DEVICE_SHOTS=<dir> also writes the screens there;
 * DEVICE_TURNS_ONLY=1 leaves out the places.
 */
import { join } from 'node:path';
import { fitProblems } from './lib/fit.mjs';
import { closeAll, openFullReader, openPlace, settle, PLACES } from './lib/full-reader.mjs';

export const onlyWhenNamed = true;

const SHOTS = process.env.DEVICE_SHOTS ?? null;
/** The smallest a control may be for a finger: the panel's own small buttons are 36 px. */
const FINGER_PX = 34;

/** Each device: its size, how it is pointed at, and the sizes its window changes to in use. */
const DEVICES = {
  androidPhone: { width: 360, height: 740, mobile: true, becomes: [[740, 300]] },
  smallPhone: { width: 320, height: 454, mobile: true, becomes: [[568, 232]] },
  oldAndroid: { width: 360, height: 512, mobile: true, becomes: [[640, 256]] },
  paperReader: { width: 620, height: 756, mobile: true, becomes: [[827, 560]] },
  foldClosed: { width: 344, height: 800, mobile: true, becomes: [[690, 760]] },
  foldOpen: { width: 690, height: 760, mobile: true, becomes: [[829, 620], [344, 800]] },
  androidTablet: { width: 1280, height: 720, mobile: true, becomes: [[800, 1200]] },
  androidTabletUpright: { width: 800, height: 1200, mobile: true, becomes: [[1280, 720]] },
  iPadThird: { width: 375, height: 1150, mobile: true, becomes: [[590, 1150], [1194, 790]] },
  iPadHalf: { width: 590, height: 790, mobile: true, becomes: [[795, 790]] },
  iPadTwoThirds: { width: 795, height: 790, mobile: true, becomes: [[375, 790]] },
  iPadPro: { width: 1366, height: 950, mobile: true, becomes: [[1024, 1290]] },
  windowsTouch: { width: 1280, height: 600, mobile: false, touchToo: true, becomes: [[640, 600]] },
  windowsZoomed: { width: 911, height: 430, mobile: false, becomes: [[1366, 640]] },
  windowsZoomedTwice: { width: 683, height: 320, mobile: false, becomes: [[1366, 640]] },
  bigScreen: { width: 2560, height: 1300, mobile: false, becomes: [[1280, 1300]] },
  ultraWide: { width: 3440, height: 1300, mobile: false, becomes: [[1720, 1300]] },
};

export const timeouts = Object.fromEntries(Object.keys(DEVICES).map((name) => [name, 600_000]));

const report = (device, screen, what) => console.log(`PROBE ${device} | ${screen} | ${what}`);

/** Controls that cannot be pressed (off screen, covered) or are smaller than a finger, on the screen as it stands. */
const badControls = (page, finger) =>
  page.evaluate((min) => {
    const found = [];
    const canScrollTo = (el) => {
      for (let box = el.parentElement; box; box = box.parentElement) {
        const style = getComputedStyle(box);
        if (/auto|scroll/.test(style.overflowY) && box.scrollHeight > box.clientHeight + 2) return true;
        if (/auto|scroll/.test(style.overflowX) && box.scrollWidth > box.clientWidth + 2) return true;
      }
      return false;
    };
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    for (const el of (dialog ?? document).querySelectorAll('button, a[href], [role="tab"], select, input:not([type="hidden"]):not([type="file"])')) {
      const box = el.getBoundingClientRect();
      if (el.closest('[hidden], [inert]') || box.width < 2 || box.height < 2 || el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) continue;
      const name = (el.getAttribute('aria-label') || el.textContent || el.className).toString().trim().replace(/\s+/g, ' ').slice(0, 30);
      const at = `"${name}" ${Math.round(box.left)},${Math.round(box.top)} ${Math.round(box.width)}x${Math.round(box.height)}`;
      const off = box.right > innerWidth + 1 || box.bottom > innerHeight + 1 || box.left < -1 || box.top < -1;
      if (off) {
        if (!canScrollTo(el)) found.push(`off screen ${at}`);
        continue;
      }
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (hit && !el.contains(hit) && !hit.contains(el) && !canScrollTo(el)) found.push(`covered ${at} by ${hit.id || hit.className || hit.tagName}`);
      if (min && el.tagName !== 'INPUT' && Math.min(box.width, box.height) < min) found.push(`small ${at}`);
    }
    return found;
  }, finger);

/** What the reader sees of the book: the first words on screen, and how wide its lines are. */
const bookNow = (page) =>
  page.evaluate(() => {
    const first = window.__e2e.words().find((word) => window.__e2e.inView(word));
    const panel = window.__e2e.popup()?.getBoundingClientRect();
    const paragraph = first?.closest('p')?.getBoundingClientRect();
    return {
      firstIndex: first ? window.__e2e.words().indexOf(first) : null,
      firstWord: first?.textContent ?? null,
      textWidth: paragraph ? Math.round(paragraph.width) : null,
      panel: panel ? `${Math.round(panel.left)},${Math.round(panel.top)} ${Math.round(panel.width)}x${Math.round(panel.height)}` : null,
      panelOnScreen: panel ? panel.left >= -1 && panel.top >= -1 && panel.right <= innerWidth + 1 && panel.bottom <= innerHeight + 1 : null,
    };
  });

async function walk(ctx, name) {
  const device = DEVICES[name];
  const page = await openFullReader(ctx, device);
  const finger = device.mobile || device.touchToo ? FINGER_PX : 0;
  if (device.touchToo) await page.session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 10 });
  const shot = (screen) => (SHOTS ? page.screenshot(join(SHOTS, `${name}-${screen.replace(/\W+/g, '-').toLowerCase()}.png`)) : null);
  const look = async (screen) => {
    await settle(page, 400);
    for (const p of (await fitProblems(page)).filter((problem) => !problem.onPurpose)) report(name, screen, `${p.kind} at ${p.where}: "${p.text}" (${p.detail})`);
    for (const line of await badControls(page, finger)) report(name, screen, line);
    await shot(screen);
  };
  const resizeTo = async ([width, height]) => {
    await page.session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: device.mobile ? 2 : 1, mobile: device.mobile });
    await settle(page, 700);
  };
  const openAWord = async () => {
    const at = await page.evaluate(() => {
      const words = window.__e2e.words().filter((word) => window.__e2e.inView(word) && word.textContent.length > 3 && word.dataset.level === '0');
      return window.__e2e.rect(words[Math.floor(words.length / 2)]);
    });
    await (device.mobile ? page.click(at.x, at.y) : page.rightClick(at.x, at.y));
    await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel', timeout: 8000 });
    await settle(page, 400);
  };

  const openEveryPlace = async () => {
    await look('reading');
    report(name, 'reading', JSON.stringify(await bookNow(page)));
    for (const [place, selector] of PLACES) {
      try {
        await openPlace(page, place, selector);
        await look(place);
      } catch (error) {
        report(name, place, `FAILED ${error.message.slice(0, 160)}`);
        await shot(`${place}-failed`);
      }
      await closeAll(page);
    }
    await page.openDesk();
    await look('menu');
    await closeAll(page);
    await openAWord();
    await look('word');
    await page.clickButton('Fix', { within: '.hl-popup' }).then(() => look('fix'), (error) => report(name, 'fix', `FAILED ${error.message}`));
    await closeAll(page);
  };

  // Turned, folded or split: with nothing open, with a word open and with Contents open. Back at the first size the book
  // must show the same words.
  const throughSizes = async (what) => {
    const before = await bookNow(page);
    for (const size of [...device.becomes, [device.width, device.height]]) {
      await resizeTo(size);
      await look(`${what} at ${size.join('x')}`);
      report(name, `${what} at ${size.join('x')}`, JSON.stringify(await bookNow(page)));
    }
    const after = await bookNow(page);
    if (after.firstIndex !== before.firstIndex) report(name, what, `PLACE MOVED ${after.firstIndex - before.firstIndex} words: "${before.firstWord}" was first on screen, now "${after.firstWord}"`);
  };
  if (!process.env.DEVICE_TURNS_ONLY) await openEveryPlace();
  await throughSizes('page');
  await openAWord();
  await throughSizes('word');
  await closeAll(page);
  await openPlace(page, 'Contents', '#toc-panel.open');
  await throughSizes('contents');
  await page.close();
}

export async function androidPhone(ctx) { await walk(ctx, 'androidPhone'); }
export async function smallPhone(ctx) { await walk(ctx, 'smallPhone'); }
export async function oldAndroid(ctx) { await walk(ctx, 'oldAndroid'); }
export async function paperReader(ctx) { await walk(ctx, 'paperReader'); }
export async function foldClosed(ctx) { await walk(ctx, 'foldClosed'); }
export async function foldOpen(ctx) { await walk(ctx, 'foldOpen'); }
export async function androidTablet(ctx) { await walk(ctx, 'androidTablet'); }
export async function androidTabletUpright(ctx) { await walk(ctx, 'androidTabletUpright'); }
export async function iPadThird(ctx) { await walk(ctx, 'iPadThird'); }
export async function iPadHalf(ctx) { await walk(ctx, 'iPadHalf'); }
export async function iPadTwoThirds(ctx) { await walk(ctx, 'iPadTwoThirds'); }
export async function iPadPro(ctx) { await walk(ctx, 'iPadPro'); }
export async function windowsTouch(ctx) { await walk(ctx, 'windowsTouch'); }
export async function windowsZoomed(ctx) { await walk(ctx, 'windowsZoomed'); }
export async function windowsZoomedTwice(ctx) { await walk(ctx, 'windowsZoomedTwice'); }
export async function bigScreen(ctx) { await walk(ctx, 'bigScreen'); }
export async function ultraWide(ctx) { await walk(ctx, 'ultraWide'); }
