/**
 * Motion probe: interrupting a place while it moves. Close while opening, open again while closing, the phone's Back
 * mid-way, and a panel opened a second time. Phone and laptop, motion on, the well-used reader.
 */
export const onlyWhenNamed = true;
export const timeouts = { phoneInterrupt: 240_000, laptopInterrupt: 240_000 };

import { openFullReader, PHONE, SMALL_LAPTOP, settle } from './lib/full-reader.mjs';
import { setMotion, startSampling, stopSampling, animLines, trace, log, wait } from './probe-motion-lib.mjs';

const SELS = ['.help-content:not(.leaving)', '.help-content.leaving', '#toc-panel', '#vocab-panel', '.settings-book:not(.leaving)', '.settings-book.leaving'];

async function sample(page, label, action, ms = 700, sels = SELS) {
  await startSampling(page, { selectors: sels });
  await action();
  await wait(ms);
  const s = await stopSampling(page);
  log(label, 'anims:\n   ' + animLines(s.anims.filter((a) => !/spin|tip-|background-color/.test(a.name))).join('\n   '));
  for (const sel of sels) {
    if (s.frames.some((f) => f[sel] && f[sel].vis !== 'hidden')) log(label, sel, trace(s.frames, sel).slice(0, 1100));
  }
  log(label, 'leaving copies per frame:', s.frames.map((f) => f.leaving).join(''));
  if (s.gaps.length) log(label, 'gaps', JSON.stringify(s.gaps));
  return s;
}

async function run(ctx, size, label) {
  const page = await openFullReader(ctx, size);
  await setMotion(page, false);
  await page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));

  // 1. Help: close 80 ms into its arrival.
  await sample(page, `${label} help close-while-opening`, async () => {
    await page.key('?');
    await wait(80);
    await page.key('Escape');
  });
  await settle(page, 300);

  // 2. Help: open, close, and open again 80 ms into its leaving.
  await page.key('?');
  await settle(page, 500);
  await sample(page, `${label} help reopen-while-closing`, async () => {
    await page.key('Escape');
    await wait(80);
    await page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));
    await page.key('?');
  });
  await settle(page, 300);
  await page.key('Escape');
  await settle(page, 500);
  await page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));

  // 3. Contents: first open, second open, toggled mid-way.
  await sample(page, `${label} contents first-open`, () => page.key('t'));
  await page.key('Escape');
  await settle(page, 500);
  await page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));
  await sample(page, `${label} contents second-open`, () => page.key('t'));
  await page.key('Escape');
  await settle(page, 500);
  await page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));
  await sample(page, `${label} contents open-close-open quickly`, async () => {
    await page.key('t');
    await wait(80);
    await page.key('t');
    await wait(80);
    await page.key('t');
  });
  await page.key('Escape');
  await settle(page, 500);

  // 4. Vocabulary: first and second open.
  await page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));
  await sample(page, `${label} vocab first-open`, () => page.key('v'), 900);
  await page.key('Escape');
  await settle(page, 500);
  await page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));
  await sample(page, `${label} vocab second-open`, () => page.key('v'), 900);
  await page.key('Escape');
  await settle(page, 500);

  // 5. Back mid-arrival and mid-leave (a phone's Back is history.back).
  await page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));
  await sample(page, `${label} help back-while-opening`, async () => {
    await page.key('?');
    await wait(90);
    await page.evaluate(() => history.back());
  });
  await settle(page, 400);
  const left = await page.evaluate(() => ({ dialogs: document.querySelectorAll('dialog[open]').length, leaving: document.querySelectorAll('.leaving').length }));
  log(label, 'after back-while-opening', JSON.stringify(left));
  await page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));
  await page.key('?');
  await settle(page, 500);
  await sample(page, `${label} help back-while-closing`, async () => {
    await page.key('Escape');
    await wait(60);
    await page.evaluate(() => history.back());
  });
  await settle(page, 400);
  log(label, 'after back-while-closing: still reading?', await page.evaluate(() => ({ book: !!document.querySelector('.reader-area.open'), url: location.hash, dialogs: document.querySelectorAll('dialog[open]').length })));
}

export async function phoneInterrupt(ctx) {
  await run(ctx, PHONE, 'phone');
}
export async function laptopInterrupt(ctx) {
  await run(ctx, SMALL_LAPTOP, 'laptop');
}
