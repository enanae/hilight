/**
 * Motion probe: every place of the menu opened and closed on a phone and a laptop, with motion on, with the well-used
 * reader and the full-size book. Prints the animations that ran and the place's box frame by frame.
 */
export const onlyWhenNamed = true;
export const timeouts = { phonePlaces: 240_000, laptopPlaces: 240_000, phonePlacesReduced: 240_000, laptopPlacesReduced: 240_000 };

import { openFullReader, PHONE, SMALL_LAPTOP, PLACES, settle } from './lib/full-reader.mjs';
import { setMotion, startSampling, stopSampling, animLines, trace, log, wait } from './probe-motion-lib.mjs';

async function closePlace(page, selector) {
  // The place's own Close, else the footline's.
  const inPlace = await page.evaluate((s) => !!window.__e2e.button('Close', s), selector);
  if (inPlace) await page.clickButton('Close', { within: selector });
  else await page.clickButton('Close', { within: '#footline' });
}

async function run(ctx, size, reduced, label) {
  const page = await openFullReader(ctx, size);
  await setMotion(page, reduced);
  const scroll0 = await page.evaluate(() => document.querySelector('.epub-scroller').scrollTop);
  for (const [name, selector] of PLACES) {
    await page.openDesk();
    await settle(page, 400);
    await page.evaluate((n) => window.__e2e.button(n, '#desk')?.scrollIntoView({ block: 'nearest' }), name);
    await startSampling(page, { selectors: [selector, '.leaving', '#desk', '.epub-scroller', '.book-host'] });
    await page.clickButton(name, { within: '#desk' });
    await wait(700);
    let s = await stopSampling(page);
    log(label, name, 'OPEN anims:\n   ' + animLines(s.anims).join('\n   '));
    log(label, name, 'OPEN box:', trace(s.frames, selector).slice(0, 900));
    log(label, name, 'OPEN desk:', trace(s.frames, '#desk').slice(0, 300));
    log(label, name, 'OPEN book-host:', trace(s.frames, '.book-host').slice(0, 400));
    if (s.gaps.length) log(label, name, 'OPEN gaps', JSON.stringify(s.gaps));
    await settle(page, 300);
    const closeAt = await page.evaluate((sel) => {
      const b = window.__e2e.button('Close', sel) ?? window.__e2e.button('Close', '#footline');
      return b ? window.__e2e.rect(b) : null;
    }, selector);
    await startSampling(page, { selectors: [selector, '.leaving', '.book-host'] });
    await closePlace(page, selector);
    await wait(600);
    s = await stopSampling(page);
    log(label, name, 'CLOSE anims:\n   ' + animLines(s.anims).join('\n   '));
    log(label, name, 'CLOSE box:', trace(s.frames, selector).slice(0, 600));
    log(label, name, 'CLOSE leaving:', trace(s.frames, '.leaving').slice(0, 600));
    log(label, name, 'CLOSE book-host:', trace(s.frames, '.book-host').slice(0, 400));
    if (s.gaps.length) log(label, name, 'CLOSE gaps', JSON.stringify(s.gaps));
    // What is under the Close the reader just pressed?
    const under = closeAt
      ? await page.evaluate((r) => {
          const el = document.elementFromPoint(r.x, r.y);
          return el ? `${el.tagName} ${el.getAttribute('aria-label') ?? ''} ${(el.textContent ?? '').trim().slice(0, 30)}` : null;
        }, closeAt)
      : null;
    log(label, name, 'under the pressed Close afterwards:', JSON.stringify(closeAt && { x: Math.round(closeAt.x), y: Math.round(closeAt.y) }), under);
    await settle(page, 300);
    const scroll = await page.evaluate(() => document.querySelector('.epub-scroller').scrollTop);
    if (Math.abs(scroll - scroll0) > 2) log(label, name, 'BOOK SCROLL MOVED', scroll0, '->', scroll);
  }
}

export async function phonePlaces(ctx) {
  await run(ctx, PHONE, false, 'phone');
}
export async function laptopPlaces(ctx) {
  await run(ctx, SMALL_LAPTOP, false, 'laptop');
}
export async function phonePlacesReduced(ctx) {
  await run(ctx, PHONE, true, 'phone-reduced');
}
export async function laptopPlacesReduced(ctx) {
  await run(ctx, SMALL_LAPTOP, true, 'laptop-reduced');
}
